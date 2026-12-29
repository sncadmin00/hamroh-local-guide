import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { tashkent } from "@/lib/guide-trip.server";

/** One hour between two tours of a guide. The database trigger bookings_prevent_time_conflict uses the same hour. */
const GAP = 60 * 60000;
const DAY = 24 * 3600000;

export const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
export const todayTashkent = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
export const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && addDays(v, 0) === v;

/** Only a checked and published guide can be seen and booked. */
export async function isPublicGuide(guideId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("guides").select("id").eq("id", guideId).eq("published", true).eq("verified", true).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

/** Everything a guide is busy with between two dates, and a check for one start time. */
export async function loadGuideTime(guideId: string, from: string, to: string, exceptId?: string) {
  const [busy, blocks] = await Promise.all([
    supabaseAdmin.from("bookings").select("id, date, start_time, duration_minutes").eq("guide_id", guideId).in("status", ["pending", "confirmed"])
      .gte("date", addDays(from, -1)).lte("date", addDays(to, 1)).not("start_time", "is", null),
    supabaseAdmin.from("guide_time_blocks").select("starts_at, ends_at").eq("guide_id", guideId)
      .lt("starts_at", new Date(tashkent(addDays(to, 2))).toISOString()).gt("ends_at", new Date(tashkent(from)).toISOString()),
  ]);
  if (busy.error) throw new Error(busy.error.message);
  if (blocks.error) throw new Error(blocks.error.message);
  const taken = [
    ...(busy.data ?? []).filter((b) => b.id !== exceptId).map((b) => { const s = tashkent(b.date, b.start_time); return [s - GAP, s + (b.duration_minutes ?? 120) * 60000 + GAP] as const; }),
    ...(blocks.data ?? []).map((b) => [Date.parse(b.starts_at), Date.parse(b.ends_at)] as const),
  ];
  return {
    closed: (blocks.data ?? []).map((b) => [Date.parse(b.starts_at), Date.parse(b.ends_at)] as const),
    isFree: (date: string, time: string, minutes: number) => {
      const s = tashkent(date, time), e = s + minutes * 60000;
      return s > Date.now() && !taken.some(([a, b]) => a < e && s < b);
    },
  };
}

/** The weekly timetable of a tour as free starts between two dates. */
export function freeStarts(schedule: { weekday: number; start_time: string }[], time: Pick<Awaited<ReturnType<typeof loadGuideTime>>, "isFree">, hours: number, from: string, to: string) {
  const minutes = Math.max(30, Math.round(hours * 60));
  const out: { date: string; start_time: string; duration_minutes: number }[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    // 0 = Sunday … 6 = Saturday
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    const starts = new Set(schedule.filter((s) => Number(s.weekday) === day).map((s) => s.start_time.slice(0, 8)));
    for (const start of [...starts].sort()) if (time.isFree(date, start, minutes)) out.push({ date, start_time: start, duration_minutes: minutes });
  }
  return out;
}

export async function openGuideSlots(guideId: string, from: string, to: string, limit: number) {
  if (!(await isPublicGuide(guideId))) return [];
  const { data, error } = await supabaseAdmin.from("guide_availability_slots").select("id, date, start_time, duration_minutes")
    .eq("guide_id", guideId).eq("is_booked", false).gte("date", from).lte("date", to)
    .order("date", { ascending: true }).order("start_time", { ascending: true }).limit(1000);
  if (error) throw new Error(error.message);
  if (!data?.length) return [];
  const time = await loadGuideTime(guideId, from, to);
  return data.filter((s) => time.isFree(s.date, s.start_time, s.duration_minutes ?? 120)).slice(0, limit);
}

/** A slot sent by the client confirms a booking at once, so it has to be this guide's, free, and at exactly this time. */
export async function findOwnSlot(slotId: string, guideId: string, date: string, time: string | undefined) {
  if (!time) return null;
  const { data, error } = await supabaseAdmin.from("guide_availability_slots").select("id, date, start_time")
    .eq("id", slotId).eq("guide_id", guideId).eq("is_booked", false).eq("date", date).maybeSingle();
  if (error) throw new Error(error.message);
  return data && data.start_time.slice(0, 5) === time.slice(0, 5) ? data.id : null;
}
