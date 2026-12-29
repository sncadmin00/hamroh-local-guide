import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";
import { normalizeLocale } from "@/lib/email-templates/_i18n";
import { bookingDetailsText, sendTelegramMessage } from "@/lib/telegram-notifications.server";
import { createNotification } from "@/lib/notifications.server";
import { mirrorBookingToGoogle } from "@/lib/google-calendar.server";
import { tashkent } from "@/lib/guide-trip.server";
import { maskContacts } from "@/lib/mask-contacts";

const APP_BASE_URL = "https://hamrohim.com";

// Google Calendar is best-effort: the booking itself has already changed.
export async function mirror(id: string) {
  try { await mirrorBookingToGoogle(id); } catch (e) { console.error("[my-bookings] google mirror failed", e); }
}

/**
 * The traveller cancels their own booking: used by the site and by the mobile app.
 * The database records whether it was free (48 h or more before the start).
 */
export async function cancelAsClient(id: string, userId: string, words?: string) {
  const reason = words ? maskContacts(words) : undefined;
  const { data: booking, error: loadErr } = await supabaseAdmin
    .from("bookings")
    .select("id, user_id, guide_id, status, experience, date, start_time, customer_name, locale, cancelled_free")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (loadErr) throw new Error(loadErr.message);
  if (!booking) throw new Error("Booking not found");
  if (["cancelled", "declined", "expired"].includes(booking.status as string)) {
    return { ok: true as const, already: true as const, free: booking.cancelled_free ?? true };
  }
  if (booking.status === "confirmed" && tashkent(booking.date, booking.start_time ?? "23:59") <= Date.now()) {
    throw new Error("NOT_CHANGED"); // The tour has already started.
  }

  // Travellers have no UPDATE policy on bookings: with their own client this used to change nothing, silently.
  const { data: changed, error: updErr } = await supabaseAdmin
    .from("bookings")
    .update({ status: "cancelled", cancellation_reason: reason || null, cancelled_by: "client" })
    .eq("id", id)
    .eq("user_id", userId)
    .in("status", ["pending", "confirmed"])
    .select("id, cancelled_free");
  if (updErr) throw new Error(updErr.message);
  if (!changed?.length) throw new Error("NOT_CHANGED");
  await mirror(id);

  // Notify guide
  try {
    const { data: guide } = await supabaseAdmin
      .from("guides")
      .select("name, user_id, locale, notification_email")
      .eq("id", booking.guide_id)
      .maybeSingle();
    if (guide?.user_id) {
      let guideEmail: string | null | undefined = (guide as any).notification_email;
      if (!guideEmail) {
        const { data: guideUser } = await supabaseAdmin.auth.admin.getUserById(guide.user_id);
        guideEmail = guideUser?.user?.email ?? null;
      }
      if (guideEmail) {
        await enqueueTransactionalEmail({
          supabase: supabaseAdmin,
          templateName: "booking-cancelled-by-client",
          recipientEmail: guideEmail,
          templateData: {
            guideName: guide.name ?? undefined,
            customerName: booking.customer_name,
            experience: booking.experience,
            date: booking.date,
            startTime: booking.start_time,
            reason,
            bookingUrl: `${APP_BASE_URL}/guide`,
            locale: normalizeLocale(guide.locale),
          },
          idempotencyKey: `booking-cancel-by-client-${booking.id}`,
        });
      }
      const { data: guideTelegram } = await supabaseAdmin
        .from("telegram_accounts")
        .select("telegram_chat_id")
        .eq("user_id", guide.user_id)
        .maybeSingle();
      await sendTelegramMessage(guideTelegram?.telegram_chat_id, bookingDetailsText({
        title: "Booking cancelled by client",
        customerName: booking.customer_name,
        guideName: guide.name ?? undefined,
        experience: booking.experience,
        date: booking.date,
        startTime: booking.start_time,
        reason,
        url: `${APP_BASE_URL}/guide`,
      }));

      await createNotification(supabaseAdmin, {
        userId: guide.user_id,
        type: "booking_cancelled_by_client",
        entityId: booking.id,
        entityType: "booking",
        title: "Booking cancelled by client",
        body: `${booking.customer_name} — ${booking.experience}`,
        icon: "⚠️",
        link: `/guide`,
      });
    }

  } catch (e) {
    console.error("Failed to notify guide of client cancellation", e);
  }

  return { ok: true as const, free: changed[0]!.cancelled_free ?? true };
}
