import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Known } from "@/lib/own-links";
import { newLetters } from "@/lib/uz-letters";

/** A city in all the languages we know it in, so «Самарканд» is not taken for an invention when the form sent «Samarkand». */
export async function cityNames(city: string): Promise<string[]> {
  if (!city) return [];
  const [{ data: rows }, { data: book }] = await Promise.all([
    supabaseAdmin.from("cities").select("id, name"),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabaseAdmin as any).from("guide_cities").select("city_id, name"),
  ]);
  const same = (v: unknown) => String(v).trim().toLowerCase() === city.trim().toLowerCase();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const all = (rows ?? []).map((r) => [r.name, ...((book ?? []) as any[]).filter((c) => c.city_id === r.id).flatMap((c) => Object.values(c.name ?? {}) as string[])]);
  return all.find((names) => names.some(same)) ?? [];
}

/** Turns a city's name from our table into the reader's language, by the guidebook. A city it does not know stays as it is. */
export async function cityIn(lang: "en" | "ru" | "uz"): Promise<(name: string) => string> {
  const [{ data: rows }, { data: book }] = await Promise.all([
    supabaseAdmin.from("cities").select("id, name"),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabaseAdmin as any).from("guide_cities").select("city_id, name"),
  ]);
  const byId = new Map(((book ?? []) as Array<{ city_id: string | null; name: Record<string, string> | null }>).map((c) => [c.city_id, c.name?.[lang]]));
  const names = new Map((rows ?? []).map((r) => [r.name, byId.get(r.id) || r.name]));
  return (name) => names.get(name) ?? name;
}

/** Uzbek answers mix «Toshkent» and «Toşkent»: everything gets the new letters, except names people see in another spelling on the cards. */
export async function citySpelling(lang: "en" | "ru" | "uz", k: Known): Promise<(text: string) => string> {
  if (lang !== "uz") return (text) => text;
  const keep = [...k.guides.flatMap((g) => g.names), ...k.tours.map((t) => t.name)].filter((n) => newLetters(n) !== n).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const names = keep.length ? new RegExp(`(${keep.join("|")})`) : null;
  return (text) => (names ? text.split(names).map((p, i) => (i % 2 ? p : newLetters(p))).join("") : newLetters(text));
}
