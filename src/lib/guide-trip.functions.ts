import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { TRIP_BUCKET, readTripCode, tashkent, tripCode, tripPhotoPath } from "@/lib/guide-trip.server";

/*
 * Guide's own texts live in calendar_events (readable by its guide only), marked by `color`:
 *   note              private note for a day
 *   note:<booking>    private note for a booking
 *   bring:<booking>   «what to bring», shown on the invitation
 *   words:<booking>   guide's words, shown on the page after the tour
 */
const UUID = z.string().uuid();
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const CODE = z.string().min(10).max(80);
const TOUR = "slug, title, title_ru, title_uz, title_en, cover_url, meeting_point, meeting_point_i18n, meeting_lat, meeting_lng, highlights, highlights_ru, highlights_uz, highlights_en, wear, wear_ru, wear_uz, wear_en";

export type GuideText = { kind: "note" | "bring" | "words"; key: string; text: string };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function guideIdOf(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase.from("guides").select("id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.id) throw new Error("Not a guide");
  return data.id as string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ownBooking(supabase: any, guideId: string, id: string) {
  const { data, error } = await supabase.from("bookings").select("id, date, start_time, status").eq("id", id).eq("guide_id", guideId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Booking not found");
  return data as { id: string; date: string; start_time: string | null; status: string };
}

export const listGuideTexts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GuideText[]> => {
    const guideId = await guideIdOf(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("calendar_events")
      .select("color, notes, starts_at")
      .eq("guide_id", guideId)
      .eq("source", "manual")
      .or('color.eq.note,color.like."note:*",color.like."bring:*",color.like."words:*"')
      .order("updated_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => {
      const [kind, id] = String(r.color).split(":");
      return { kind: kind as GuideText["kind"], key: id ?? new Date(Date.parse(r.starts_at) + 5 * 3600000).toISOString().slice(0, 10), text: r.notes ?? "" };
    });
  });

/** Empty text removes the entry. */
export const saveGuideText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { kind: GuideText["kind"]; key: string; text: string }) =>
    z.object({ kind: z.enum(["note", "bring", "words"]), key: z.union([UUID, DAY]), text: z.string().trim().max(1000) })
      .refine((v) => v.kind === "note" || UUID.safeParse(v.key).success, { message: "Booking required" }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const guideId = await guideIdOf(supabase, userId);
    const isDay = DAY.safeParse(data.key).success;
    let starts = isDay ? tashkent(data.key, "00:00") : 0;
    if (!isDay) {
      const b = await ownBooking(supabase, guideId, data.key);
      // Shared texts are kept away from real dates, so they never show up in the day's events.
      starts = data.kind === "note" ? tashkent(b.date, b.start_time) : Date.UTC(2000, 0, 1);
    }
    const color = isDay ? "note" : `${data.kind}:${data.key}`;
    const row = { title: data.text.slice(0, 80) || "-", notes: data.text, starts_at: new Date(starts).toISOString(), ends_at: new Date(starts + 3600000).toISOString(), all_day: isDay };
    const mine = () => {
      const q = supabase.from("calendar_events").select("id").eq("guide_id", guideId).eq("source", "manual").eq("color", color);
      return isDay ? q.eq("starts_at", row.starts_at) : q;
    };
    const { data: found, error: fErr } = await mine();
    if (fErr) throw new Error(fErr.message);
    const ids = (found ?? []).map((r) => r.id);
    if (!data.text) {
      if (ids.length) {
        const { error } = await supabase.from("calendar_events").delete().in("id", ids).eq("guide_id", guideId);
        if (error) throw new Error(error.message);
      }
      return { ok: true };
    }
    const { error } = ids.length
      ? await supabase.from("calendar_events").update(row).in("id", ids).eq("guide_id", guideId)
      : await supabase.from("calendar_events").insert({ ...row, guide_id: guideId, type: "personal", source: "manual", location: "", color });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Link code of the trip page, for the guide of this booking only. */
export const getTripLink = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { booking_id: string }) => z.object({ booking_id: UUID }).parse(input))
  .handler(async ({ data, context }) => {
    const guideId = await guideIdOf(context.supabase, context.userId);
    const b = await ownBooking(context.supabase, guideId, data.booking_id);
    if (!["confirmed", "completed"].includes(b.status)) throw new Error("Only confirmed tours have a page");
    return { code: tripCode(b.id), photo: await photoUrl(b.id) };
  });

export const uploadTripPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { booking_id: string; jpeg: string }) => z.object({ booking_id: UUID, jpeg: z.string().min(100).max(6_000_000).regex(/^[A-Za-z0-9+/]+=*$/) }).parse(input))
  .handler(async ({ data, context }) => {
    const guideId = await guideIdOf(context.supabase, context.userId);
    const b = await ownBooking(context.supabase, guideId, data.booking_id);
    if (!["confirmed", "completed"].includes(b.status) || tashkent(b.date, b.start_time) > Date.now()) throw new Error("The tour has not started yet");
    const bytes = Buffer.from(data.jpeg, "base64");
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new Error("Not a JPEG image");
    const { error } = await supabaseAdmin.storage.from(TRIP_BUCKET).upload(tripPhotoPath(b.id), bytes, { contentType: "image/jpeg", upsert: true, cacheControl: "0" });
    if (error) throw new Error(error.message);
    return { ok: true, photo: await photoUrl(b.id) };
  });

/** Anyone holding the private link can take the group photo down at once. */
export const removeTripPhoto = createServerFn({ method: "POST" })
  .inputValidator((input: { code: string }) => z.object({ code: CODE }).parse(input))
  .handler(async ({ data }) => {
    const id = readTripCode(data.code);
    if (!id) throw new Error("Not found");
    const { error } = await supabaseAdmin.storage.from(TRIP_BUCKET).remove([tripPhotoPath(id)]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

async function photoUrl(bookingId: string): Promise<string | null> {
  const { data } = await supabaseAdmin.storage.from(TRIP_BUCKET).createSignedUrl(tripPhotoPath(bookingId), 60 * 60 * 24);
  return data?.signedUrl ?? null;
}

type TourText = { slug: string; title: string; title_ru: string | null; title_uz: string | null; title_en: string | null; cover_url: string | null; meeting_point: string | null; meeting_point_i18n: { [k: string]: string } | null; meeting_lat: number | null; meeting_lng: number | null; highlights: string[] | null; highlights_ru: string[] | null; highlights_uz: string[] | null; highlights_en: string[] | null; wear: string; wear_ru: string | null; wear_uz: string | null; wear_en: string | null };
export type Trip = {
  id: string; state: "before" | "after" | "cancelled" | "moving"; guest: string; account: boolean; guests: number; language: string | null;
  date: string; time: string | null; minutes: number; experience: string; tour: TourText | null;
  guide: { name: string; slug: string; photo_url: string | null }; city: string; bring: string; words: string; photo: string | null;
  /** «Рядом с туром», after the tour: up to three guidebook places of the same city. Empty: no block. */
  near: { name: Words; photo: string; pos: string | null }[];
};
type Words = { ru?: string; uz?: string; en?: string };

/** Same rule as nearPlaces() in the app: the tour's own place is left out, the closest go first when the points are known. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function nearPlaces(cityId: string | null | undefined, tour: any): Promise<Trip["near"]> {
  if (!cityId) return [];
  const { data, error } = await supabaseAdmin.from("places").select("*").eq("city_id", cityId).eq("published", true).not("photo_url", "is", null).order("sort_order");
  if (error) return [];
  const titles = [tour.title, tour.title_ru, tour.title_uz, tour.title_en].filter(Boolean).join(" ").toLowerCase();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const names = (p: any): Words => (p.name_i18n && Object.keys(p.name_i18n).length ? p.name_i18n : { ru: p.name, uz: p.name, en: p.name });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const far = (p: any) => (tour.meeting_lat == null || tour.meeting_lng == null || p.lat == null || p.lng == null ? Infinity
    : (p.lat - tour.meeting_lat) ** 2 + ((p.lng - tour.meeting_lng) * Math.cos((tour.meeting_lat * Math.PI) / 180)) ** 2);
  return (data ?? []).filter((p) => !Object.values(names(p)).some((n) => n && titles.includes(String(n).toLowerCase())))
    .map((p) => ({ p, d: far(p) })).sort((a, b) => (a.d === b.d ? 0 : a.d - b.d)).slice(0, 3)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map(({ p }) => ({ name: names(p), photo: p.photo_url as string, pos: (p as any).photo_pos ?? null }));
}

/** Public page behind the private link. Never returns price, contacts, surname or private notes. */
export const getTrip = createServerFn({ method: "GET" })
  .inputValidator((input: { code: string }) => z.object({ code: CODE }).parse(input))
  .handler(async ({ data }): Promise<Trip | null> => {
    const id = readTripCode(data.code);
    if (!id) return null;
    const { data: b, error } = await supabaseAdmin
      .from("bookings")
      .select(`id, status, customer_name, user_id, guests, language, proposed_date, date, start_time, duration_minutes, experience, guide_id, tours(${TOUR}, cities(id, slug)), guides(name, slug, photo_url, city_id, cities(slug))`)
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!b) return null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = b as any;
    // The guide suggested another time for a tour that already had its link.
    const moving = r.status === "pending" && !!r.proposed_date;
    if (!moving && !["confirmed", "completed", "cancelled", "declined"].includes(r.status)) return null;
    const minutes = Number(r.duration_minutes ?? 120);
    const over = r.status === "completed" || tashkent(r.date, r.start_time ?? "23:59") + (r.start_time ? minutes : 0) * 60000 < Date.now();
    const state = moving ? "moving" : r.status === "cancelled" || r.status === "declined" ? "cancelled" : over ? "after" : "before";
    const texts = state === "cancelled" || state === "moving" ? [] : (await supabaseAdmin.from("calendar_events").select("color, notes").eq("guide_id", r.guide_id).in("color", [`bring:${id}`, `words:${id}`])).data ?? [];
    const text = (k: string) => texts.find((t) => t.color === `${k}:${id}`)?.notes ?? "";
    const { cities: tourCity, ...tour } = (r.tours ?? {}) as TourText & { cities?: { id: string; slug: string } | null };
    return {
      id, state, guest: String(r.customer_name ?? "").trim().split(/\s+/)[0] ?? "", account: !!r.user_id, guests: r.guests, language: r.language,
      date: r.date, time: r.start_time ? String(r.start_time).slice(0, 5) : null, minutes, experience: r.experience,
      // After a cancellation the page says only that: no address, no map.
      tour: r.tours && (state === "before" || state === "after") ? tour : null,
      guide: { name: r.guides?.name ?? "", slug: r.guides?.slug ?? "", photo_url: r.guides?.photo_url ?? null },
      city: tourCity?.slug ?? r.guides?.cities?.slug ?? "tashkent",
      bring: state === "before" ? text("bring") : "", words: state === "after" ? text("words") : "", photo: state === "after" ? await photoUrl(id) : null,
      near: state === "after" ? await nearPlaces(tourCity?.id ?? r.guides?.city_id, r.tours ?? {}) : [],
    };
  });

/**
 * Opens a piece of closed time. The rest of each block stays closed with its reason.
 * Not done through blockTime: that refuses a piece with a booking inside, although it was closed already.
 * Returns the opened pieces, for undo.
 */
export const openTime = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { ranges: { from: string; to: string }[]; id?: string }) => {
    const T = z.string().datetime({ offset: true });
    return z.object({ ranges: z.array(z.object({ from: T, to: T })).min(1).max(60), id: UUID.optional() }).parse(input);
  })
  .handler(async ({ data, context }): Promise<{ starts_at: string; ends_at: string; reason: string | null }[]> => {
    const { supabase, userId } = context;
    const guideId = await guideIdOf(supabase, userId);
    const iso = (ms: number) => new Date(ms).toISOString();
    const ranges = data.ranges.map((r) => [Date.parse(r.from), Date.parse(r.to)] as const).filter(([a, z]) => z > a).sort((x, y) => x[0] - y[0]);
    if (!ranges.length) return [];
    let q = supabase.from("guide_time_blocks").select("id, starts_at, ends_at, reason, source").eq("guide_id", guideId)
      .lt("starts_at", iso(Math.max(...ranges.map((r) => r[1])))).gt("ends_at", iso(ranges[0]![0]));
    if (data.id) q = q.eq("id", data.id);
    const { data: blocks, error } = await q;
    if (error) throw new Error(error.message);
    const opened: { starts_at: string; ends_at: string; reason: string | null }[] = [];
    for (const b of blocks ?? []) {
      const start = Date.parse(b.starts_at), end = Date.parse(b.ends_at), rest: [number, number][] = [], cut: [number, number][] = [];
      let at = start;
      for (const [f, t] of ranges) {
        const a = Math.max(at, f), z = Math.min(end, t);
        if (z <= a) continue;
        if (a > at) rest.push([at, a]);
        cut.push([a, z]);
        at = z;
      }
      if (!cut.length) continue;
      if (at < end) rest.push([at, end]);
      // What stays closed is written first, so a failure can never open extra time.
      let added: string[] = [];
      if (rest.length) {
        const { data: rows, error: e } = await supabase.from("guide_time_blocks")
          .insert(rest.map(([a, z]) => ({ guide_id: guideId, starts_at: iso(a), ends_at: iso(z), reason: b.reason, source: b.source, created_by: userId }))).select("id");
        if (e) throw new Error(e.message);
        added = (rows ?? []).map((r) => r.id as string);
      }
      const { error: dErr } = await supabase.from("guide_time_blocks").delete().eq("id", b.id).eq("guide_id", guideId);
      if (dErr) {
        if (added.length) await supabase.from("guide_time_blocks").delete().in("id", added).eq("guide_id", guideId);
        throw new Error(dErr.message);
      }
      opened.push(...cut.map(([a, z]) => ({ starts_at: iso(a), ends_at: iso(z), reason: b.reason })));
    }
    return opened;
  });

/** Public: which of the next 60 days are free. Never says why a day is busy. */
export const getGuideFreeDays = createServerFn({ method: "GET" })
  .inputValidator((input: { guide_id: string }) => z.object({ guide_id: UUID }).parse(input))
  .handler(async ({ data }): Promise<string[]> => {
    const day = (n: number) => new Date(Date.now() + 5 * 3600000 + n * 86400000).toISOString().slice(0, 10);
    const days = Array.from({ length: 60 }, (_, i) => day(i + 1));
    const first = days[0]!, last = days[59]!;
    const { data: g } = await supabaseAdmin.from("guides").select("id").eq("id", data.guide_id).eq("published", true).maybeSingle();
    if (!g) return [];
    const [bk, bl] = await Promise.all([
      supabaseAdmin.from("bookings").select("date").eq("guide_id", g.id).in("status", ["pending", "confirmed"]).gte("date", first).lte("date", last),
      supabaseAdmin.from("guide_time_blocks").select("starts_at, ends_at").eq("guide_id", g.id).gt("ends_at", new Date(tashkent(first)).toISOString()).lt("starts_at", new Date(tashkent(last) + 86400000).toISOString()),
    ]);
    if (bk.error) throw new Error(bk.error.message);
    if (bl.error) throw new Error(bl.error.message);
    const busy = new Set((bk.data ?? []).map((b) => b.date as string));
    return days.filter((d) => {
      if (busy.has(d)) return false;
      const s = tashkent(d, "08:00"), e = tashkent(d, "20:00");
      const taken = (bl.data ?? []).reduce((n, b) => n + Math.max(0, Math.min(e, Date.parse(b.ends_at)) - Math.max(s, Date.parse(b.starts_at))), 0);
      return taken < 3 * 3600000; // a short break does not close the day
    });
  });
