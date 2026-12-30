import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";
import { normalizeLocale } from "@/lib/email-templates/_i18n";
import { dayTime, emailGuide } from "@/lib/email/notice.server";
import { createNotification } from "@/lib/notifications.server";
import { mirror } from "@/lib/cancel-booking.server";
import { tashkent } from "@/lib/guide-trip.server";

const APP_BASE_URL = "https://hamrohim.com";

/** The traveller's answer to a new time from the guide. The site and the app both use it. */
export async function answerProposal(id: string, userId: string, accept: boolean) {
  const { data: booking, error: loadErr } = await supabaseAdmin
    .from("bookings")
    .select("id, user_id, guide_id, status, slot_id, proposed_date, proposed_time, experience, date, start_time, customer_name, locale")
    .eq("id", id)
    .maybeSingle();
  if (loadErr) throw new Error(loadErr.message);
  if (!booking) throw new Error("Booking not found");
  if (booking.user_id !== userId) throw new Error("Booking not found");
  if (!booking.proposed_date || !booking.proposed_time || !["pending", "confirmed"].includes(booking.status as string)) {
    throw new Error("NOT_CHANGED");
  }

  // Nothing is left to answer once the first time has passed too: the request closes.
  const first = tashkent(booking.date, booking.start_time ?? "23:59");
  const closed = !accept && booking.status === "pending" && first <= Date.now();

  if (accept) {
    if (tashkent(booking.proposed_date, booking.proposed_time) <= Date.now()) throw new Error("NOT_CHANGED");
    // bookings_prevent_time_conflict checks here, under a lock, the hour between tours and the time the guide has closed.
    const { data: changed, error: updErr } = await supabaseAdmin
      .from("bookings")
      .update({
        date: booking.proposed_date,
        start_time: booking.proposed_time,
        slot_id: null,
        status: "confirmed",
        proposed_date: null,
        proposed_time: null,
        proposed_note: null,
        proposed_at: null,
      })
      .eq("id", id)
      .eq("user_id", userId)
      .eq("proposed_date", booking.proposed_date)
      .eq("proposed_time", booking.proposed_time)
      .in("status", ["pending", "confirmed"])
      .select("id");
    if (updErr) throw new Error(/TIME_CONFLICT|TIME_BLOCKED/.test(updErr.message) ? "TIME_CONFLICT" : updErr.message);
    if (!changed?.length) throw new Error("NOT_CHANGED");
    // The booking has moved, so its old slot is free again.
    if (booking.slot_id) {
      await supabaseAdmin
        .from("guide_availability_slots")
        .update({ is_booked: false, booking_id: null })
        .eq("id", booking.slot_id);
    }
    await mirror(id);
  } else {
    const { data: changed, error: updErr } = await supabaseAdmin
      .from("bookings")
      .update({
        proposed_date: null,
        proposed_time: null,
        proposed_note: null,
        proposed_at: null,
        // The guide answers the original request again; a confirmed booking simply stays as it was.
        ...(closed ? { status: "cancelled", cancelled_by: "client" } : booking.status === "pending" ? { expires_at: new Date(Math.min(Date.now() + 24 * 3600000, first)).toISOString() } : {}),
      })
      .eq("id", id)
      .eq("user_id", userId)
      .eq("proposed_date", booking.proposed_date)
      .eq("proposed_time", booking.proposed_time)
      .eq("status", booking.status)
      .select("id");
    if (updErr) throw new Error(updErr.message);
    if (!changed?.length) throw new Error("NOT_CHANGED");
    if (closed) await mirror(id);
  }

  // Notify guide
  try {
    const { data: guide } = await supabaseAdmin
      .from("guides").select("name, user_id, locale, notification_email").eq("id", booking.guide_id).maybeSingle();
    if (guide?.user_id) {
      let guideEmail: string | null | undefined = (guide as any).notification_email;
      if (!guideEmail) {
        const { data: guideUser } = await supabaseAdmin.auth.admin.getUserById(guide.user_id);
        guideEmail = guideUser?.user?.email ?? null;
      }
      if (guideEmail && accept) {
        await enqueueTransactionalEmail({
          supabase: supabaseAdmin,
          templateName: "booking-status-update-client",
          recipientEmail: guideEmail,
          templateData: {
            customerName: booking.customer_name,
            guideName: guide.name ?? undefined,
            experience: booking.experience,
            date: booking.proposed_date!,
            startTime: booking.proposed_time!,
            bookingUrl: `${APP_BASE_URL}/guide`,
            status: "confirmed",
            locale: normalizeLocale(guide.locale),
          },
          idempotencyKey: `proposal-${id}-${booking.proposed_date}-${booking.proposed_time}-${accept ? "accept" : "decline"}`,
        });
      }
      if (!accept) {
        const l = normalizeLocale(guide.locale);
        await emailGuide(guide.user_id, {
          title: (closed
            ? { ru: "Туристу не подошло новое время, заявка закрыта", uz: "Yangi vaqt turistga töğri kelmadi, sörov yopildi", en: "The new time did not suit the traveller, the request is closed" }
            : { ru: "Туристу не подошло новое время", uz: "Yangi vaqt turistga töğri kelmadi", en: "The new time did not suit the traveller" })[l],
          lines: [booking.experience, dayTime(booking.date, booking.start_time), booking.customer_name],
          url: `${APP_BASE_URL}/guide`,
          locale: l,
          key: `proposal-${id}-${booking.proposed_date}-${booking.proposed_time}-decline`,
        });
      }

      await createNotification(supabaseAdmin, {
        userId: guide.user_id,
        type: "booking_proposal_response",
        entityId: booking.id,
        entityType: "booking",
        title: accept ? "Client accepted proposed time" : closed ? "Client declined proposed time, request closed" : "Client declined proposed time",
        body: `${booking.customer_name} — ${booking.experience}`,
        icon: accept ? "✅" : "❌",
        link: `/guide`,
      });
    }

  } catch (e) {
    console.error("Failed to notify guide of proposal response", e);
  }

  return { ok: true as const, accepted: accept };
}
