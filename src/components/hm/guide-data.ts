import { useEffect, useSyncExternalStore } from "react";
import { supabase as client } from "@/integrations/supabase/client";
import { maskContacts } from "@/lib/mask-contacts";
import { addDays, first, todayIso } from "./base";

// The same data code as in the app, so a guide sees the same thing in both.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const supabase = client as Any;

const GUIDE_COLUMNS =
  "id,slug,user_id,name,city_id,extra_city_ids,photo_url,cover_url,tagline,bio,languages,verified_languages,specialties,price_per_day,rating,reviews,verified,licensed,licensed_at,identity_verified,instant_book,completed_tours_count,avg_response_minutes,has_transport,transport_seats,buffer_minutes,referral_code,locale,published,created_at";
const BOOKING_COLUMNS =
  "id,user_id,guide_id,tour_id,experience,language,date,start_time,duration_minutes,status,guests,adults,children,tour_price,service_fee_amount,total,payment_method,notes,cancellation_reason,created_at";

/* ---------- time and money ---------- */
const HOUR = 3600000;
export const tashkentToday = (n = 0) => addDays(todayIso(), n);
export const startsAt = (date: string, time?: string | null) => Date.parse(`${date}T${(time || "00:00").slice(0, 5)}:00+05:00`);
const tashkentTime = (iso: string) => new Date(Date.parse(iso) + 5 * HOUR).toISOString().slice(11, 16);
export function isOver(b: Any) {
  if (b.status === "completed") return true;
  return (b.start_time ? startsAt(b.date, b.start_time) + (b.duration_minutes || 120) * 60000 : startsAt(b.date) + 24 * HOUR) < Date.now();
}
export const isStarted = (b: Any) => (b.start_time ? startsAt(b.date, b.start_time) : startsAt(b.date) + 24 * HOUR) <= Date.now();
/** A request nobody answered before its start: shown as expired. An offered later time still waits for the traveller. */
export const lapsed = (b: Any) => b.status === "pending" && isStarted(b) && !(b.proposed_date && startsAt(b.proposed_date, b.proposed_time) > Date.now());
/** `tour` is the guide's own price, `total` is what the traveller hands over. */
export const bookingMoney = (b: Any) => {
  const tour = Number(b.tour_price) || Number(b.total) || 0;
  return { tour, total: Number(b.total) || tour + (Number(b.service_fee_amount) || 0), commission: Number(b.commission_amount) || 0 };
};
export const cashDue = (b: Any) => (b.payment_method !== "online" && ["pending", "confirmed", "completed"].includes(b.status) ? bookingMoney(b).total : 0);
export const guestName = (b: Any) => maskContacts(first(b.customer_name || "")) || "•";

/** The guide's own price of a tour, without the Hamroh fee. */
export function ownPrice(x: Any): number {
  const m: string[] = x.pricing_modes || [], tiers = (x.group_tiers || []).map((q: Any) => Number(q.price)).filter((p: number) => p > 0);
  if ((m.includes("fixed") || !m.length) && Number(x.fixed_price) > 0) return Number(x.fixed_price);
  if (m.includes("per_person") && Number(x.per_person_price) > 0) return Number(x.per_person_price);
  return tiers.length ? Math.min(...tiers) : Number(x.price_from) || 0;
}
/** draft, review, fix (sent back), paused or live. */
export const stateOf = (x: Any): "draft" | "review" | "fix" | "paused" | "live" =>
  x.moderation_status === "approved" ? (x.published ? "live" : "paused") : x.moderation_status === "pending_review" ? "review" : x.moderation_status === "rejected" ? "fix" : "draft";

/** What to write on a tour: an edit of an approved one waits for the team while tourists see the old version. */
export const markOf = (x: Any) => { const s = stateOf(x); return s === "live" && x.rev ? (x.rev.status === "pending" ? "review" : "fix") : s; };
export const reasonOf = (x: Any): string => (stateOf(x) === "fix" ? x.rejection_reason : x.rev?.status === "rejected" ? x.rev.reason : "") || "";

/** Everything on the guide's own pages. One copy for all of them, so a change on one page is seen on the others. */
export type Block = { id: string; starts_at: string; ends_at: string; reason: string | null };
/** A guide's own order: time that is closed for bookings. */
export type Own = { id: string; date: string; time: string; end: string; name: string };
export type GuideState = {
  uid: string; ready: boolean; failed: boolean; /** No guide belongs to this account. */ none: boolean; guide: Any; bookings: Any[]; blocks: Block[]; notes: Record<string, { id: string; text: string }>;
  tours: Any[]; times: Record<string, string[]>; days: Record<string, number[]>; unread: Record<string, number>; bell: boolean; tips: Any[];
};
const EMPTY: GuideState = { uid: '', ready: false, failed: false, none: false, guide: null, bookings: [], blocks: [], notes: {}, tours: [], times: {}, days: {}, unread: {}, bell: false, tips: [] };
let state = EMPTY;
const subs = new Set<() => void>();
const set = (v: Partial<GuideState>) => { state = { ...state, ...v }; subs.forEach((f) => f()); };
let run = 0;

const plus = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dayOf = (iso: string) => new Date(Date.parse(iso) + 5 * 3600000).toISOString().slice(0, 10);
const at = (day: string, time = '00:00') => `${day}T${time.slice(0, 5)}:00+05:00`;
const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const byStart = (a: Any, b: Any) => startsAt(a.date, a.start_time) - startsAt(b.date, b.start_time);

const WITH = ',customer_name,expires_at,commission_amount,cancelled_by,proposed_date,proposed_time,proposed_note,proposed_at,tours(id,slug,title,title_ru,title_uz,title_en,city_id,meeting_point,meeting_lat,meeting_lng,cover_url)';
const OLD = ',customer_name,commission_amount,tours(id,slug,title,title_ru,title_uz,title_en,city_id,meeting_point,meeting_lat,meeting_lng,cover_url)';

export async function loadGuide(uid?: string) {
  const id = uid || state.uid;
  if (!id) return;
  if (id !== state.uid) state = { ...EMPTY, uid: id };
  const mine = ++run;
  try {
    const g = await supabase.from('guides').select(GUIDE_COLUMNS).eq('user_id', id).maybeSingle();
    const guide: Any = g.data;
    if (mine !== run) return;
    if (g.error || !guide) { set({ ready: true, failed: !!g.error, none: !g.error }); return; }
    const from = at(tashkentToday(-1));
    const ask = (c: string) => supabase.from('bookings').select(BOOKING_COLUMNS + c).eq('guide_id', guide.id).order('date', { ascending: false }).limit(300);
    const [first, bl, nt, tr, bell, tips] = await Promise.all([
      ask(WITH),
      supabase.from('guide_time_blocks').select('id,starts_at,ends_at,reason').eq('guide_id', guide.id).gte('ends_at', from).order('starts_at').limit(1000),
      supabase.from('calendar_events').select('id,starts_at,title,notes').eq('guide_id', guide.id).eq('color', 'note').order('starts_at').limit(1000),
      supabase.from('tours').select('*').eq('guide_id', guide.id).order('sort_order'),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', id).eq('read', false),
      supabase.from('place_suggestions').select('id,name,description,city_name,photo_url,status,created_at').eq('submitted_by', id).order('created_at', { ascending: false }),
    ]);
    // Photos of tips are kept closed: a signed link opens them for an hour.
    const paths = (tips.data || []).map((x: Any) => x.photo_url).filter((x: Any) => x && !/^http/.test(x));
    const links = paths.length ? (await supabase.storage.from('place-suggestions').createSignedUrls(paths, 3600)).data || [] : [];
    const b: Any = first.error ? await ask(OLD) : first;
    const tours: Any[] = tr.data || state.tours;
    const sch = tours.length ? await supabase.from('tour_schedules').select('tour_id,weekday,start_time,is_active').in('tour_id', tours.map((x) => x.id)) : { data: [] as Any[], error: null };
    // `rev`: the waiting edit, null when there is none, undefined when it could not be read.
    const rv: Any = tours.length ? await (supabase as Any).from('tour_revisions').select('tour_id,data,status,reason').in('tour_id', tours.map((x) => x.id)) : { data: [] };
    const files = (rv.data || []).map((r: Any) => r.data.cover_path).filter(Boolean);
    const shown = files.length ? (await supabase.storage.from('tour-photos-review').createSignedUrls(files, 3600)).data || [] : [];
    const withEdit = (x: Any) => { const r = rv.data?.find((q: Any) => q.tour_id === x.id) ?? null; return { ...x, rev: rv.error ? undefined : r && { ...r, photo: shown.find((l: Any) => l.path === r.data.cover_path)?.signedUrl || null } }; };
    const live = (b.data || []).filter((x: Any) => ['pending', 'confirmed'].includes(x.status) && !isOver(x));
    const msg = live.length ? await supabase.from('booking_messages').select('booking_id').in('booking_id', live.map((x: Any) => x.id)).neq('sender_id', id).is('read_at', null) : { data: [] as Any[] };
    if (mine !== run) return;
    const times: Record<string, string[]> = {}, days: Record<string, number[]> = {}, unread: Record<string, number> = {};
    for (const s of sch.data || []) {
      if (s.is_active === false) continue;
      const h = String(s.start_time).slice(0, 5);
      const a = (times[s.tour_id] ||= []), d = (days[s.tour_id] ||= []);
      if (!a.includes(h)) a.push(h);
      if (!d.includes(s.weekday)) d.push(s.weekday);
    }
    Object.values(times).forEach((x) => x.sort());
    for (const m of msg.data || []) unread[m.booking_id] = (unread[m.booking_id] || 0) + 1;
    set({
      ready: true, none: false, failed: !!b.error && !state.ready, guide, bookings: b.error ? state.bookings : b.data, blocks: bl.data || state.blocks,
      notes: nt.error ? state.notes : Object.fromEntries((nt.data || []).map((x: Any) => [dayOf(x.starts_at), { id: x.id, text: x.notes || x.title }])),
      tours: tours.map(withEdit), times: sch.error ? state.times : times, days: sch.error ? state.days : days, unread, bell: (bell.count || 0) > 0, tips: tips.data?.map((x: Any) => ({ ...x, photo: /^http/.test(x.photo_url || '') ? x.photo_url : links.find((l: Any) => l.path === x.photo_url)?.signedUrl || null })) || state.tips,
    });
  } catch { if (mine === run) set({ ready: true, failed: !state.guide }); }
}
export const forgetGuide = () => { run++; set(EMPTY); };

export function useGuide(uid?: string): GuideState {
  useEffect(() => { if (uid && uid !== state.uid) void loadGuide(uid); }, [uid]);
  const v = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
  return uid && v.uid !== uid ? EMPTY : v;
}

/* ---------- reading ---------- */

export const active = (g: GuideState) => g.bookings.filter((b) => (b.status === 'pending' ? !lapsed(b) : b.status === 'confirmed' && !isOver(b))).sort(byStart);
export const requests = (g: GuideState) => active(g).filter((b) => b.status === 'pending' && !(b.expires_at && Date.parse(b.expires_at) < Date.now()));
export const coming = (g: GuideState) => active(g).filter((b) => b.status === 'confirmed');
export const passed = (g: GuideState) => g.bookings.filter((b) => ['confirmed', 'completed'].includes(b.status) && isOver(b)).sort(byStart).reverse();
export const recent = (g: GuideState) => { const m = tashkentToday(-30); return passed(g).filter((b) => b.date >= m); };
export const people = (b: Any) => (b.adults || b.guests || 1) + (b.children || 0);
/** What stays with the guide after the Hamroh commission. */
export const earned = (l: Any[]) => l.reduce((a, b) => { const m = bookingMoney(b); return a + m.tour - m.commission; }, 0);

/** 23 closed hours or more make a day off, as on the site. */
const covers = (b: Block, day: string) => Math.min(Date.parse(b.ends_at), Date.parse(at(plus(day, 1)))) - Math.max(Date.parse(b.starts_at), Date.parse(at(day))) >= 23 * 3600000;
export const isOff = (g: GuideState, day: string) => g.blocks.some((b) => covers(b, day));
export const bookingsOn = (g: GuideState, day: string) => g.bookings.filter((b) => b.date === day && (['confirmed', 'completed'].includes(b.status) || (b.status === 'pending' && !lapsed(b)))).sort(byStart);
export const ownOn = (g: GuideState, day: string): Own[] => g.blocks
  .filter((b) => !covers(b, day) && dayOf(b.starts_at) <= day && dayOf(new Date(Date.parse(b.ends_at) - 1).toISOString()) >= day)
  .map((b) => ({ id: b.id, date: day, time: dayOf(b.starts_at) < day ? '00:00' : tashkentTime(b.starts_at), end: dayOf(b.ends_at) > day ? '24:00' : tashkentTime(b.ends_at), name: b.reason || '' }));
/** A day tourists can choose: nothing booked and less than three hours closed between 8 and 20. */
export function isFree(g: GuideState, day: string) {
  if (isOff(g, day) || bookingsOn(g, day).length) return false;
  return ownOn(g, day).reduce((a, o) => a + Math.max(0, Math.min(minutes(o.end), 1200) - Math.max(minutes(o.time), 480)), 0) < 180;
}
export const freeDays = (g: GuideState, n = 45) => Array.from({ length: n }, (_, i) => tashkentToday(i + 1)).filter((d) => isFree(g, d));

/** Hours between a booking and the nearest other one of the same day; null without another. */
export function neighbour(g: GuideState, b: Any): { other: Any; gap: number } | null {
  if (!b.start_time) return null;
  const s = minutes(b.start_time), e = s + (b.duration_minutes || 120);
  const all = bookingsOn(g, b.date).filter((x) => x.id !== b.id && x.start_time).map((other) => { const p = minutes(other.start_time), q = p + (other.duration_minutes || 120); return { other, gap: p >= s ? p - e : s - q }; });
  return all.sort((x, y) => x.gap - y.gap)[0] || null;
}
/** An hour is needed before and after everything else that day. */
export function clashes(g: GuideState, day: string, time: string, length: number, except?: string) {
  const s = minutes(time), e = s + length;
  if (isOff(g, day)) return true;
  return bookingsOn(g, day).some((x) => x.id !== except && x.status !== 'pending' && x.start_time && s < minutes(x.start_time) + (x.duration_minutes || 120) + 60 && minutes(x.start_time) < e + 60)
    || ownOn(g, day).some((o) => s < minutes(o.end) && minutes(o.time) < e);
}

/* ---------- the server ---------- */

export async function hook(name: string, body?: Any, method = 'POST'): Promise<{ status: number; json: Any }> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`/api/public/hooks/${name}`, {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` }, ...(method === 'POST' && { body: JSON.stringify(body || {}) }),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const patch = (id: string, v: Any) => set({ bookings: state.bookings.map((b) => (b.id === id ? { ...b, ...v } : b)) });

export type Answer = 'accept' | 'decline' | 'cancel' | 'propose';
/** 'ok' or the reason: TimeTaken, PastTime, NotChanged, failed. The site tells the tourist; an old server only keeps the answer. */
export async function answer(b: Any, action: Answer, more: { reason?: string; date?: string; time?: string } = {}): Promise<string> {
  try {
    const r = await hook('guide-booking', { booking_id: b.id, action, ...more });
    const missing = r.status === 404 && r.json?.error !== 'NotFound';
    if (!missing) {
      if (r.json?.ok) { await loadGuide(); return 'ok'; }
      return r.json?.error || 'failed';
    }
  } catch { return 'failed'; }
  const end = Date.now() + 86400000;
  const v: Any = action === 'accept' ? { status: 'confirmed' }
    : action === 'decline' ? { status: 'declined', cancellation_reason: more.reason || null }
    : action === 'cancel' ? { status: 'cancelled', cancellation_reason: more.reason || null }
    : { proposed_date: more.date, proposed_time: more.time + ':00', proposed_at: new Date().toISOString(), ...(b.status === 'pending' && { expires_at: new Date(Math.min(end, startsAt(more.date!, more.time))).toISOString() }) };
  const { data, error } = await supabase.from('bookings').update(v).eq('id', b.id).eq('status', b.status).select('id');
  if (error) return /CONFLICT|overlap/i.test(error.message) ? 'TimeTaken' : 'failed';
  if (!data?.length) { loadGuide(); return 'NotChanged'; }
  patch(b.id, v);
  loadGuide();
  return 'ok';
}

/* ---------- days ---------- */

const insertBlocks = (rows: { starts_at: string; ends_at: string; reason: string | null }[]) =>
  supabase.from('guide_time_blocks').insert(rows.map((r) => ({ ...r, guide_id: state.guide.id, source: 'manual', created_by: state.uid }))).select('id,starts_at,ends_at,reason');

/** Closes free days or opens closed ones. A day inside a longer closed stretch opens alone, the rest stays closed. */
export async function setOff(list: string[], off: boolean): Promise<boolean> {
  const days = [...list].sort();
  if (off) {
    const go = days.filter((d) => !isOff(state, d) && !bookingsOn(state, d).length);
    if (!go.length) return true;
    const { data, error } = await insertBlocks(go.map((d) => ({ starts_at: at(d), ends_at: at(plus(d, 1)), reason: null })));
    if (!error) set({ blocks: [...state.blocks, ...(data as Block[])] });
    return !error;
  }
  const hit = state.blocks.filter((b) => days.some((d) => covers(b, d)));
  const keep: { starts_at: string; ends_at: string; reason: string | null }[] = [];
  for (const b of hit) {
    let s = Date.parse(b.starts_at);
    const push = (e: number) => { if (e > s) keep.push({ starts_at: new Date(s).toISOString(), ends_at: new Date(e).toISOString(), reason: b.reason }); };
    for (const d of days) if (covers(b, d)) { push(Date.parse(at(d))); s = Date.parse(at(plus(d, 1))); }
    push(Date.parse(b.ends_at));
  }
  let made: Block[] = [];
  if (keep.length) { const r = await insertBlocks(keep); if (r.error) return false; made = r.data as Block[]; }
  const { error } = await supabase.from('guide_time_blocks').delete().in('id', hit.map((b) => b.id));
  if (error) { if (made.length) await supabase.from('guide_time_blocks').delete().in('id', made.map((b) => b.id)); return false; }
  set({ blocks: [...state.blocks.filter((b) => !hit.includes(b)), ...made] });
  return true;
}
/** Closes what is left of a day with other bookings: they stay, new ones cannot come. */
export async function closeRest(day: string): Promise<boolean> {
  const books = bookingsOn(state, day);
  if (!books.length) return setOff([day], true);
  const gaps: { starts_at: string; ends_at: string; reason: null }[] = [];
  let from = Date.parse(at(day));
  const push = (to: number) => { if (to > from) gaps.push({ starts_at: new Date(from).toISOString(), ends_at: new Date(to).toISOString(), reason: null }); };
  // A request without a time may take any hour: the whole day around it is closed for the others.
  for (const b of books) if (b.start_time) { const s = Date.parse(at(day, b.start_time)); push(s); from = Math.max(from, s + (b.duration_minutes || 120) * 60000); }
  push(Date.parse(at(plus(day, 1))));
  if (!gaps.length) return true;
  const { data, error } = await insertBlocks(gaps);
  if (!error) set({ blocks: [...state.blocks, ...(data as Block[])] });
  return !error;
}
export async function addOwn(day: string, time: string, until: string, name: string): Promise<string> {
  if (minutes(until) <= minutes(time)) return 'order';
  if (clashes(state, day, time, minutes(until) - minutes(time))) return 'TimeTaken';
  const { data, error } = await insertBlocks([{ starts_at: at(day, time), ends_at: at(day, until), reason: name.trim() || null }]);
  if (error) return 'failed';
  set({ blocks: [...state.blocks, ...(data as Block[])] });
  return 'ok';
}
export async function dropOwn(id: string): Promise<boolean> {
  const { error } = await supabase.from('guide_time_blocks').delete().eq('id', id);
  if (!error) set({ blocks: state.blocks.filter((b) => b.id !== id) });
  return !error;
}
/** The note of a day, seen only by the guide. The site keeps it in the same rows. */
export async function saveNote(day: string, text: string): Promise<boolean> {
  const was = state.notes[day], x = text.trim();
  const notes = { ...state.notes };
  if (!x) {
    if (was) { const { error } = await supabase.from('calendar_events').delete().eq('id', was.id); if (error) return false; }
    delete notes[day];
  } else if (was) {
    const { error } = await supabase.from('calendar_events').update({ title: x.slice(0, 80), notes: x }).eq('id', was.id);
    if (error) return false;
    notes[day] = { id: was.id, text: x };
  } else {
    const { data, error } = await supabase.from('calendar_events')
      .insert({ guide_id: state.guide.id, type: 'personal', source: 'manual', color: 'note', title: x.slice(0, 80), notes: x, all_day: true, starts_at: at(day), ends_at: at(day, '01:00') }).select('id').single();
    if (error) return false;
    notes[day] = { id: data.id, text: x };
  }
  set({ notes });
  return true;
}

/* ---------- start times ---------- */

/** The times of a tour on its weekdays (0 = Sunday). A tour without days starts any day. */
export async function saveTimes(tourId: string, times: string[], days?: number[]): Promise<boolean> {
  const wd = days || (state.days[tourId]?.length ? state.days[tourId] : [0, 1, 2, 3, 4, 5, 6]);
  const list = [...times].sort();
  const before = { times: state.times, days: state.days };
  set({ times: { ...state.times, [tourId]: list }, days: { ...state.days, [tourId]: wd } });
  const old = await supabase.from('tour_schedules').select('tour_id,weekday,start_time,is_active').eq('tour_id', tourId);
  const del = old.error ? old : await supabase.from('tour_schedules').delete().eq('tour_id', tourId);
  if (del.error) { set(before); return false; }
  if (list.length) {
    const { error } = await supabase.from('tour_schedules').insert(wd.flatMap((weekday) => list.map((h) => ({ tour_id: tourId, weekday, start_time: h + ':00', is_active: true }))));
    if (error) { if (old.data?.length) await supabase.from('tour_schedules').insert(old.data); set(before); return false; }
  }
  if (state.guide?.buffer_minutes !== 60) supabase.from('guides').update({ buffer_minutes: 60 }).eq('id', state.guide.id).then(() => {});
  return true;
}

/* ---------- weather ---------- */

const warm: Record<string, { at: number; t: number }> = {};
/** Degrees now at the given point, or null. */
export function useWarm(lat?: number | null, lng?: number | null): number | null {
  const key = lat == null || lng == null ? '' : `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const v = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => warm[key]?.t ?? null, () => null);
  useEffect(() => {
    if (!key || (warm[key] && Date.now() - warm[key].at < 30 * 60000)) return;
    const [a, b] = key.split(',');
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${a}&longitude=${b}&current=temperature_2m`).then((r) => r.json())
      .then((j) => { const t = Number(j?.current?.temperature_2m); if (Number.isFinite(t)) { warm[key] = { at: Date.now(), t: Math.round(t) }; subs.forEach((f) => f()); } }).catch(() => {});
  }, [key]);
  return v;
}
