import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Lang } from "@/lib/i18n";
import type { Guide } from "@/data/guides";
import { useCities, useGuides, useTours, computeBasePriceClient, pickTourHighlights, pickTourIncluded, pickTourShortDescription, pickTourTitle, readTourPricingClient, type CityRow, type TourRow } from "@/lib/content-queries";
import { useFeeRate } from "@/hooks/useFeeRate";
import { languagePct, travellerPrice } from "@/lib/price";
import { plain } from "@/components/home/shared";
import { addDays, cap, cityName, first, SITE_LANGUAGE, todayIso, word } from "./base";
import { say, usePlaces, type PlaceItem } from "./guidebook";
import type { GuideOrder, Plan, TourOrder } from "./store";

type Free = { times: string[]; days: Record<string, string[]> };
export type Tour = {
  id: string; slug: string; name: string; hook: string; cover: string | null;
  cityId: string; citySlug: string; city: string; hours: number; cats: { slug: string; name: string }[];
  guide: { id: string; slug: string; name: string; photo: string | null; rating: number; reviews: number; verified: boolean };
  points: string[]; included: string[]; most: number | null;
  langs: string[]; rating: number; reviews: number;
  bookings: number | null; advance: number; publishedAt: string | null;
  /** Start times and free days; `null` when the guide keeps no schedule for this tour. */
  free: Free | null;
  /** One price for the whole tour, or the lowest price it can have. The service fee is inside. */
  price: { from: number; fixed: boolean }; sizes: number[];
  rate: number; row: TourRow;
};
export type GuideItem = {
  id: string; slug: string; name: string; full: string; photo: string | null; cityId: string; citySlug: string; city: string;
  langs: string[]; rating: number; reviews: number; done: number; verified: boolean; tours: Tour[]; row: Guide;
};

/** Guides type lists by hand: "- local food" becomes "Local food". */
const tidy = (s: string) => cap(plain(s).replace(/^[-–—•*\s]+/, "").trim());
const best = (row: TourRow, n: number) => {
  const p = readTourPricingClient(row);
  const prices = p.available_modes.map((m) => computeBasePriceClient(p, m, n)).filter((x): x is number => x != null);
  return prices.length ? Math.min(...prices) : null;
};
const guests = (row: TourRow) => {
  const max = readTourPricingClient(row).max_guests ?? 50;
  return Array.from({ length: Math.min(50, max) }, (_, i) => i + 1).filter((n) => best(row, n) != null);
};
export const tourLangs = (row: TourRow) => (row.languages.length ? row.languages : row.guides?.languages ?? []);
export const defaultLang = (row: TourRow, lang: Lang) => { const ls = tourLangs(row); return [SITE_LANGUAGE[lang], row.base_language ?? ""].find((l) => ls.includes(l)) ?? ls[0] ?? ""; };
/** What the traveller pays for the cheapest option that fits the group, everything included. */
export const priceFor = (t: Tour, n: number, language: string) => {
  const p = best(t.row, n);
  return p == null ? null : travellerPrice(p, languagePct(t.row, language), t.rate).total;
};

type Stat = { tour_id: string; bookings: number | null; advance_bookings: number; published_at: string | null };
const DAYS = 90;

export function makeTour(row: TourRow, lang: Lang, rate: number, stat?: Stat, free?: Free | null): Tour {
  const sizes = guests(row);
  const modes = readTourPricingClient(row).available_modes;
  return {
    id: row.id, slug: row.slug, name: pickTourTitle(row, lang), hook: pickTourShortDescription(row, lang), cover: row.cover_url,
    cityId: row.city_id, citySlug: row.cities?.slug ?? "", city: cityName(row.cities?.slug, row.cities?.name ?? "", lang), hours: Number(row.duration_hours) || 0,
    cats: (row.tour_categories ?? []).flatMap((c) => (c.categories ? [{ slug: c.categories.slug, name: c.categories.name }] : [])),
    guide: { id: row.guides?.id ?? row.guide_id, slug: row.guides?.slug ?? "", name: first(row.guides?.name ?? ""), photo: row.guides?.photo_url ?? null, rating: Number(row.guides?.rating) || 0, reviews: Number(row.guides?.reviews) || 0, verified: !!row.guides?.verified },
    points: pickTourHighlights(row, lang).map(tidy).filter(Boolean).slice(0, 4), included: [...pickTourIncluded(row, lang).map(tidy), ...(row.transport_included ? [word(lang, "transport")] : [])].filter(Boolean),
    most: readTourPricingClient(row).max_guests ?? null,
    langs: tourLangs(row), rating: Number(row.rating) || 0, reviews: Number(row.reviews_count) || 0,
    bookings: stat?.bookings ?? null, advance: stat?.advance_bookings ?? 0, publishedAt: stat?.published_at ?? null, free: free ?? null,
    price: { from: travellerPrice(Number(row.price_from) || (sizes.length ? best(row, sizes[0]!)! : 0), 0, rate).total, fixed: modes.length === 1 && modes[0] === "fixed" && !Object.values(row.language_multipliers ?? {}).some(Number) }, sizes, rate, row,
  };
}

export function useCatalog(lang: Lang) {
  const cities = useCities(), tours = useTours(), guides = useGuides(), fee = useFeeRate(), spots = usePlaces();
  const stats = useQuery({
    queryKey: ["tour-stats"], staleTime: 5 * 60_000,
    queryFn: async () => { const { data, error } = await supabase.rpc("tour_stats"); if (error) throw error; return (data ?? []) as Stat[]; },
  });
  const from = todayIso();
  const free = useQuery({
    queryKey: ["tours-free", from], staleTime: 60_000,
    queryFn: async () => {
      const r = await fetch(`/api/public/tours/availability?from=${from}&to=${addDays(from, DAYS)}`);
      if (!r.ok) throw new Error(`availability ${r.status}`);
      return (await r.json()) as Record<string, Free>;
    },
  });
  const built = useMemo(() => {
    const rate = fee.data;
    const stat = new Map((stats.data ?? []).map((s) => [s.tour_id, s]));
    const list = rate == null ? [] : (tours.data ?? []).map((r) => makeTour(r, lang, rate, stat.get(r.id), free.data?.[r.id]));
    const by = new Map<string, Tour[]>();
    for (const t of list) by.set(t.guide.id, [...(by.get(t.guide.id) ?? []), t]);
    const place = new Map((cities.data ?? []).map((c) => [c.id, c]));
    const people = (guides.data ?? []).map((g): GuideItem => {
      const c = place.get(g.cityId);
      return {
        id: g.dbId, slug: g.id, name: first(g.name), full: g.name, photo: g.photo || null, cityId: g.cityId, citySlug: c?.slug ?? "", city: cityName(c?.slug, c?.name ?? "", lang),
        langs: g.languages, rating: g.rating, reviews: g.reviews, done: g.completedToursCount, verified: g.verified, tours: by.get(g.dbId) ?? [], row: g,
      };
    });
    const places = (spots.data ?? []).map((p): PlaceItem => { const c = p.city_id ? place.get(p.city_id) : undefined; return { ...p, label: say(p.name_i18n, lang) || p.name, city: cityName(c?.slug, c?.name ?? "", lang), citySlug: c?.slug ?? "" }; });
    return { tours: list, guides: people, places };
  }, [spots.data, tours.data, guides.data, stats.data, free.data, cities.data, fee.data, lang]);
  // The first failure is shown at once: the repeats that follow take half a minute, and the page fills by itself when one gets through.
  const failed = [tours, fee, guides].some((q) => q.isError || (q.isLoading && q.failureCount > 0));
  return {
    ...built, cities: cities.data ?? ([] as CityRow[]),
    placesLoading: spots.isLoading || cities.isLoading,
    loading: !failed && (tours.isLoading || guides.isLoading || cities.isLoading || fee.isLoading), failed,
    freeKnown: free.isSuccess || free.isError, retry: () => { void tours.refetch(); void fee.refetch(); void guides.refetch(); void cities.refetch(); },
  };
}
export type Catalog = ReturnType<typeof useCatalog>;

/* ---------- choosing ---------- */
/** Free days of the tour from a to b. A tour without a schedule can be asked for on any day. */
export function freeDays(t: Tour, a: string, b: string): string[] {
  if (t.free) return Object.keys(t.free.days).filter((d) => d >= a && d <= b && t.free!.days[d]!.length).sort();
  const out: string[] = [];
  for (let d = a < todayIso() ? todayIso() : a; d <= b && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
}
/** No dates for the city means any day suits. `null` when the city is not in the trip at all. */
export const tripDays = (t: Tour, plan: Plan): string[] | null => {
  const z = plan[t.cityId];
  return !z ? null : z.a && z.b ? freeDays(t, z.a, z.b) : [];
};
export const inTrip = (t: Tour, plan: Plan) => { const z = plan[t.cityId]; return !!z && (!z.a || !z.b || freeDays(t, z.a, z.b).length > 0); };
/** The trip narrows the lists only when one of its cities has tours. */
export const tripHasTours = (tours: Tour[], plan: Plan) => tours.some((t) => t.cityId in plan);
export const nearestDay = (t: Tour) => { if (!t.free) return null; const d = Object.keys(t.free.days).filter((x) => t.free!.days[x]!.length).sort()[0]; return d ? { day: d, time: t.free.days[d]![0]! } : null; };

/** A single 5.0 must not beat a 4.9 with a hundred reviews. */
const weight = (rating: number, n: number) => (n < 5 ? 0 : (rating * n + 46) / (n + 10));
const mix = <T,>(strong: T[], fresh: T[]) => {
  const out: T[] = [];
  while (strong.length || fresh.length) { out.push(...strong.splice(0, 2)); if (fresh.length) out.push(fresh.shift()!); }
  return out;
};
export function orderTours(list: Tour[], o: TourOrder): Tour[] {
  if (o === "p") return [...list].sort((a, b) => (a.price.from || Infinity) - (b.price.from || Infinity));
  if (o === "s") return [...list].sort((a, b) => (b.bookings ?? 0) - (a.bookings ?? 0));
  if (o === "d") { const k = (t: Tour) => { const n = nearestDay(t); return n ? n.day + n.time : "9"; }; return [...list].sort((a, b) => k(a).localeCompare(k(b))); }
  const strong = [...list].sort((a, b) => weight(b.rating, b.reviews) - weight(a.rating, a.reviews));
  return o === "r" ? strong : mix(strong.filter((t) => t.reviews >= 5), list.filter((t) => t.reviews < 5));
}
/** Weekdays, Monday first, on which the tour has free days ahead. `null` when the guide keeps no schedule. */
export const weekOf = (t: Tour): boolean[] | null => {
  if (!t.free) return null;
  const days = Object.keys(t.free.days).filter((d) => t.free!.days[d]!.length);
  return days.length ? Array.from({ length: 7 }, (_, i) => days.some((d) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7 === i)) : null;
};
/** The same city first, then the same category. */
export const similarTours = (t: Tour, all: Tour[]) => {
  const near = (x: Tour) => (x.cityId === t.cityId ? 2 : 0) + (x.cats.some((c) => t.cats.some((k) => k.slug === c.slug)) ? 1 : 0);
  return all.filter((x) => x.id !== t.id && near(x)).sort((a, b) => near(b) - near(a)).slice(0, 6);
};
export function orderGuides(list: GuideItem[], o: GuideOrder): GuideItem[] {
  if (o === "s") return [...list].sort((a, b) => b.done - a.done);
  const strong = [...list].sort((a, b) => weight(b.rating, b.reviews) - weight(a.rating, a.reviews));
  if (o === "r") return strong;
  // One guide from each city in turn, so the first screen is not a single city.
  const by = new Map<string, GuideItem[]>();
  for (const g of mix(strong.filter((g) => g.reviews >= 5), list.filter((g) => g.reviews < 5))) by.set(g.cityId, [...(by.get(g.cityId) ?? []), g]);
  const rows = [...by.values()], out: GuideItem[] = [];
  while (rows.some((r) => r.length)) for (const r of rows) if (r.length) out.push(r.shift()!);
  return out;
}

export type Filter = { cities: string[]; category: string; day: string; /** Last day of a range; empty for one day. */ to: string; lang: string; price: string; length: string };
export const NO_FILTER: Filter = { cities: [], category: "", day: "", to: "", lang: "", price: "", length: "" };
const priceBand = (n: number) => (n <= 400_000 ? "a" : n < 600_000 ? "b" : "c");
const lengthBand = (h: number) => (h <= 3 ? "a" : h <= 6 ? "b" : "c");
export const matches = (t: Tour, f: Filter) =>
  (!f.cities.length || f.cities.includes(t.cityId)) && (!f.category || t.cats.some((c) => c.slug === f.category)) && (!f.lang || t.langs.includes(f.lang))
  && (!f.price || (t.price.from > 0 && priceBand(t.price.from) === f.price)) && (!f.length || (t.hours > 0 && lengthBand(t.hours) === f.length))
  && (!f.day || freeDays(t, f.day, f.to || f.day).length > 0);
/** A guide fits when they, or one of their tours, fit. */
export const guideMatches = (g: GuideItem, f: Filter) =>
  (!f.cities.length || f.cities.includes(g.cityId) || g.tours.some((t) => f.cities.includes(t.cityId))) && (!f.lang || g.langs.includes(f.lang))
  && ((!f.day && !f.category) || g.tours.some((t) => matches(t, { ...NO_FILTER, category: f.category, day: f.day, to: f.to })));
