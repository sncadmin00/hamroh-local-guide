import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cancelAsClient } from "@/lib/cancel-booking.server";
import { answerProposal } from "@/lib/proposal.server";
import { TRIP_BUCKET, tashkent, tripCode, tripPhotoPath } from "@/lib/guide-trip.server";

const TOUR = "slug, title, title_ru, title_uz, title_en, cover_url, meeting_point, meeting_point_i18n, meeting_lat, meeting_lng, cities(slug)";

// Loaded with the admin client and filtered by the signed-in user, so a trip keeps its tour and guide even if they are hidden later.
export const listMyBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { data, error } = await supabaseAdmin
      .from("bookings")
      .select(`id, experience, language, date, start_time, duration_minutes, status, proposed_date, proposed_time, proposed_note, expires_at, guests, total, cancellation_reason, cancelled_by, cancelled_free, tour_id, guides(name, slug, photo_url, cities(slug)), tours(${TOUR})`)
      .eq("user_id", userId)
      .in("status", ["pending", "confirmed", "completed", "declined", "cancelled", "expired"])
      .order("date", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as any[];
    const over = (r: any) => r.status === "completed"
      || (r.status === "confirmed" && (r.start_time ? tashkent(r.date, r.start_time) + (r.duration_minutes ?? 120) * 60000 : tashkent(r.date) + 86400000) < Date.now());
    const past = rows.filter(over).map((r) => r.id as string);

    const photos = new Map<string, string>();
    const reviewed = new Set<string>();
    if (past.length) {
      const [signed, reviews] = await Promise.all([
        supabaseAdmin.storage.from(TRIP_BUCKET).createSignedUrls(past.map(tripPhotoPath), 60 * 60 * 24),
        supabaseAdmin.from("reviews").select("booking_id").eq("user_id", userId).in("booking_id", past),
      ]);
      past.forEach((id) => {
        const hit = signed.data?.find((s) => s.path === tripPhotoPath(id) && !s.error);
        if (hit?.signedUrl) photos.set(id, hit.signedUrl);
      });
      reviews.data?.forEach((r) => reviewed.add(r.booking_id as string));
    }

    return rows.map((r) => {
      const { cities: tourCity, ...tour } = r.tours ?? {};
      return {
        id: r.id as string,
        experience: r.experience as string,
        date: r.date as string,
        start_time: r.start_time as string | null,
        minutes: r.duration_minutes as number | null,
        guests: r.guests as number,
        total: r.total as number | null,
        language: r.language as string | null,
        status: r.status as "pending" | "confirmed" | "completed" | "declined" | "cancelled" | "expired",
        // The expiry job writes a technical note here, so only words from a person are passed on.
        reason: (["declined", "cancelled"].includes(r.status) ? r.cancellation_reason : null) as string | null,
        cancelled_free: (r.status === "cancelled" && r.cancelled_by === "client" ? r.cancelled_free : null) as boolean | null,
        cancelled_by: (r.status === "cancelled" ? r.cancelled_by : null) as string | null,
        over: over(r) as boolean,
        proposed_date: r.proposed_date as string | null,
        proposed_time: r.proposed_time as string | null,
        proposed_note: r.proposed_note as string | null,
        expires_at: r.expires_at as string | null,
        canReview: !!r.tour_id,
        reviewed: reviewed.has(r.id),
        photo: photos.get(r.id) ?? null,
        code: ["confirmed", "completed"].includes(r.status) ? tripCode(r.id) : null,
        city: (tourCity?.slug ?? r.guides?.cities?.slug ?? null) as string | null,
        guide: { slug: (r.guides?.slug ?? null) as string | null, name: (r.guides?.name ?? "") as string, photo_url: (r.guides?.photo_url ?? null) as string | null },
        tour: (r.tours ? tour : null) as MyTripTour | null,
      };
    });
  });

type MyTripTour = {
  slug: string; title: string; title_ru: string | null; title_uz: string | null; title_en: string | null;
  cover_url: string | null; meeting_point: string | null; meeting_point_i18n: { [k: string]: string } | null; meeting_lat: number | null; meeting_lng: number | null;
};
export type MyTrip = Awaited<ReturnType<typeof listMyBookings>>[number];

// Client cancels their own booking
export const cancelBookingAsClient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      id: z.string().uuid(),
      reason: z.string().trim().max(500).optional(),
    }).parse(input),
  )
  .handler(({ context, data }) => cancelAsClient(data.id, context.userId, data.reason));

// Client accepts or declines a guide's proposed alternative time
export const respondToProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), accept: z.boolean() }).parse(input))
  .handler(({ context, data }) => answerProposal(data.id, context.userId, data.accept));
