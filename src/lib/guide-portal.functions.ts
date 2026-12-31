import { createServerFn } from "@tanstack/react-start";
import { tellTeamAboutTour } from "@/lib/email/team.server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";
import { normalizeLocale } from "@/lib/email-templates/_i18n";
import { presetReason } from "@/components/hm/guide-words";
import { bookingDetailsText, sendTelegramMessage } from "@/lib/telegram-notifications.server";
import { createNotification } from "@/lib/notifications.server";
import { mirrorBookingToGoogle } from "@/lib/google-calendar.server";
import { tashkent } from "@/lib/guide-trip.server";
import { maskContacts } from "@/lib/mask-contacts";
import { loadGuideTime } from "@/lib/slot-rules.server";
import { signBookingPdfMailToken } from "@/lib/booking-pdf.server";
import { translateTourFields, mapBaseLanguage } from "@/lib/translate-tour.server";
import { upsertTourCore, upsertTourInputSchema } from "@/lib/upsert-tour.server";

const APP_BASE_URL = "https://hamrohim.com";

/**
 * The guide (or the admin) and how to reach the traveller, for sending the notice only: never return this row to a guide.
 */
async function loadForAnswer(id: string, userId: string) {
  const [{ data, error }, { data: admin }] = await Promise.all([
    supabaseAdmin.from("bookings")
      .select("id, status, customer_email, customer_telegram_chat_id, customer_name, experience, date, start_time, duration_minutes, locale, guide_id, user_id, expires_at, guides(name, user_id)")
      .eq("id", id).maybeSingle(),
    supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  const guide = data?.guides as unknown as { name: string; user_id: string | null } | null;
  if (!data || (guide?.user_id !== userId && !admin)) throw new Error("Booking not found");
  const isAdmin = !!admin && guide?.user_id !== userId;
  // The deadline holds even while the expiry job has not closed the request yet.
  return { ...data, guide, isAdmin, late: !isAdmin && data.status === "pending" && !!data.expires_at && Date.parse(data.expires_at) <= Date.now() };
}


// Returns the guide record linked to the current user (or null), with referral stats
export const getMyGuide = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("guides")
      .select("id, name, slug, photo_url, tagline, price_per_day, referral_code, city_id, extra_city_ids, languages, verified_languages, cities(name)")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const { count } = await supabase
      .from("referral_clicks")
      .select("*", { count: "exact", head: true })
      .eq("guide_id", data.id);
    return { ...data, referral_clicks: count ?? 0 };
  });

// Record a language test result; verified only when B1+, otherwise removed.
export const recordMyLanguageTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    language: z.string().trim().min(1).max(80),
    level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2", "N/A"]),
    proof: z.string().min(10).max(1000),
  }).parse(input))
  .handler(async ({ context, data }) => {
    const { userId } = context;
    const { verifyLanguageProof } = await import("./language-proof.server");
    if (!verifyLanguageProof(data.proof, data.language, data.level)) throw new Error("Invalid test result");
    const { supabaseAdmin: supabase } = await import("@/integrations/supabase/client.server");
    const { data: guide, error: gErr } = await supabase
      .from("guides")
      .select("id, verified_languages")
      .eq("user_id", userId)
      .maybeSingle();
    if (gErr) throw new Error(gErr.message);
    if (!guide) throw new Error("Guide profile not found");

    const current = (guide.verified_languages ?? {}) as Record<string, string>;
    const next = { ...current };
    if (["B1", "B2", "C1", "C2"].includes(data.level)) {
      next[data.language] = data.level;
    } else {
      delete next[data.language];
    }
    const { error } = await supabase
      .from("guides")
      .update({ verified_languages: next })
      .eq("id", guide.id);
    if (error) throw new Error(error.message);
    return { ok: true, verified_languages: next };
  });

export const updateMyCities = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    extra_city_ids: z.array(z.string().uuid()).max(20),
  }).parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("guides")
      .update({ extra_city_ids: data.extra_city_ids })
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateMyLanguages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    languages: z.array(z.string().min(1).max(80)).max(30),
  }).parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("guides")
      .update({ languages: data.languages })
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMySlots = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: guide } = await supabase
      .from("guides").select("id").eq("user_id", userId).maybeSingle();
    if (!guide) return [];
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from("guide_availability_slots")
      .select("id, date, start_time, duration_minutes, is_booked, booking_id")
      .eq("guide_id", guide.id)
      .gte("date", today)
      .order("date", { ascending: true })
      .order("start_time", { ascending: true });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const addSlotSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  duration_minutes: z.number().int().min(30).max(720),
});

export const addSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => addSlotSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: guide } = await supabase
      .from("guides").select("id").eq("user_id", userId).maybeSingle();
    if (!guide) throw new Error("You are not linked to a guide profile yet.");
    const { error } = await supabase.from("guide_availability_slots").insert({
      guide_id: guide.id,
      date: data.date,
      start_time: data.start_time,
      duration_minutes: data.duration_minutes,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("guide_availability_slots")
      .delete()
      .eq("id", data.id)
      .eq("is_booked", false);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMyBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: guide } = await supabase
      .from("guides").select("id").eq("user_id", userId).maybeSingle();
    if (!guide) return [];
    const { data, error } = await supabase
      .from("bookings")
      .select("id, user_id, customer_name, experience, language, date, start_time, duration_minutes, guests, total, payment_method, status, notes, created_at, slot_id, proposed_date, proposed_time, proposed_note, proposed_at, expires_at, tour_id, tour_price, tours(slug, title, title_ru, title_uz, title_en, cover_url, meeting_point, meeting_lat, meeting_lng)")
      .eq("guide_id", guide.id)
      .order("date", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const updateBookingStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      status: z.enum(["confirmed", "declined", "cancelled"]),
      reason: z.string().trim().max(500).optional(),
    }).parse(input),
  )
  .handler(async ({ context, data }) => {
    const prior = await loadForAnswer(data.id, context.userId);
    // A guide accepts a request or cancels a confirmed booking only before its start. The admin still may later.
    if ((data.status === "confirmed" ? prior.status === "pending" : prior.status === "confirmed") && !prior.isAdmin && tashkent(prior.date, prior.start_time ?? "23:59") <= Date.now()) {
      throw new Error("NOT_CHANGED");
    }
    if (data.status === "confirmed" && prior.late) throw new Error("NOT_CHANGED");
    // An old page may still offer to decline a request that is confirmed by now.
    if (!(data.status === "declined" ? ["pending"] : ["pending", "confirmed"]).includes(prior.status)) throw new Error("NOT_CHANGED");
    const locale = normalizeLocale(prior.locale);
    const reason = data.reason ? presetReason(maskContacts(data.reason), locale) : undefined;

    const update: { status: typeof data.status; cancellation_reason?: string | null; cancelled_by?: string } = {
      status: data.status,
    };
    if (data.status !== "confirmed" && reason) update.cancellation_reason = reason;
    if (data.status === "cancelled") update.cancelled_by = prior.isAdmin ? "admin" : "guide";
    // A stale page must not bring back a booking the traveller has already cancelled.
    const { data: changed, error } = await supabaseAdmin
      .from("bookings")
      .update(update)
      .eq("id", data.id)
      .eq("status", prior.status)
      .select("id");
    if (error) throw new Error(error.message);
    if (!changed?.length) throw new Error("NOT_CHANGED");

    if (prior.status !== data.status) {
      try {
        const guide = prior.guide;
        if (prior.customer_email) {
          const pdfUrl = data.status === "confirmed"
            ? `${APP_BASE_URL}/api/public/bookings/${data.id}/pdf?token=${signBookingPdfMailToken(data.id)}`
            : undefined;
          await enqueueTransactionalEmail({
            supabase: supabaseAdmin,
            templateName: "booking-status-update-client",
            recipientEmail: prior.customer_email,
            templateData: {
              customerName: prior.customer_name,
              guideName: guide?.name ?? undefined,
              experience: prior.experience,
              date: prior.date,
              startTime: prior.start_time,
              reason,
              bookingUrl: `${APP_BASE_URL}/my-bookings`,
              pdfUrl,
              status: data.status,
              byHamroh: prior.isAdmin,
              locale,
            },
            idempotencyKey: `booking-status-${data.id}-${data.status}`,
          });
        }
        await sendTelegramMessage(prior.customer_telegram_chat_id, bookingDetailsText({
          title: `Booking ${data.status}`,
          guideName: guide?.name ?? undefined,
          customerName: prior.customer_name,
          experience: prior.experience,
          date: prior.date,
          startTime: prior.start_time,
          status: data.status,
          reason,
          url: `${APP_BASE_URL}/my-bookings`,
        }));

        // In-app notification for the client (if they have an account)
        if (prior.user_id) {
          const titleMap = {
            confirmed: "Booking confirmed",
            declined: "Booking declined",
            cancelled: "Booking cancelled",
          } as const;
          const iconMap = { confirmed: "✅", declined: "❌", cancelled: "⚠️" } as const;
          await createNotification(supabaseAdmin, {
            userId: prior.user_id,
            type: "booking_status",
            entityId: prior.id,
            entityType: "booking",
            title: titleMap[data.status],
            body: guide?.name ? `${prior.experience}, ${guide.name}` : prior.experience,
            icon: iconMap[data.status],
            link: `/my-bookings`,
          });
        }
      } catch (e) {
        console.error("Failed to notify client of status change", e);
      }
    }


    // Mirror booking change to Google Calendar (best-effort)
    try {
      await mirrorBookingToGoogle(data.id);
    } catch (e) {
      console.error("[booking-status] google mirror failed", e);
    }

    return { ok: true };
  });


export const proposeBookingTime = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
      note: z.string().trim().max(500).optional(),
    }).parse(input),
  )
  .handler(async ({ context, data }) => {
    const prior = await loadForAnswer(data.id, context.userId);
    const note = data.note ? maskContacts(data.note) : undefined;
    if (!["pending", "confirmed"].includes(prior.status as string)) {
      throw new Error("Cannot propose new time for this booking");
    }
    if (prior.late) throw new Error("NOT_CHANGED");

    if (tashkent(data.date, data.time) <= Date.now()) throw new Error("PAST_TIME");
    const own = await loadGuideTime(prior.guide_id, data.date, data.date, data.id);
    if (!own.isFree(data.date, data.time, prior.duration_minutes ?? 120)) throw new Error("TIME_CONFLICT");
    const deadline = Math.min(Date.now() + 24 * 3600000, tashkent(data.date, data.time));

    const { data: changed, error } = await supabaseAdmin
      .from("bookings")
      .update({
        proposed_date: data.date,
        proposed_time: data.time,
        proposed_note: note ?? null,
        proposed_at: new Date().toISOString(),
        // A confirmed booking stays confirmed at its old time until the traveller agrees.
        // For a request the old deadline was the guide's: without a new one the expiry job closes the offer before the traveller sees it.
        ...(prior.status === "pending" ? { expires_at: new Date(deadline).toISOString() } : {}),
      })
      .eq("id", data.id)
      .eq("status", prior.status)
      .select("id");
    if (error) throw new Error(error.message);
    if (!changed?.length) throw new Error("NOT_CHANGED");

    try {
      const guide = prior.guide;
      if (prior.customer_email) {
        await enqueueTransactionalEmail({
          supabase: supabaseAdmin,
          templateName: "booking-status-update-client",
          recipientEmail: prior.customer_email,
          templateData: {
            customerName: prior.customer_name,
            guideName: guide?.name ?? undefined,
            experience: prior.experience,
            date: prior.date,
            startTime: String(prior.start_time ?? "").slice(0, 5) || undefined,
            newDate: data.date,
            newStartTime: data.time,
            reason: note || undefined,
            bookingUrl: `${APP_BASE_URL}/my-bookings`,
            status: "rescheduled",
            locale: normalizeLocale(prior.locale),
          },
          idempotencyKey: `booking-propose-${data.id}-${data.date}-${data.time}`,
        });
      }
      await sendTelegramMessage(prior.customer_telegram_chat_id, bookingDetailsText({
        title: "Guide proposed a new time",
        guideName: guide?.name ?? undefined,
        customerName: prior.customer_name,
        experience: prior.experience,
        date: data.date,
        startTime: data.time,
        status: "pending",
        reason: note,
        url: `${APP_BASE_URL}/my-bookings`,
      }));

      if (prior.user_id) {
        await createNotification(supabaseAdmin, {
          userId: prior.user_id,
          type: "booking_proposal",
          entityId: prior.id,
          entityType: "booking",
          title: "Guide proposed a new time",
          body: `${prior.experience} — ${data.date.split("-").reverse().join(".")}, ${data.time.slice(0, 5)}`,
          icon: "🕒",
          link: `/my-bookings`,
        });
      }
    } catch (e) {
      console.error("Failed to notify client of proposed time", e);
    }


    return { ok: true };
  });

// ---------- Tours (guide-owned) ----------

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "tour";
}

export const listMyTours = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: guide } = await supabase
      .from("guides")
      .select("id, languages, city_id, extra_city_ids")
      .eq("user_id", userId)
      .maybeSingle();
    if (!guide) {
      return {
        guide: null,
        cities: [] as Array<{ id: string; slug: string; name: string; lat: number; lng: number }>,
        tours: [] as any[],
      };
    }
    const cityIds = [guide.city_id, ...((guide.extra_city_ids ?? []) as string[])];
    const [{ data: cityRows }, { data: tourRows, error }] = await Promise.all([
      supabase.from("cities").select("id, slug, name, lat, lng").in("id", cityIds),
      supabase
        .from("tours")
        .select("id, slug, title, title_ru, title_en, title_uz, short_description, short_description_ru, short_description_en, short_description_uz, cover_url, city_id, duration_hours, price_from, price_by_language, pricing_mode, base_language, language_multipliers, group_prices, pricing_modes, fixed_price, fixed_max_guests, per_person_price, group_tiers, max_guests, children_free_under, transport_included, languages, highlights, highlights_ru, highlights_en, highlights_uz, included, included_ru, included_en, included_uz, not_included, not_included_ru, not_included_en, not_included_uz, meeting_point, end_point, meeting_lat, meeting_lng, end_lat, end_lng, end_same_as_meeting, published, sort_order, moderation_status, rejection_reason, submitted_at, moderated_at, tour_categories(category_id)")
        .eq("guide_id", guide.id)
        .order("sort_order", { ascending: true }),
    ]);
    if (error) throw new Error(error.message);
    const tours = (tourRows ?? []).map((t: any) => ({
      ...t,
      category_ids: ((t.tour_categories ?? []) as Array<{ category_id: string }>).map((tc) => tc.category_id),
    }));
    return {
      guide: { id: guide.id, languages: (guide.languages ?? []) as string[], city_id: guide.city_id },
      cities: (cityRows ?? []) as Array<{ id: string; slug: string; name: string; lat: number; lng: number }>,
      tours,
    };
  });

// ---- upsertTour (delegates to shared core in upsert-tour.server) ----

export const upsertTour = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => upsertTourInputSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { userId } = context;
    const tour = await upsertTourCore(data, userId);
    return { ok: true, id: tour.id as string, tour };
  });

export const deleteTour = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: guide } = await supabase
      .from("guides").select("id").eq("user_id", userId).maybeSingle();
    if (!guide) throw new Error("You are not linked to a guide profile yet.");
    const { error } = await supabase
      .from("tours").delete().eq("id", data.id).eq("guide_id", guide.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Guide submits a draft/rejected tour for admin review.
export const submitTourForReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: guide } = await supabase
      .from("guides").select("id").eq("user_id", userId).maybeSingle();
    if (!guide) throw new Error("You are not linked to a guide profile yet.");

    const { data: tour, error: tErr } = await supabase
      .from("tours")
      .select("id, moderation_status, title, city_id, duration_hours, pricing_modes, meeting_point, meeting_lat, meeting_lng")
      .eq("id", data.id)
      .eq("guide_id", guide.id)
      .maybeSingle();
    if (tErr) throw new Error(tErr.message);
    if (!tour) throw new Error("Tour not found or not owned by this guide.");

    if (tour.moderation_status === "pending_review") {
      return { ok: true, moderation_status: "pending_review" as const, already: true };
    }
    if (tour.moderation_status === "approved") {
      throw new Error("Tour is already approved. Make edits to submit changes for review.");
    }
    if (!tour.title || !tour.city_id || !tour.duration_hours || !(tour.pricing_modes ?? []).length) {
      throw new Error("Fill in title, city, duration and at least one pricing mode before submitting.");
    }
    if (!tour.meeting_point?.trim() || tour.meeting_lat == null || tour.meeting_lng == null) {
      throw new Error("MEETING_POINT_REQUIRED");
    }

    const { error } = await (supabaseAdmin as any)
      .from("tours")
      .update({
        moderation_status: "pending_review",
        submitted_at: new Date().toISOString(),
        rejection_reason: null,
      })
      .eq("id", tour.id);
    if (error) throw new Error(error.message);
    await tellTeamAboutTour(tour.id);

    return { ok: true, moderation_status: "pending_review" as const };
  });

