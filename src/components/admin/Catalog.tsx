import { useMemo, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, type Lang } from "@/lib/i18n";
import { sum } from "@/lib/money";
import type { L } from "@/components/home/shared";
import { categoryName, cityName, Icon, languageName } from "@/components/hm/base";
import { approveCitySuggestion, listCitySuggestions, rejectCitySuggestion } from "@/lib/admin-cities.functions";
import { inviteGuideToPortal } from "@/lib/admin-portal.functions";
import { reindexArticle } from "@/lib/articles-rag.functions";
import { translateTourContent } from "@/lib/translate-tour.functions";
import { A, count, Empty, errorText, say, useReload, useRun } from "./admin-parts";
import { D, Drawer, slugOf, text, type Field, type Rec, type Words } from "./Drawer";
import { TourWhere } from "./TourWhere";
import { useBookingRows, useCatalog, useCategoryRows, useCityRows, type City } from "./admin-data";

/* Guides, tours, cities, places and the small lists: one list and one editor for all of them. */

export const CATALOG = ["guides", "tours", "cities", "places", "categories", "languages", "spotlights", "articles", "social", "emergency"] as const;
export type CatalogKey = (typeof CATALOG)[number];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the table name comes from the section, the generated types need a literal
const db = (table: string) => (supabase as any).from(table);
const ok = async (q: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await q; if (error) throw new Error(error.message); };

/** How a field is kept in the table: in one column, in title_ru/_en/_uz, in a jsonb of three languages, or as links to another table. */
type Col = Field & { store?: "suffix" | "json"; base?: string; nil?: boolean; link?: { table: string; own: string; other: string } };
type Section = {
  table: string; rows: Rec[]; one: L; fresh?: L; folder?: string;
  name: (r: Rec) => string; sub?: (r: Rec) => string; note?: (r: Rec) => string; img?: (r: Rec) => string | null | undefined; face?: boolean;
  cityOf?: (r: Rec) => string | null; order?: boolean; shown?: string; hidden?: L; photo?: string; needPhoto?: boolean; maybe?: boolean;
  fields: Col[]; extra?: (d: Rec, set: (p: Rec) => void, r: Rec | null) => ReactNode;
  read?: (r: Rec | null) => Rec; write?: (d: Rec, r: Rec | null) => Rec; after?: (id: string, d: Rec) => Promise<void>; held?: (r: Rec) => string;
};

const T = {
  search: { ru: "Поиск", uz: "Qidiruv", en: "Search" }, all: { ru: "Все", uz: "Hammasi", en: "All" }, none: { ru: "Ничего не нашли", uz: "Heç narsa topilmadi", en: "Nothing found" }, empty: { ru: "Пока пусто", uz: "Hozirça böş", en: "Nothing here yet" },
  offered: { ru: "Предложили гиды", uz: "Gidlar taklif qildi", en: "Suggested by guides" }, site: { ru: "На сайте", uz: "Saytda", en: "On the site" }, add: { ru: "Добавить", uz: "Qöşiş", en: "Add" }, refuse: { ru: "Отказать", uz: "Rad etiş", en: "Decline" },
  refused: { ru: "Отказано", uz: "Rad etildi", en: "Declined" }, added: { ru: "Добавлено", uz: "Qöşildi", en: "Added" }, draft: { ru: "Черновик создан, добавьте фото", uz: "Qoralama yaratildi, surat qöşing", en: "Draft created, add a photo" },
  asked: { ru: "Есть в анкетах", uz: "Anketalarda bor", en: "In applications" }, invite: { ru: "Пригласить гида", uz: "Gidni taklif qiliş", en: "Invite a guide" }, access: { ru: "Почта для входа в кабинет", uz: "Kabinetga kiriş uçun poçta", en: "E-mail for the guide account" }, give: { ru: "Дать доступ", uz: "Ruxsat beriş", en: "Give access" },
  sent: { ru: "Доступ открыт", uz: "Ruxsat berildi", en: "Access given" }, translate: { ru: "Перевести на другие языки", uz: "Boşqa tillarga tarjima qiliş", en: "Translate into the other languages" },
  busy: { ru: "удалить нельзя", uz: "öçirib bölmaydi", en: "cannot be deleted" }, country: { ru: "Вся страна", uz: "Butun mamlakat", en: "Whole country" }, hid: { ru: "Скрыто", uz: "Yaşirin", en: "Hidden" },
} satisfies Record<string, L>;
const l = (ru: string, uz: string, en: string): L => ({ ru, uz, en });
const NAME = l("Название", "Nomi", "Name"), TEXT = l("Текст", "Matn", "Text"), CITY_ = l("Город", "Şahar", "City"), GUIDE = l("Гид", "Gid", "Guide"), CITIES = l("Города", "Şaharlar", "Cities"), LANGS = l("Языки", "Tillar", "Languages");
const tours = (n: number, lang: Lang) => count(n, lang, ["тур", "тура", "туров"], "tur", ["tour", "tours"]), guidesN = (n: number, lang: Lang) => count(n, lang, ["гид", "гида", "гидов"], "gid", ["guide", "guides"]);
const LANGUAGES: Lang[] = ["ru", "en", "uz"];
const trimmed = (w: Words) => Object.fromEntries(LANGUAGES.map((k) => [k, (w[k] ?? "").trim()]).filter(([, v]) => v)) as Words;

/** Days and times of a tour as the form keeps them: every day has every time. */
const whenOf = (r: Rec | null): Rec => {
  const on = ((r?.tour_schedules ?? []) as Rec[]).filter((x) => x.is_active !== false);
  return { days: [...new Set(on.map((x) => x.weekday as number))].sort(), times: [...new Set(on.map((x) => String(x.start_time).slice(0, 5)))].sort(), pin: r?.meeting_lat != null && r.meeting_lng != null ? { lat: Number(r.meeting_lat), lng: Number(r.meeting_lng) } : null };
};
const sameWhen = (d: Rec, r: Rec | null) => { const w = whenOf(r); return String(w.days) === String(d.days) && String(w.times) === String(d.times); };
const tourWhen = (d: Rec, r: Rec | null, need: string): Rec => {
  if (!sameWhen(d, r) && (!d.days.length || !d.times.length)) throw new Error(need);
  return { meeting_lat: d.pin?.lat ?? null, meeting_lng: d.pin?.lng ?? null };
};
const centerOf = (x?: Rec) => ({ lat: Number(x?.lat ?? 41.3111), lng: Number(x?.lng ?? 69.2797) });

function readRow(s: Section, r: Rec | null): Rec {
  const d: Rec = { on: !s.shown || !r ? true : !!r[s.shown], photo: (s.photo && r?.[s.photo]) || null };
  for (const f of s.fields) {
    const lines = f.type === "lines", flat = (v: unknown) => (lines ? ((v as string[]) ?? []).join("\n") : (v as string) ?? "");
    if (f.link) d[f.k] = r?.[f.k] ?? [];
    else if (f.tr) {
      const w: Words = f.store === "json" ? { ...(r?.[f.k] ?? {}) } : Object.fromEntries(LANGUAGES.map((k) => [k, flat(r?.[`${f.k}_${k}`])]));
      if (r && !LANGUAGES.some((k) => w[k])) w.ru = flat(r[f.base ?? f.k]);
      d[f.k] = w;
    } else if (f.type === "date") d[f.k] = r?.[f.k] ? new Date(Date.parse(String(r[f.k])) + 5 * 3600000).toISOString().slice(0, 10) : "";
    else d[f.k] = r ? (f.type === "num" && r[f.k] != null ? String(r[f.k]) : lines ? flat(r[f.k]) : r[f.k] ?? (f.type === "many" ? [] : f.type === "per" ? {} : null)) : f.type === "many" ? [] : f.type === "per" ? {} : null;
  }
  return { ...d, ...s.read?.(r) };
}
function writeRow(s: Section, d: Rec, r: Rec | null): Rec {
  const out: Rec = {};
  const cut = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
  for (const f of s.fields) {
    if (f.link) continue;
    if (f.tr) {
      const w = trimmed(d[f.k] ?? {}), main = w.ru || w.en || w.uz || "";
      if (f.store === "json") { out[f.k] = Object.keys(w).length ? w : null; if (f.base) out[f.base] = main; }
      else {
        for (const k of LANGUAGES) out[`${f.k}_${k}`] = f.type === "lines" ? cut(w[k] ?? "") : w[k] || (f.nil ? null : "");
        out[f.k] = f.type === "lines" ? cut(main) : main || (f.nil ? null : "");
      }
    } else if (f.type === "lines") out[f.k] = cut(d[f.k] ?? "");
    else if (f.type === "num") { if (d[f.k] != null || f.nil) out[f.k] = d[f.k]; }
    else if (f.type === "date") out[f.k] = d[f.k] ? `${d[f.k]}T23:59:59+05:00` : null; // through the end of that day in Tashkent
    else if (f.type === "one" || f.type === "time") out[f.k] = d[f.k] || (d[f.k] === 0 ? 0 : null);
    else if (typeof d[f.k] === "string" || d[f.k] == null) out[f.k] = String(d[f.k] ?? "").trim() || (f.nil ? null : "");
    else out[f.k] = d[f.k];
  }
  if (s.shown) out[s.shown] = d.on;
  if (s.photo) out[s.photo] = d.photo;
  return { ...out, ...s.write?.(d, r) };
}

/** Puts a row at its place and renumbers only the rows that moved. */
export async function reorder(table: string, rows: Rec[], id: string, at: number, key = "id") {
  const ids = rows.map((r) => r[key] as string).filter((x) => x !== id);
  ids.splice(at, 0, id);
  await Promise.all(ids.map((x, i) => (rows.find((r) => r[key] === x)?.sort_order === i ? null : ok(db(table).update({ sort_order: i } as never).eq(key, x)))));
}

function useSections(on: boolean, open: string | null) {
  const { lang } = useI18n();
  const catalog = useCatalog(on), cities = useCityRows(on), categories = useCategoryRows(on), bookings = useBookingRows(on);
  const translate = useServerFn(translateTourContent);
  const c = catalog.data, one = c?.tours.find((t) => t.id === open) as Rec | undefined;
  // A tour with one price is edited here. Prices by group or per person are set by the guide: the list price follows them.
  const simple = !one || (one.pricing_modes ?? []).every((x: string) => x === "fixed") && !(one.pricing_mode === "by_group" && !one.pricing_modes?.length), ready = c && cities.data && categories.data && bookings.data;
  const sections = useMemo(() => {
    if (!ready) return null;
    const cityOf = (id: string | null) => { const x = cities.data!.find((v) => v.id === id); return x ? cityName(x.slug, x.name, lang) : ""; };
    const cityOptions = cities.data!.map((x) => ({ id: x.id, name: cityName(x.slug, x.name, lang) })), guideOptions = c.guides.map((g) => ({ id: g.id, name: g.name })), tourName = (t: Rec) => t[`title_${lang}`] || t.title;
    const catOptions = categories.data!.map((x) => ({ id: x.id, name: categoryName(x.slug, x.name, lang) }));
    const langOptions = (own: string[] = []) => [...new Set([...c.languages.map((x) => x.name), ...own])].map((n) => ({ id: n, name: languageName(n, lang) }));
    const known = langOptions(c.guides.flatMap((g) => g.languages ?? []).concat(c.tours.flatMap((t) => t.languages ?? [])));
    const no = (what: string) => (what ? `${what}, ${T.busy[lang]}` : "");
    const link = <R extends object>(rows: R[], own: keyof R, id: string, other: keyof R) => rows.filter((x) => x[own] === id).map((x) => x[other]);
    const S: Record<CatalogKey, Section> = {
      guides: {
        table: "guides", rows: c.guides.map((g) => ({ ...g, cats: link(c.guideCategories, "guide_id", g.id, "category_id") })), one: GUIDE, folder: "guides", face: true, photo: "photo_url", needPhoto: true, shown: "published", hidden: l("Скрыт", "Yaşirin", "Hidden"),
        name: (r) => r.name, img: (r) => r.photo_url, cityOf: (r) => r.city_id, sub: (r) => [cityOf(r.city_id), (r.languages ?? []).map((x: string, i: number) => { const n = languageName(x, lang); return i ? n : n.charAt(0).toUpperCase() + n.slice(1); }).join(", ")].filter(Boolean).join(". "),
        note: (r) => tours(c.tours.filter((t) => t.guide_id === r.id).length, lang),
        fields: [
          { k: "name", label: l("Имя", "Ism", "Name"), must: true }, { k: "city_id", label: CITY_, type: "one", options: cityOptions, must: true }, { k: "languages", label: LANGS, type: "many", options: known, must: true },
          { k: "verified_languages", label: l("Проверенный уровень", "Tekşirilgan daraja", "Verified level"), type: "per", of: "languages", options: known, levels: ["A1", "A2", "B1", "B2", "C1", "C2"] },
          { k: "tagline", label: l("Коротко", "Qisqaça", "In short"), max: 140 }, { k: "bio", label: l("О себе", "Özi haqida", "About"), type: "area" },
          { k: "cats", label: l("Темы", "Mavzular", "Topics"), type: "many", options: catOptions, link: { table: "guide_categories", own: "guide_id", other: "category_id" } },
          { k: "price_per_day", label: l("Цена за день, сум", "Kunlik narx, söm", "Price per day, soum"), type: "num" },
          { k: "verified", label: l("Документы проверены", "Hujjatlar tekşirilgan", "Documents checked"), type: "switch" }, { k: "instant_book", label: l("Бронь без ответа гида", "Gid javobisiz bron", "Booking without the guide’s answer"), type: "switch" },
        ],
        extra: (_d, _set, r) => (r && !r.user_id ? <Access id={r.id} lang={lang} /> : null),
        held: (r) => no([[c.tours.filter((t) => t.guide_id === r.id).length, tours] as const, [bookings.data!.filter((b) => (b as Rec).guide_id === r.id).length, (n: number) => count(n, lang, ["бронь", "брони", "броней"], "bron", ["booking", "bookings"])] as const].filter(([n]) => n).map(([n, f]) => f(n, lang)).join(", ")),
      },
      tours: {
        table: "tours", rows: c.tours.map((t) => ({ ...t, cats: (t.tour_categories ?? []).map((x: Rec) => x.category_id) })), one: l("Тур", "Tur", "Tour"), folder: "tours", photo: "cover_url", needPhoto: true, shown: "published", hidden: l("Скрыт", "Yaşirin", "Hidden"),
        name: tourName, img: (r) => r.cover_url, cityOf: (r) => r.city_id, note: (r) => (Number(r.price_from) > 0 ? sum(Number(r.price_from), lang) : ""),
        sub: (r) => [cityOf(r.city_id), c.guides.find((g) => g.id === r.guide_id)?.name].filter(Boolean).join(", "),
        fields: [
          { k: "title", label: NAME, tr: true, must: true }, { k: "short_description", label: l("Коротко", "Qisqaça", "In short"), tr: true, type: "area" }, { k: "description_md", label: TEXT, tr: true, type: "area", must: true },
          { k: "city_id", label: CITY_, type: "one", options: cityOptions, must: true }, { k: "guide_id", label: GUIDE, type: "one", options: guideOptions, must: true },
          { k: "cats", label: l("Темы", "Mavzular", "Topics"), type: "many", options: catOptions, link: { table: "tour_categories", own: "tour_id", other: "category_id" } },
          { k: "duration_hours", label: l("Часов", "Soat", "Hours"), type: "num", must: true }, ...(simple ? [{ k: "price_from", label: l("Цена, сум", "Narx, söm", "Price, soum"), type: "num", must: true } as Col] : []),
          { k: "languages", label: LANGS, type: "many", options: known },
          { k: "meeting_point", label: l("Место встречи", "Uçraşuv joyi", "Meeting place") },
          { k: "highlights", label: l("Что посмотрят", "Nimalar köriladi", "What they will see"), tr: true, type: "lines" }, { k: "included", label: l("Что входит", "Nimalar kiradi", "Included"), tr: true, type: "lines" }, { k: "not_included", label: l("Что не входит", "Nimalar kirmaydi", "Not included"), tr: true, type: "lines" },
          { k: "wear", label: l("Что надеть", "Nima kiyiş kerak", "What to wear"), tr: true, max: 300 }, { k: "transport_included", label: l("Машина входит", "Maşina kiradi", "Car included"), type: "switch" },
        ],
        read: whenOf,
        write: (d, r) => ({ ...tourWhen(d, r, l("Выберите дни и время", "Kun va vaqtni tanlang", "Choose the days and the time")[lang]), ...(simple ? { pricing_modes: ["fixed"], pricing_mode: "fixed", fixed_price: Number(d.price_from), group_prices: { fixed: Number(d.price_from) } } : {}) }),
        after: async (id, d) => {
          const row = c.tours.find((t) => t.id === id) ?? null;
          if (sameWhen(d, row)) return;
          await ok(db("tour_schedules").delete().eq("tour_id", id));
          await ok(db("tour_schedules").insert((d.days as number[]).flatMap((weekday) => (d.times as string[]).map((t) => ({ tour_id: id, weekday, start_time: `${t}:00`, is_active: true }))) as never));
        },
        extra: (d, set) => <><TourWhere d={d} set={set} lang={lang} center={centerOf(cities.data!.find((x) => x.id === d.city_id))} /><Act label={T.translate[lang]} lang={lang} run={async () => {
          const own = d as Record<"title" | "short_description" | "description_md", Words>, from = LANGUAGES.find((k) => own.title?.[k]?.trim());
          if (!from) return;
          const out = (await translate({ data: { sourceLang: from, title: own.title[from] ?? "", short_description: own.short_description?.[from] ?? "", description_md: own.description_md?.[from] ?? "" } })) as Partial<Record<Lang, Record<string, string>>>;
          set(Object.fromEntries((["title", "short_description", "description_md"] as const).map((k) => [k, { ...own[k], ...Object.fromEntries(LANGUAGES.filter((x) => x !== from && out[x]).map((x) => [x, out[x]![k]])) }])));
        }} /></>,
        held: (r) => no((() => { const n = bookings.data!.filter((b) => (b as Rec).tour_id === r.id).length; return n ? count(n, lang, ["бронь", "брони", "броней"], "bron", ["booking", "bookings"]) : ""; })()),
      },
      cities: {
        table: "cities", rows: cities.data!, one: CITY_, fresh: l("Новый город", "Yangi şahar", "New city"), order: true,
        name: (r) => cityName(r.slug, r.name, lang), img: (r) => PICTURE[r.slug] ?? null, sub: (r) => guidesN(c.guides.filter((g) => g.city_id === r.id).length, lang), note: (r) => tours(c.tours.filter((t) => t.city_id === r.id).length, lang),
        fields: [{ k: "name", label: NAME, must: true }, { k: "lat", label: l("Широта", "Kenglik", "Latitude"), type: "num", must: true }, { k: "lng", label: l("Долгота", "Uzunlik", "Longitude"), type: "num", must: true }],
        write: (d, r) => (r ? {} : { slug: slugOf(d.name) }),
        held: (r) => no([[c.guides.filter((g) => g.city_id === r.id).length, guidesN] as const, [c.tours.filter((t) => t.city_id === r.id).length, tours] as const].filter(([n]) => n).map(([n, f]) => f(n, lang)).join(", ")),
      },
      places: {
        table: "places", rows: c.places.map((p) => ({ ...p, guides: link(c.placeGuides, "place_id", p.id, "guide_id") })), one: l("Место", "Joy", "Place"), fresh: l("Новое место", "Yangi joy", "New place"), folder: "places", photo: "photo_url", needPhoto: true, shown: "published", hidden: T.hid,
        name: (r) => text(r.name_i18n, lang) || r.name, img: (r) => r.photo_url, sub: (r) => text(r.title_i18n, lang) || r.short_description, note: (r) => cityOf(r.city_id), cityOf: (r) => r.city_id,
        fields: [
          { k: "name_i18n", base: "name", store: "json", label: NAME, tr: true, must: true }, { k: "title_i18n", base: "short_description", store: "json", label: l("Заголовок", "Sarlavha", "Heading"), tr: true, must: true }, { k: "text_i18n", base: "body_md", store: "json", label: TEXT, tr: true, type: "area", must: true },
          { k: "city_id", label: CITY_, type: "one", options: cityOptions, must: true }, { k: "tip", store: "json", label: l("Когда прийти", "Qaçon keliş kerak", "When to come"), tr: true },
          { k: "category", label: l("Что это", "Bu nima", "What it is"), type: "one", must: true, options: PLACE.map(([id, x]) => ({ id, name: x[lang] })) },
          { k: "guides", label: l("Гид рядом", "Yaqindagi gid", "Guide nearby"), type: "many", options: guideOptions, link: { table: "place_guides", own: "place_id", other: "guide_id" } },
          { k: "address", label: l("Адрес", "Manzil", "Address") }, { k: "lat", label: l("Широта", "Kenglik", "Latitude"), type: "num", nil: true }, { k: "lng", label: l("Долгота", "Uzunlik", "Longitude"), type: "num", nil: true },
          { k: "opens_at", label: l("Открывается", "Oçiladi", "Opens"), type: "time" }, { k: "closes_at", label: l("Закрывается", "Yopiladi", "Closes"), type: "time" },
          { k: "credit", store: "json", label: l("Автор фото", "Surat muallifi", "Photo by"), tr: true },
        ],
        write: (d, r) => ({ ...(r ? {} : { slug: `${slugOf((d.name_i18n as Words).en || (d.name_i18n as Words).ru || "")}-${crypto.randomUUID().slice(0, 4)}`, sort_order: c.places.length }), ...(d.photo_new ? { photo_pos: null } : {}) }),
      },
      categories: {
        table: "categories", rows: categories.data!, one: l("Категория", "Toifa", "Category"), fresh: l("Новая категория", "Yangi toifa", "New category"), order: true,
        name: (r) => categoryName(r.slug, r.name, lang), note: (r) => tours(c.tours.filter((t) => (t.tour_categories ?? []).some((x: Rec) => x.category_id === r.id)).length, lang),
        fields: [{ k: "name", label: NAME, must: true }, { k: "description", label: TEXT, type: "area" }],
        write: (d, r) => (r ? {} : { slug: slugOf(d.name), icon: "tag" }),
        held: (r) => no((() => { const n = c.tours.filter((t) => (t.tour_categories ?? []).some((x: Rec) => x.category_id === r.id)).length; return n ? tours(n, lang) : ""; })()),
      },
      languages: {
        table: "languages", rows: c.languages, one: l("Язык", "Til", "Language"), fresh: l("Новый язык", "Yangi til", "New language"), order: true, shown: "is_active", hidden: l("Скрыт", "Yaşirin", "Hidden"),
        name: (r) => { const n = languageName(r.name, lang); return n.charAt(0).toUpperCase() + n.slice(1); }, note: (r) => guidesN(c.guides.filter((g) => (g.languages ?? []).includes(r.name)).length, lang),
        fields: [{ k: "name", label: l("Название по-английски", "Inglizça nomi", "Name in English"), must: true }, { k: "code", label: l("Код, две буквы", "Kod, ikki harf", "Two-letter code"), max: 5, nil: true }],
        held: (r) => no((() => { const n = c.guides.filter((g) => (g.languages ?? []).includes(r.name)).length; return n ? guidesN(n, lang) : ""; })()),
      },
      spotlights: {
        table: "spotlights", rows: c.spotlights, one: l("Подборка", "Töplam", "Spotlight"), fresh: l("Новая подборка", "Yangi töplam", "New spotlight"), folder: "spotlights", photo: "image_url", needPhoto: true, order: true, shown: "is_active", hidden: T.hid,
        name: (r) => r[`title_${lang}`] || r.title_ru || r.title_en || r.title_uz, sub: (r) => r[`description_${lang}`] || r.description_ru, img: (r) => r.image_url, note: (r) => BADGE.find(([k]) => k === r.badge)?.[1][lang] ?? "",
        fields: [
          { k: "title", label: NAME, tr: true, must: true }, { k: "description", label: TEXT, tr: true, type: "area" },
          { k: "kind", label: l("О чём", "Nima haqida", "About"), type: "one", must: true, options: KIND.map(([id, x]) => ({ id, name: x[lang] })) }, { k: "badge", label: l("Метка", "Belgi", "Label"), type: "one", options: BADGE.map(([id, x]) => ({ id, name: x[lang] })) },
          { k: "guide_id", label: GUIDE, type: "one", options: guideOptions }, { k: "tour_id", label: l("Тур", "Tur", "Tour"), type: "one", options: c.tours.map((t) => ({ id: t.id, name: tourName(t) })) },
          { k: "href", label: l("Страница сайта", "Sayt sahifasi", "Page of the site") }, { k: "expires_at", label: l("Показывать до", "Qaysi kungaça körsatiş", "Show until"), type: "date" },
        ],
        write: (d) => ({ href: d.href?.trim() || "/", title: undefined, description: undefined }),
      },
      articles: {
        table: "articles", rows: c.articles.map((a) => ({ ...a, cities: link(c.articleCities, "article_id", a.id, "city_id") })), one: l("Статья", "Maqola", "Article"), fresh: l("Новая статья", "Yangi maqola", "New article"), folder: "articles", photo: "cover_url", needPhoto: true, order: true, shown: "published", hidden: l("Скрыта", "Yaşirin", "Hidden"),
        name: (r) => r.title, sub: (r) => r.excerpt, img: (r) => r.cover_url,
        fields: [{ k: "title", label: NAME, must: true }, { k: "excerpt", label: l("Коротко", "Qisqaça", "In short"), type: "area" }, { k: "body_md", label: TEXT, type: "area", must: true }, { k: "cities", label: CITIES, type: "many", options: cityOptions, link: { table: "article_cities", own: "article_id", other: "city_id" } }],
        write: (d, r) => ({ ...(r ? {} : { slug: slugOf(d.title) }), ...(d.on !== !!r?.published || !r ? { published_at: d.on ? new Date().toISOString() : null } : {}) }),
        // The assistant reads articles from its own index. Without it the article itself is still saved.
        after: async (id) => { await reindexArticle({ data: { articleId: id } }).catch((e) => console.error(e)); },
      },
      social: {
        table: "social_embeds", rows: c.embeds.map((e) => ({ ...e, cities: link(c.embedCities, "embed_id", e.id, "city_id") })), one: l("Соцсеть", "Ijtimoiy tarmoq", "Social link"), fresh: l("Новая ссылка", "Yangi havola", "New link"), order: true, shown: "visible", hidden: l("Скрыта", "Yaşirin", "Hidden"),
        name: (r) => r.caption || r.url, sub: (r) => (r.caption ? r.url : ""), note: (r) => NET.find((x) => x.id === r.platform)?.name ?? "",
        fields: [{ k: "platform", label: l("Где", "Qayerda", "Where"), type: "one", options: NET, must: true }, { k: "url", label: l("Ссылка", "Havola", "Link"), type: "url", must: true }, { k: "caption", label: l("Подпись", "Izoh", "Caption") }, { k: "cities", label: CITIES, type: "many", options: cityOptions, link: { table: "social_embed_cities", own: "embed_id", other: "city_id" } }],
      },
      emergency: {
        table: "emergency_contacts", rows: c.contacts, one: l("Контакт", "Kontakt", "Contact"), fresh: l("Новый контакт", "Yangi kontakt", "New contact"), order: true, shown: "is_published", hidden: l("Скрыт", "Yaşirin", "Hidden"),
        name: (r) => r[`label_${lang}`] || r.label, sub: (r) => cityOf(r.city_id) || T.country[lang], note: (r) => r.phone,
        fields: [
          { k: "label", label: NAME, tr: true, must: true, nil: true }, { k: "phone", label: l("Телефон", "Telefon", "Phone"), type: "tel", must: true }, { k: "notes", label: l("Подпись", "Izoh", "Note"), tr: true, nil: true },
          { k: "city_id", label: l("Где показывать", "Qayerda körsatiş", "Where to show"), type: "one", must: true, options: [{ id: "all", name: T.country[lang] }, ...cityOptions] },
          { k: "category", label: l("Группа", "Guruh", "Group"), type: "one", must: true, options: [{ id: "emergency", name: l("Экстренные", "Şoşilinç", "Emergency")[lang] }, { id: "useful", name: l("Полезные", "Foydali", "Useful")[lang] }] },
          { k: "kind", label: l("Кто это", "Bu kim", "Who it is"), type: "one", must: true, options: SERVICE.map(([id, x]) => ({ id, name: x[lang] })) }, { k: "country_code", label: l("Страна, две буквы", "Davlat, ikki harf", "Country, two letters"), max: 2, nil: true },
        ],
        write: (d) => ({ city_id: d.city_id === "all" ? null : d.city_id }),
      },
    };
    return S;
  }, [ready, c, cities.data, categories.data, bookings.data, lang, translate, simple]);
  return { sections, failed: catalog.isError || cities.isError || categories.isError || bookings.isError, suggestions: c?.suggestions ?? [], cities: cities.data ?? [], languages: c?.languages ?? [] };
}

const PICTURE: Record<string, string> = Object.fromEntries([["samarkand"], ["tashkent"], ["bukhara", "buhara"], ["khiva", "hiva"], ["fergana"], ["termez"], ["andijan"], ["kokand"], ["margilan"], ["muynak"], ["namangan"], ["nukus"], ["nurata"], ["rishtan"], ["shahrisabz"]].map(([k, f]) => [k, `/hm/g-${f ?? k}.webp`]));
const PLACE: Array<[string, L]> = [["attraction", l("Интересное место", "Qiziqarli joy", "Sight")], ["food", l("Еда", "Taom", "Food")], ["activity", l("Занятие", "Maşğulot", "Activity")], ["shopping", l("Покупки", "Xarid", "Shopping")], ["route", l("Маршрут", "Yönaliş", "Route")], ["nightlife", l("Вечером", "Keçqurun", "Evening")]];
const BADGE: Array<[string, L]> = [["new", l("Новое", "Yangi", "New")], ["featured", l("Выбор Hamroh", "Hamroh tanlovi", "Hamroh’s choice")], ["trending", l("Популярное", "Ommabop", "Popular")], ["limited", l("Скоро закончится", "Tez tugaydi", "Ending soon")]];
const KIND: Array<[string, L]> = [["news", l("Новость", "Yangilik", "News")], ["new_guide", l("Новый гид", "Yangi gid", "New guide")], ["new_tour", l("Новый тур", "Yangi tur", "New tour")], ["new_route", l("Новый маршрут", "Yangi yönaliş", "New route")]];
const NET = [{ id: "instagram", name: "Instagram" }, { id: "tiktok", name: "TikTok" }, { id: "youtube", name: "YouTube" }, { id: "x", name: "X" }];
const SERVICE: Array<[string, L]> = [["police", l("Полиция", "Politsiya", "Police")], ["ambulance", l("Скорая", "Tez yordam", "Ambulance")], ["fire", l("Пожарные", "Öt öçiruvçilar", "Fire service")], ["tourist_police", l("Туристическая полиция", "Turistik politsiya", "Tourist police")], ["embassy", l("Посольство", "Elçixona", "Embassy")], ["consulate", l("Консульство", "Konsullik", "Consulate")], ["representation", l("Представительство", "Vakolatxona", "Mission")], ["other", l("Другое", "Boşqa", "Other")]];

export function Catalog({ sub, back, invite }: { sub: CatalogKey; back: ReactNode; invite: () => void }) {
  const { lang } = useI18n();
  const [q, setQ] = useState(""), [city, setCity] = useState(""), [open, setOpen] = useState<string | null>(null), [shown, setShown] = useState(60);
  const { sections, failed, suggestions, cities, languages } = useSections(true, open);
  const reload = useReload();
  if (!sections) return failed ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;
  const s = sections[sub], row = open && open !== "new" ? s.rows.find((r) => r.id === open) ?? null : null;
  const find = q.trim().toLowerCase();
  const list = s.rows.filter((r) => (!city || s.cityOf?.(r) === city) && (!find || `${s.name(r)} ${s.sub?.(r) ?? ""}`.toLowerCase().includes(find)));
  const here = s.cityOf ? cities.filter((x) => s.rows.some((r) => s.cityOf!(r) === x.id)) : [];
  const start = open ? readRow(s, row) : null;
  if (start && sub === "emergency" && row && !row.city_id) start.city_id = "all";
  const fresh = async () => { await reload("catalog", "cities", "categories", "counts"); };
  const save = async (d: Rec, at: number) => {
    const data = writeRow(s, d, row);
    let id = row?.id as string | undefined;
    if (id) await ok(db(s.table).update(data as never).eq("id", id));
    else {
      const made = await db(s.table).insert({ ...data, ...(s.order ? { sort_order: at } : {}) } as never).select("id").single();
      if (made.error) throw new Error(made.error.message);
      id = (made.data as unknown as { id: string }).id;
    }
    for (const f of s.fields) if (f.link) {
      const was = (row?.[f.k] as string[]) ?? [], now = d[f.k] as string[], gone = was.filter((x) => !now.includes(x)), came = now.filter((x) => !was.includes(x)), { table, own, other } = f.link;
      if (gone.length) await ok(db(table).delete().eq(own, id).in(other, gone));
      if (came.length) await ok(db(table).insert(came.map((x) => ({ [own]: id, [other]: x })) as never));
    }
    if (s.order) await reorder(s.table, s.rows, id, at);
    await s.after?.(id, d);
    await fresh();
    say(D.saved[lang], lang);
  };
  const remove = async () => { await ok(db(s.table).delete().eq("id", row!.id)); await fresh(); say(D.deleted[lang], lang); };
  const at = row ? s.rows.indexOf(row) : s.rows.length;
  return (
    <>
      <div className="ha-hh ch">{back}{sub === "guides" ? <button type="button" className="hh-btn" onClick={invite}>{T.invite[lang]}</button> : s.fresh ? <button type="button" className="hh-btn pa" onClick={() => setOpen("new")}><Icon n="plus" />{s.one[lang]}</button> : null}</div>
      {sub === "cities" ? <OfferedCities /> : sub === "places" ? <OfferedPlaces list={suggestions as Rec[]} cities={cities} /> : sub === "languages" ? <AskedLanguages have={languages.map((x) => x.name)} n={languages.length} /> : null}
      {s.cityOf ? <div className="ha-ba"><input type="search" aria-label={T.search[lang]} placeholder={T.search[lang]} value={q} onChange={(e) => { setQ(e.target.value); setShown(60); }} /></div> : null}
      {here.length > 1 ? <div className="ha-fl"><button type="button" aria-pressed={!city} onClick={() => setCity("")}>{T.all[lang]}</button>{here.map((x) => <button type="button" key={x.id} aria-pressed={city === x.id} onClick={() => { setCity(x.id); setShown(60); }}>{cityName(x.slug, x.name, lang)}</button>)}</div> : null}
      {list.slice(0, shown).map((r) => <Item key={r.id} s={s} r={r} lang={lang} open={() => setOpen(r.id)} />)}
      {list.length ? null : <Empty text={(s.rows.length ? T.none : T.empty)[lang]} />}
      {list.length > shown ? <div className="ha-bar"><button type="button" className="hc-ln" onClick={() => setShown((n) => n + 60)}>{A.more[lang]}</button></div> : null}
      {start ? (
        <Drawer key={open} title={(row ? s.one : s.fresh!)[lang]} fields={s.fields} start={start} isNew={!row} folder={s.folder ?? sub} photo={s.photo ? (s.face ? "face" : "plain") : undefined} needPhoto={s.needPhoto && (!row || !!row[s.photo!])}
          spot={s.order ? { at, total: s.rows.length + (row ? 0 : 1) } : undefined} shown={!!s.shown} held={row ? s.held?.(row) || undefined : undefined} extra={s.extra ? (d, set) => s.extra!(d, set, row) : undefined}
          save={save} remove={row ? remove : undefined} close={() => setOpen(null)} />
      ) : null}
    </>
  );
}

function Item({ s, r, lang, open }: { s: Section; r: Rec; lang: Lang; open: () => void }) {
  const [bad, setBad] = useState(false);
  const off = !!s.shown && !r[s.shown], src = s.img?.(r), sub = s.sub?.(r), note = off ? s.hidden![lang] : s.note?.(r);
  return (
    <div className="ha-li">
      <button type="button" className={`ha-row go${s.img ? "" : " n"}${off ? " of" : ""}`} aria-haspopup="dialog" onClick={open}>
        {s.img ? (src && !bad ? <img className={s.face ? "p" : undefined} src={src} alt="" loading="lazy" onError={() => setBad(true)} style={r.photo_pos ? { objectPosition: r.photo_pos } : undefined} /> : <span className={s.face ? "hh-mono p" : "hh-mono"} aria-hidden="true">{s.name(r).charAt(0).toUpperCase()}</span>) : null}
        <span><b>{s.name(r)}</b>{sub ? <span>{sub}</span> : null}</span>
        {note ? <em>{note}</em> : null}
      </button>
    </div>
  );
}

const Offers = ({ children }: { children: ReactNode }) => { const { lang } = useI18n(); return <><h2>{T.offered[lang]}</h2>{children}<h2>{T.site[lang]}</h2></>; };
function Offer({ name, sub, busy, yes, no }: { name: string; sub: string; busy: boolean; yes: () => void; no: () => void }) {
  const { lang } = useI18n();
  return <div className="of_"><span><b>{name}</b><span>{sub}</span></span><div className="ha-two"><button type="button" className="hh-btn" disabled={busy} onClick={yes}>{T.add[lang]}</button><button type="button" className="hc-ln" disabled={busy} onClick={no}>{T.refuse[lang]}</button></div></div>;
}
const dot = (...x: Array<string | null | undefined>) => x.map((v) => v?.trim().replace(/\.$/, "")).filter(Boolean).join(". ");

function OfferedCities() {
  const { lang } = useI18n();
  const listFn = useServerFn(listCitySuggestions), yes = useServerFn(approveCitySuggestion), no = useServerFn(rejectCitySuggestion);
  const q = useQuery({ queryKey: ["admin", "city-suggestions"], queryFn: async () => (await listFn()) as Rec[] });
  const { busy, run } = useRun(lang, "city-suggestions", "cities", "counts");
  const rows = (q.data ?? []).filter((r) => r.status === "pending");
  if (!rows.length) return null;
  return <Offers>{rows.map((r) => <Offer key={r.id} busy={busy} name={r.name} sub={dot(r.region, r.note, r.guide_name ?? r.submitter_name)} yes={() => void run(() => yes({ data: { id: r.id } }), T.added[lang])} no={() => void run(() => no({ data: { id: r.id } }), T.refused[lang])} />)}</Offers>;
}

function OfferedPlaces({ list, cities }: { list: Rec[]; cities: City[] }) {
  const { lang } = useI18n();
  const { busy, run } = useRun(lang, "catalog", "counts");
  if (!list.length) return null;
  const add = async (s: Rec) => {
    const city = s.city_id ?? cities.find((c) => c.name.toLowerCase() === String(s.city_name ?? "").toLowerCase())?.id;
    if (!city) throw new Error("NO_CITY");
    const made = await supabase.from("places").insert({ city_id: city, category: s.category || "attraction", name: s.name, slug: `${slugOf(s.name)}-${crypto.randomUUID().slice(0, 4)}`, short_description: "", body_md: s.description ?? "", published: false }).select("id").single();
    if (made.error) throw new Error(made.error.message);
    await ok(db("place_suggestions").update({ status: "approved", place_id: made.data.id } as never).eq("id", s.id));
  };
  return <Offers>{list.map((s) => <Offer key={s.id} busy={busy} name={s.name} sub={dot(s.city_name, s.description)} yes={() => void run(() => add(s), T.draft[lang])} no={() => void run(() => ok(db("place_suggestions").update({ status: "rejected" } as never).eq("id", s.id)), T.refused[lang])} />)}</Offers>;
}

/** Languages guides wrote in their applications that are not in the list yet. */
function AskedLanguages({ have, n }: { have: string[]; n: number }) {
  const { lang } = useI18n();
  const { busy, run } = useRun(lang, "catalog", "counts");
  const q = useQuery({ queryKey: ["admin", "asked-languages"], queryFn: async () => ((await supabase.from("guide_applications").select("languages")).data ?? []).flatMap((r) => (r.languages ?? []) as string[]).map((x) => x.trim()).filter(Boolean) });
  const known = new Set(have.map((x) => x.toLowerCase())), rows = [...new Map((q.data ?? []).map((x) => [x.toLowerCase(), x])).values()].filter((x) => !known.has(x.toLowerCase())).sort();
  if (!rows.length) return null;
  return <div className="mo as"><span>{T.asked[lang]}</span><div className="pc">{rows.map((x) => <button type="button" key={x} disabled={busy} onClick={() => void run(() => ok(db("languages").insert({ name: x, sort_order: n } as never)), T.added[lang])}>+ {languageName(x, lang)}</button>)}</div></div>;
}

function Act({ label, run, lang }: { label: string; run: () => Promise<void>; lang: Lang }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  return <><button type="button" className="hc-ln w" disabled={busy} aria-busy={busy} onClick={() => { setBusy(true); setErr(""); void run().catch((e) => setErr(errorText(e, lang))).finally(() => setBusy(false)); }}>{label}</button>{err ? <p className="er" role="alert">{err}</p> : null}</>;
}
function Access({ id, lang }: { id: string; lang: Lang }) {
  const invite = useServerFn(inviteGuideToPortal), reload = useReload();
  const [mail, setMail] = useState(""), [done, setDone] = useState(false);
  if (done) return <p role="status">{T.sent[lang]}</p>;
  return <div className="mo"><label>{T.access[lang]}<input type="email" value={mail} onChange={(e) => setMail(e.target.value)} /></label>{/\S+@\S+\.\S+/.test(mail) ? <Act label={T.give[lang]} lang={lang} run={async () => { await invite({ data: { guide_id: id, email: mail.trim() } }); setDone(true); void reload("catalog"); }} /> : null}</div>;
}
