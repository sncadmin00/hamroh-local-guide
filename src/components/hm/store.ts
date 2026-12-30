import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { todayIso } from "./base";

export type Dates = { a: string; b: string };
/** City id to dates; a city without dates is allowed. */
export type Plan = Record<string, Partial<Dates>>;
export type TourOrder = "" | "r" | "s" | "d" | "p";
export type GuideOrder = "" | "r" | "s";
export type State = {
  ready: boolean;
  plan: Plan;
  seen: string[]; // "t:<tour id>" and "g:<guide id>", latest first
  asked: string[]; // latest searches
  cities: string[]; category: string; when: Partial<Dates>; near: boolean; all: boolean; tourOrder: TourOrder; guideOrder: GuideOrder; tab: "" | "g";
  hidden: string[]; // dismissed "guide cancelled" cards
  here: string[]; // bookings where the visitor already said "I'm here"
  sent: string[]; // requests sent from here, to congratulate once when the guide confirms
};

const EMPTY: State = { ready: false, plan: {}, seen: [], asked: [], cities: [], category: "", when: {}, near: false, all: false, tourOrder: "", guideOrder: "", tab: "", hidden: [], here: [], sent: [] };
const KEPT = ["plan", "seen", "asked", "hidden", "here", "sent"] as const;
const key = (k: string) => `hamroh:hm:${k}`;

let state = EMPTY;
let user: string | null = null;
const subs = new Set<() => void>();

export const get = () => state;
export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const k of KEPT) if (k in patch) try { localStorage.setItem(key(k), JSON.stringify(state[k])); } catch { /* private mode: kept until the tab closes */ }
  subs.forEach((f) => f());
}
/** Past days are dropped, so an old trip never filters today's tours. */
const tidy = (p: unknown): Plan => {
  const out: Plan = {}, now = todayIso();
  if (p && typeof p === "object") for (const [id, z] of Object.entries(p as Plan)) {
    if (!z?.a || !z.b) out[id] = {};
    else if (z.b >= now) out[id] = { a: z.a, b: z.b };
  }
  return out;
};
const same = (a: Plan, b: Plan) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

export async function savePlan(plan: Plan) {
  set({ plan, all: false, cities: state.cities.filter((c) => c in plan) });
  if (user) await supabase.from("trip_plans").upsert({ user_id: user, cities: plan as never }, { onConflict: "user_id" });
}

async function pull(id: string | null) {
  user = id;
  if (!id) return;
  const { data, error } = await supabase.from("trip_plans").select("cities").eq("user_id", id).maybeSingle();
  if (error || user !== id) return;
  // The account wins over the device; a plan made before signing in moves to the account.
  if (data) { const plan = tidy(data.cities); if (!same(plan, state.plan)) set({ plan }); }
  else if (Object.keys(state.plan).length) await savePlan(state.plan);
}

let started = false;
/** Reads what the device remembers. Runs after the first paint, so server and browser render the same page. */
export function start() {
  if (started) return;
  started = true;
  const kept: Partial<State> = {};
  for (const k of KEPT) try { const v = JSON.parse(localStorage.getItem(key(k)) ?? "null"); if (v) (kept as Record<string, unknown>)[k] = k === "plan" ? tidy(v) : v; } catch { /* unreadable: start clean */ }
  state = { ...state, ...kept, ready: true };
  subs.forEach((f) => f());
  void supabase.auth.getSession().then(({ data }) => pull(data.session?.user.id ?? null));
  supabase.auth.onAuthStateChange((event, session) => {
    const id = session?.user.id ?? null;
    if (event === "SIGNED_OUT") { user = null; set({ plan: {}, hidden: [], here: [], sent: [] }); }
    else if (id && id !== user) setTimeout(() => void pull(id), 0); // awaiting Supabase inside this callback deadlocks auth
  });
}

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useStore = () => useSyncExternalStore(subscribe, get, () => EMPTY);
export const sawIt = (id: string) => set({ seen: [id, ...state.seen.filter((x) => x !== id)].slice(0, 12) });
export const askedFor = (q: string) => { const s = q.trim(); if (s.length > 1) set({ asked: [s, ...state.asked.filter((x) => x !== s)].slice(0, 4) }); };
