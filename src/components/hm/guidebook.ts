import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Lang } from "@/lib/i18n";
import { uzText } from "@/lib/uz-letters";

/** The guidebook: everything comes from the database, and an empty table hides its block. */
export type Words = Partial<Record<Lang, string>> | null;
export type Block = { title: Words; text: Words; photo?: string | null; photo_pos?: string | null };
export type BookCity = { slug: string; city_id: string | null; name: Words; lat: number; lng: number; photo: string | null; photo_pos: string | null; days: Words; how_to_get: Words; credit: Words; blocks: Block[] | null };
export type Leg = { from_slug: string; to_slug: string; km: number; car_min: number; train_min: number | null; flight_min: number | null };
export type Fact = { key: string; big: Words; caption: Words; text: Words; source_name: Words; source_url: string | null; col: number };
export type Story = { slug: string; title: Words; text: Words; photo: string | null; photo_pos: string | null; credit: Words; tour_ids: string[] | null };
export type Question = { key: string; title: Words; city_slugs: string[] | null; story_slugs: string[] | null; tour_ids: string[] | null; blocks: Block[] | null };
export type Place = {
  id: string; slug: string; city_id: string | null; name: string; name_i18n: Words; title_i18n: Words; text_i18n: Words; short_description: string | null; body_md: string | null; tip: Words; credit: Words;
  photo_url: string | null; photo_pos: string | null; lat: number | null; lng: number | null; address: string | null;
  /** Minutes of the day in Tashkent. Without hours the place is never offered next to a tour. */
  opens_at: number | null; closes_at: number | null; opens_at_sunset: boolean; closes_at_sunset: boolean; closed_weekdays: number[] | null;
};
export type Article = { slug: string; title: string; title_i18n: Words; cover_url: string | null };

export const say = (v: Words | string | undefined, lang: Lang) => (!v ? "" : typeof v === "string" ? v : lang === "uz" && v.uz ? uzText(v.uz, [v.en]) : v[lang] || v.ru || v.en || v.uz || "");

async function rows<T>(table: string, order: string, columns = "*"): Promise<T[]> {
  const { data, error } = await supabase.from(table as never).select(columns).order(order);
  if (error) throw new Error(error.message);
  return data as T[];
}

export function useGuidebook(enabled = true) {
  return useQuery({
    queryKey: ["guidebook"], staleTime: 10 * 60_000, enabled,
    queryFn: async () => {
      const [cities, legs, facts, questions, stories] = await Promise.all([
        rows<BookCity>("guide_cities", "sort_order"), rows<Leg>("guide_city_routes", "from_slug"), rows<Fact>("guide_facts", "sort_order"), rows<Question>("guide_questions", "sort_order"), rows<Story>("guide_stories", "sort_order"),
      ]);
      return { cities, legs, facts: facts.sort((a, b) => a.col - b.col), questions, stories };
    },
  });
}
export type Guidebook = NonNullable<ReturnType<typeof useGuidebook>["data"]>;
/** The key of a city in the trip: a city without tours is known only to the guidebook, by its slug. */
export const tripKey = (c: BookCity) => c.city_id ?? c.slug;
/** A place with its words in the visitor's language. */
export type PlaceItem = Place & { label: string; city: string; citySlug: string };
export const usePlaces = () => useQuery({
  queryKey: ["places"], staleTime: 10 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("places").select("*").eq("published", true).order("sort_order");
    if (error) throw new Error(error.message);
    return data as unknown as Place[];
  },
});
export const useArticles = () => useQuery({
  queryKey: ["article-list"], staleTime: 10 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("articles").select("slug, title, title_i18n, cover_url").eq("published", true).order("sort_order");
    if (error) throw new Error(error.message);
    return data as Article[];
  },
});

export type ArticleText = Article & { body_md: string; body_i18n: Words; published_at: string | null };
export const useArticle = (slug: string) => useQuery({
  queryKey: ["article", slug], staleTime: 10 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("articles").select("slug, title, title_i18n, cover_url, body_md, body_i18n, published_at").eq("slug", slug).eq("published", true).maybeSingle();
    if (error) throw new Error(error.message);
    return data as ArticleText | null;
  },
});

/** "I've been here": the visitor's own list. */
export function useVisits(user: string | null | undefined) {
  const client = useQueryClient();
  const key = ["place-visits", user ?? ""];
  const table = () => supabase.from("place_visits" as never);
  const { data } = useQuery({
    queryKey: key, enabled: !!user, staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await table().select("place_id").eq("user_id", user!);
      if (error) throw new Error(error.message);
      return (data as { place_id: string }[]).map((x) => x.place_id);
    },
  });
  const toggle = async (place: string, on: boolean) => {
    const { error } = on ? await table().upsert({ user_id: user, place_id: place } as never, { ignoreDuplicates: true }) : await table().delete().eq("user_id", user!).eq("place_id", place);
    if (error) throw new Error(error.message);
    client.setQueryData<string[]>(key, (old) => [...(old ?? []).filter((x) => x !== place), ...(on ? [place] : [])]);
  };
  return { ready: !user || !!data, visited: useCallback((place: string) => !!data?.includes(place), [data]), toggle };
}

const WAITING = "hamroh:hm:been";
/** Remembers for an hour which place a guest marked, until they log in. */
export const keepVisit = (place: string) => { try { localStorage.setItem(WAITING, JSON.stringify([place, Date.now()])); } catch { /* private mode: press again after logging in */ } };
export function takeVisit(place: string): boolean {
  try {
    const [id, at] = JSON.parse(localStorage.getItem(WAITING) ?? "[]") as [string?, number?];
    if (id) localStorage.removeItem(WAITING);
    return id === place && Date.now() - at! < 3600_000;
  } catch { return false; }
}

/* ---------- the way between cities ---------- */
export type Way = { a: string; b: string; min: number; km: number; how: ("rail" | "car")[]; via: string[]; flight: number | null };

/** The quickest way, straight or through other cities. A change counts as 20 minutes when choosing; the shown time is without it. */
export function way(legs: Leg[], a: string, b: string): Way | null {
  const near = (k: string) => legs.filter((l) => l.from_slug === k || l.to_slug === k);
  const best: Record<string, { cost: number; min: number; km: number; steps: [string, "rail" | "car"][] }> = { [a]: { cost: 0, min: 0, km: 0, steps: [] } };
  const done = new Set<string>();
  for (;;) {
    const k = Object.keys(best).filter((x) => !done.has(x)).sort((x, y) => best[x]!.cost - best[y]!.cost)[0];
    if (!k || k === b) break;
    done.add(k);
    const here = best[k]!;
    for (const l of near(k)) {
      const n = l.from_slug === k ? l.to_slug : l.from_slug, rail = l.train_min != null && l.train_min <= l.car_min, m = rail ? l.train_min! : l.car_min;
      const cost = here.cost + m + (k === a ? 0 : 20);
      if (!best[n] || cost < best[n].cost) best[n] = { cost, min: here.min + m, km: here.km + l.km, steps: [...here.steps, [n, rail ? "rail" : "car"]] };
    }
  }
  const r = best[b];
  if (!r) return null;
  const kinds = r.steps.map((x) => x[1]);
  return { a, b, min: r.min, km: r.km, how: (["rail", "car"] as const).filter((x) => kinds.includes(x)), via: r.steps.slice(0, -1).map((x) => x[0]), flight: near(a).find((l) => l.from_slug === b || l.to_slug === b)?.flight_min ?? null };
}

/* ---------- places next to a tour ---------- */
/** Sunset in minutes of the day, Tashkent time (UTC+5). */
export function sunset(iso: string, lat: number, lng: number) {
  const r = Math.PI / 180, n = (Date.parse(`${iso}T12:00:00Z`) - Date.UTC(Number(iso.slice(0, 4)), 0, 0)) / 86400000, g = (2 * Math.PI * (n - 1)) / 365;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(dec)) - Math.tan(lat * r) * Math.tan(dec)) / r;
  return Math.round(720 - 4 * lng - eq + 4 * ha + 300);
}
export const distance = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export type Near<P> = { place: P; km: number; after: boolean };
/** Places 200 m to 3 km from the meeting point that are open within 2.5 hours after the tour, or an hour before it. */
export function nearTour<P extends Place>(places: P[], at: { lat: number | null; lng: number | null }, day?: string | null, time?: string | null, minutes?: number | null): Near<P>[] {
  if (at.lat == null || at.lng == null || !day || !time || !minutes) return [];
  const from = { lat: Number(at.lat), lng: Number(at.lng) }, [h, m] = time.split(":").map(Number);
  const start = h! * 60 + m!, end = start + minutes, weekday = new Date(`${day}T12:00:00Z`).getUTCDay(), dark = sunset(day, from.lat, from.lng);
  const out: Near<P>[] = [];
  for (const p of places) {
    const opens = p.opens_at_sunset ? dark : p.opens_at, closes = p.closes_at_sunset ? dark : p.closes_at;
    if (opens == null || closes == null || p.lat == null || p.lng == null || p.closed_weekdays?.includes(weekday)) continue;
    const km = distance(from, { lat: Number(p.lat), lng: Number(p.lng) });
    if (!(km > 0.2 && km < 3)) continue;
    const go = Math.max(opens, end);
    if (go - end <= 150 && go <= closes - 30) out.push({ place: p, km, after: true });
    else if (opens <= start - 60 && closes >= start - 60) out.push({ place: p, km, after: false });
  }
  return out.sort((x, y) => x.km - y.km).slice(0, 3);
}
