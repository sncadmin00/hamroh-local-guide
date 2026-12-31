import { Fragment, useState } from "react";
import { useI18n, type Lang } from "@/lib/i18n";
import { WORDS, type Word } from "./words";

const PATHS = {
  tls: "M14.5 6.5a4 4 0 015-5l-2.8 2.8.3 2.7 2.700.3 2.800-2.800a4 4 0 01-5 5L8 19a2.100 2.100 0 01-3-3z",
  hom: "M4 11l8-7 8 7v9h-5.500v-6h-5v6H4z",
  stk: "M7 6.500L1.800 6.300 7 4.600a2 2 0 013.900.500c0 2-1.400 3-1.400 5 0 2.600 2 4.200 4.600 4.200 3 0 5.600-1.700 7.900-4.300-3.500 0-5-2.500-8.200-2.500-1.600 0-2.500.600-3.300 1.600M13 14.300V22M16.200 14V22M10.500 22h8.200",
  ppl: "M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20a6.500 6.500 0 0113 0M16 4.500a3.500 3.500 0 010 6.500M18 14.500a6.500 6.500 0 013.500 5.500",
  plug: "M9 3v5M15 3v5M6.500 8h11v3.500a5.500 5.500 0 01-11 0zM12 17v4",
  ord: "M8 5v14M8 19l-3.500-3.500M8 19l3.500-3.500M16 19V5M16 5l-3.500 3.500M16 5l3.500 3.500",
  mnu: "M4 7h16M4 12h16M4 17h10",
  hrt: "M12 20.300S3.500 15.300 3.500 9.200A4.600 4.600 0 0112 6.900a4.600 4.600 0 018.500 2.300c0 6.100-8.500 11.100-8.500 11.100z",
  shr: "M12 15V4M8 7.500l4-4 4 4M5 12v7h14v-7",
  chat: "M4 5h16v11H10l-5 4v-4H4z",
  pin: "M12 21s7-6.500 7-12a7 7 0 00-14 0c0 5.500 7 12 7 12zM12 11.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z",
  cal: "M5 6h14v14H5zM5 10h14M9 3.500V7M15 3.500V7",
  star: "M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z",
  ok: "M5 12.500l4.500 4.500L19 7.500",
  plus: "M12 5v14M5 12h14",
  clk: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
  x: "M6 6l12 12M18 6L6 18",
  usr: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.500 20.500c.6-3.800 3.700-6 7.500-6s6.900 2.200 7.500 6",
  wal: "M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 7l11-3v3M16 13.500h.01",
  img: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15.500 9.500h.01",
  tel: "M5 4h4l2 5-2.500 1.500a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A15 15 0 014 5a1 1 0 011-1z",
  bell: "M6 16V11a6 6 0 0112 0v5l1.500 2h-15zM10 21h4",
  glb: "M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3.800 6 3.800 9s-.8 6-3.800 9c-3-3-3.800-6-3.800-9S9 6 12 3",
  eat: "M7 3v7a2.500 2.500 0 01-5 0V3M4.500 3v18M17 21v-7h-3V7c0-2.500 1.500-4 3-4z",
  car: "M4 16v-4l2-6h12l2 6v4zM4 12h16M7 16v3M17 16v3",
  bed: "M3 19v-13M3 15h18v4M21 15v-2a4 4 0 00-4-4h-7v6M6.500 12a1.500 1.500 0 100-3 1.500 1.500 0 000 3z",
  gift: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-3-4 2 0 3 4 3 4zM12 7c5 0 5-4 3-4-2 0-3 4-3 4z",
  oth: "M6 13a1 1 0 100-2 1 1 0 000 2zM12 13a1 1 0 100-2 1 1 0 000 2zM18 13a1 1 0 100-2 1 1 0 000 2z",
  tk: "M3 7h18v3.500a1.500 1.500 0 000 3V17H3v-3.500a1.500 1.500 0 000-3zM14 7v10",
  doc: "M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6",
  key: "M8 15a4 4 0 100-8 4 4 0 000 8zM12 11h9v4M17 11v3",
  mail: "M3 6h18v13H3zM3 7l9 7 9-7",
  find: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5",
  go: "M5 12h14M13 6l6 6-6 6",
  dn: "M6 9l6 6 6-6",
  shd: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4",
  mns: "M5 12h14",
  und: "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3",
  rail: "M7 4h10a2 2 0 012 2v9a3 3 0 01-3 3H8a3 3 0 01-3-3V6a2 2 0 012-2zM5 11h14M8.500 14.500h.01M15.500 14.500h.01M8 18l-2 3M16 18l2 3",
  edit: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4",
  cam: "M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 16.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7z",
  sun: "M4 18h16M7 18a5 5 0 0110 0M12 5v4M4.500 9.500l2 2M19.500 9.500l-2 2M9 21.500h6",
  note: "M5 4h14v11l-5 5H5zM14 20v-5h5M8.500 9h7M8.500 12.500h4",
  wand: "M5 19L15 9M17 3v4M15 5h4M19 11v3M17.500 12.500h3M8 4v3M6.500 5.500h3",
  mic: "M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zM6 11a6 6 0 0012 0M12 17v4",
  pl: "M8 5l11 7-11 7z",
  pz: "M8 5v14M16 5v14",
  lng: "M4 6h9M8.500 4v2M11 6c-1 4-4 7-7 8M6 9c1 2 3 4 6 5M12 20l4-9 4 9M13.500 17h5",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ n }: { n: IconName }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[n]} /></svg>;

/** The drawn objects of the menu. */
export const Obj = ({ n }: { n: string }) => <svg className="dr ob_" viewBox="0 0 100 100" aria-hidden="true"><image href={`/hm/o-${n}.webp`} width="100" height="100" /></svg>;
export const Band = () => <div className="ab" aria-hidden="true"><img src="/hm/ab.svg" alt="" /></div>;
export const Skyline = () => (
  <div className="sky" aria-hidden="true">
    <svg viewBox="0 0 390 112" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: SKY }} />
  </div>
);
const SKY = `<path d="M22 112V78H94V112M32.1 78V70H83.9V78M32.1 70C20.6 52 46.5 46 58 40C69.5 46 95.4 52 83.9 70M58 40v-7"/><path opacity=".55" d="M43.6 70Q38.6 53.5 58 40"/><path opacity=".55" d="M58 70Q58 53.5 58 40"/><path opacity=".55" d="M72.4 70Q77.4 53.5 58 40"/><path d="M46.5 112V97.7Q46.5 87.5 58 84.1Q69.5 87.5 69.5 97.7V112"/><path d="M112 112L115 40H125L128 112M112 40h16l-2-9h-12zM115 31Q120 20 125 31M112.6 94h14.8M113.4 76h13.2M114 58h12"/><path d="M143 112V66H247V112M157.6 66V58H232.4V66M157.6 58C140.9 34 178.4 26 195 18C211.6 26 249.1 34 232.4 58M195 18v-7"/><path opacity=".55" d="M174.2 58Q166.9 36 195 18"/><path opacity=".55" d="M195 58Q195 36 195 18"/><path opacity=".55" d="M215.8 58Q223.1 36 195 18"/><path d="M178.4 112V92.7Q178.4 78.9 195 74.3Q211.6 78.9 211.6 92.7V112"/><path d="M262 112L265 50H275L278 112M262 50h16l-2-9h-12zM265 41Q270 30 275 41M262.6 96.5h14.8M263.4 81h13.2M264 65.5h12"/><path d="M296 112V78H368V112M306.1 78V70H357.9V78M306.1 70C294.6 52 320.5 46 332 40C343.5 46 369.4 52 357.9 70M332 40v-7"/><path opacity=".55" d="M317.6 70Q312.6 53.5 332 40"/><path opacity=".55" d="M332 70Q332 53.5 332 40"/><path opacity=".55" d="M346.4 70Q351.4 53.5 332 40"/><path d="M320.5 112V97.7Q320.5 87.5 332 84.1Q343.5 87.5 343.5 97.7V112"/><path d="M0 111.5H390"/>`;

/* ---------- words ---------- */
const IX: Record<Lang, 0 | 1 | 2> = { ru: 0, uz: 1, en: 2 };
export const word = (lang: Lang, key: Word, x?: string | number) => {
  const s = WORDS[key][IX[lang]]!;
  return x == null ? s : s.replace("¤", String(x));
};
export function useWords() {
  const { lang } = useI18n();
  return { lang, w: (key: Word, x?: string | number) => word(lang, key, x) };
}
export const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

const FORMS = {
  tour: { ru: ["тур", "тура", "туров"], en: ["tour", "tours"], uz: "tur" },
  guide: { ru: ["гид", "гида", "гидов"], en: ["guide", "guides"], uz: "gid" },
  city: { ru: ["город", "города", "городов"], en: ["city", "cities"], uz: "şahar" },
  booking: { ru: ["бронь", "брони", "броней"], en: ["booking", "bookings"], uz: "bron" },
  hour: { ru: ["час", "часа", "часов"], en: ["hour", "hours"], uz: "soat" },
  day: { ru: ["день", "дня", "дней"], en: ["day", "days"], uz: "kun" },
  note: { ru: ["запись", "записи", "записей"], en: ["note", "notes"], uz: "yozuv" },
  picture: { ru: ["фото", "фото", "фото"], en: ["photo", "photos"], uz: "surat" },
  person: { ru: ["гость", "гостя", "гостей"], en: ["guest", "guests"], uz: "mehmon" },
  tip: { ru: ["совет", "совета", "советов"], en: ["tip", "tips"], uz: "maslahat" },
  lang: { ru: ["язык", "языка", "языков"], en: ["language", "languages"], uz: "til" },
  review: { ru: ["отзыв", "отзыва", "отзывов"], en: ["review", "reviews"], uz: "şarh" },
  guest: { ru: ["гостя", "гостей", "гостей"], en: ["guest", "guests"], uz: "mehmon" },
} as const;
/** "3 тура", "3 tours", "3 tur". */
export const count = (n: number, kind: keyof typeof FORMS, lang: Lang) => {
  const f = FORMS[kind];
  const shown = String(n).replace(".", lang === "en" ? "." : ",");
  if (lang === "uz") return `${shown} ${f.uz}`;
  if (lang === "en") return `${shown} ${f.en[n === 1 ? 0 : 1]}`;
  if (!Number.isInteger(n)) return `${shown} ${f.ru[1]}`;
  const a = n % 10, b = n % 100;
  return `${shown} ${f.ru[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2]}`;
};
export const ofTotal = (i: number, n: number, lang: Lang) => (lang === "ru" ? `${i} из ${n}` : lang === "uz" ? `${n} dan ${i}` : `${i} of ${n}`);
export const inDays = (n: number, lang: Lang) => (lang === "ru" ? `Через ${count(n, "day", lang)}` : lang === "uz" ? `${n} kundan keyin` : `In ${count(n, "day", lang)}`);

/* ---------- money: spaces in Russian and Uzbek, commas in English ---------- */
export const digits = (n: number, lang: Lang) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "en" ? "," : "\u00a0");
export const money = (n: number, lang: Lang) => `${digits(n, lang)}\u00a0${word(lang, "sum")}`;

/* ---------- days are "2026-12-29", always counted in Tashkent ---------- */
export const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date());
const utc = (d: string) => new Date(`${d}T12:00:00Z`);
export const addDays = (d: string, n: number) => new Date(utc(d).getTime() + n * 86400000).toISOString().slice(0, 10);
export const daysLeft = (d: string) => Math.round((utc(d).getTime() - utc(todayIso()).getTime()) / 86400000);
export const MONTHS: Record<Lang, string[]> = {
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const SHORT_UZ = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
export const WEEK: Record<Lang, string[]> = {
  ru: ["пн", "вт", "ср", "чт", "пт", "сб", "вс"], uz: ["du", "se", "çor", "pay", "ju", "şan", "yak"], en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};
const parts = (d: string) => ({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1, d: Number(d.slice(8, 10)) });
export const shortMonth = (d: string, lang: Lang) => (lang === "uz" ? SHORT_UZ : MONTHS[lang].map((x) => x.slice(0, 3)))[parts(d).m]!;
export const longDate = (d: string, lang: Lang) => `${parts(d).d} ${MONTHS[lang][parts(d).m]}`;
export const shortDate = (d: string, lang: Lang) => `${parts(d).d} ${shortMonth(d, lang)}`;
export const weekday = (d: string, lang: Lang) => WEEK[lang][(utc(d).getUTCDay() + 6) % 7]!;
/** "Сегодня", "Завтра" or "чт, 31 дек". */
export const dayChip = (d: string, lang: Lang) => { const l = daysLeft(d); return l === 0 ? word(lang, "today") : l === 1 ? word(lang, "tomorrow") : `${weekday(d, lang)}, ${shortDate(d, lang)}`; };
export const dayTitle = (d: string, lang: Lang) => { const l = daysLeft(d); return l === 0 ? word(lang, "today") : l === 1 ? word(lang, "tomorrow") : longDate(d, lang); };
export const range = (a: string, b: string, lang: Lang) =>
  a === b ? shortDate(a, lang) : a.slice(0, 7) === b.slice(0, 7) ? `${parts(a).d}–${shortDate(b, lang)}` : `${shortDate(a, lang)} – ${shortDate(b, lang)}`;
export const hm = (t: string) => t.slice(0, 5);
export const list = (xs: string[], lang: Lang) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${word(lang, "and")} ${xs.at(-1)}`);

/* ---------- places and languages ---------- */
/** Names from the admin, learned as the rows load; the words below serve until then. */
type Named = { slug?: string | null; name_i18n?: unknown };
const TOLD = { city: new Map<string, Partial<Record<Lang, string>>>(), category: new Map<string, Partial<Record<Lang, string>>>() };
export function learn<R extends Named>(kind: keyof typeof TOLD, rows: R[]): R[] {
  for (const r of rows) if (r.slug && r.name_i18n) TOLD[kind].set(r.slug, r.name_i18n as Partial<Record<Lang, string>>);
  return rows;
}
const CITY_NAMES: Record<string, Word> = { samarkand: "samarkand", bukhara: "bukhara", tashkent: "tashkent" };
export const cityName = (slug: string | null | undefined, fallback: string, lang: Lang) => (slug && (TOLD.city.get(slug)?.[lang] || (CITY_NAMES[slug] ? word(lang, CITY_NAMES[slug]) : TOLD.city.get(slug)?.ru))) || fallback;
/** "Ещё в Самарканде": the name in the right case. */
export const moreIn = (slug: string, fallback: string, lang: Lang) => {
  if (lang === "ru") return word(lang, "moreIn", { samarkand: "Самарканде", bukhara: "Бухаре", tashkent: "Ташкенте" }[slug] ?? fallback);
  if (lang === "uz") return `${cityName(slug, fallback, lang)}da yana`;
  return word(lang, "moreIn", cityName(slug, fallback, lang));
};
export const CITY_PHOTO: Record<string, string> = { samarkand: "/hm/registan.webp", bukhara: "/hm/hauz.webp", tashkent: "/hm/metro.webp" };
const DRAWN: Record<string, string> = { bukhara: "buhara", khiva: "hiva" };
const HAS_DRAWING = new Set(["andijan", "bukhara", "fergana", "khiva", "kokand", "margilan", "muynak", "namangan", "nukus", "nurata", "rishtan", "samarkand", "shahrisabz", "tashkent", "termez"]);
export const cityDrawing = (slug: string) => (HAS_DRAWING.has(slug) ? `/hm/g-${DRAWN[slug] ?? slug}.webp` : "/hm/o-metka.webp");
export const CATEGORY_WORDS: Record<string, Word> = { "history-heritage": "history", "food-culture": "food", "local-life": "localLife", "nature-adventure": "nature", gastro: "food", mountains: "mountains", "old-city": "history", crafts: "crafts", culture: "culture", photo: "photo" };
export const categoryName = (slug: string, fallback: string, lang: Lang) => TOLD.category.get(slug)?.[lang] || (CATEGORY_WORDS[slug] ? word(lang, CATEGORY_WORDS[slug]) : TOLD.category.get(slug)?.ru) || fallback;

const LANGS: Record<string, [string, string, string]> = {
  Russian: ["русский", "rus", "Russian"], English: ["английский", "ingliz", "English"], German: ["немецкий", "nemis", "German"], French: ["французский", "fransuz", "French"],
  Uzbek: ["узбекский", "özbek", "Uzbek"], Tajik: ["таджикский", "tojik", "Tajik"], Persian: ["персидский", "fors", "Persian"], Korean: ["корейский", "koreys", "Korean"],
  Spanish: ["испанский", "ispan", "Spanish"], Italian: ["итальянский", "italyan", "Italian"], Japanese: ["японский", "yapon", "Japanese"], Chinese: ["китайский", "xitoy", "Chinese"],
  Turkish: ["турецкий", "turk", "Turkish"], Arabic: ["арабский", "arab", "Arabic"],
};
const SHORT: Record<string, [string, string, string]> = {
  Russian: ["рус", "rus", "RU"], English: ["англ", "ingl", "EN"], German: ["нем", "nem", "DE"], French: ["фр", "fr", "FR"], Uzbek: ["узб", "özb", "UZ"],
  Tajik: ["тадж", "toj", "TJ"], Persian: ["перс", "fors", "FA"], Korean: ["кор", "kor", "KO"], Spanish: ["исп", "isp", "ES"], Italian: ["ит", "ital", "IT"],
  Japanese: ["яп", "yap", "JA"], Chinese: ["кит", "xit", "ZH"], Turkish: ["тур", "turk", "TR"], Arabic: ["араб", "arab", "AR"],
};
/** The visitor's own language first, then the big ones. */
const ORDER = ["Russian", "English", "German", "French", "Uzbek"];
const rank = (l: string) => { const i = ORDER.indexOf(l); return i < 0 ? 9 : i; };
export const sortLangs = (ls: string[]) => [...ls].sort((a, b) => rank(a) - rank(b));
export const languageName = (l: string, lang: Lang) => LANGS[l]?.[IX[lang]] ?? l;
export const languagesLong = (ls: string[], lang: Lang) => sortLangs(ls).map((l) => languageName(l, lang)).join(", ");
export const languagesShort = (ls: string[], lang: Lang) => cap(sortLangs(ls).map((l) => SHORT[l]?.[IX[lang]] ?? l).join(", "));
export const SITE_LANGUAGE: Record<Lang, string> = { ru: "Russian", en: "English", uz: "Uzbek" };

/** The guide's languages. A tick stands by those checked with a test. */
export function Tongues({ langs, checked, lang }: { langs: string[]; checked?: Record<string, string>; lang: Lang }) {
  const mark = <svg className="lok_" viewBox="0 0 24 24" role="img" aria-label={word(lang, "langVerified")}><path d="M5 13l5 5L19.500 7" /></svg>;
  return <>{sortLangs(langs).map((l, i) => { const n = languageName(l, lang); return <Fragment key={l}>{i ? ", " : ""}{checked?.[l] ? <span className="lok">{i ? n : cap(n)} {mark}</span> : i ? n : cap(n)}</Fragment>; })}</>;
}

/* ---------- small shared pieces ---------- */
export function Rating({ value, reviews, lang }: { value: number; reviews: number; lang: Lang }) {
  // One five-star review says little, so the number appears from five reviews.
  if (reviews < 5) return null;
  const s = value.toFixed(1).replace(".", lang === "en" ? "." : ",");
  return <span className="rtg_" role="img" aria-label={word(lang, "ratingIs", s)}><Icon n="star" />{s}</span>;
}
/** The plain tick of the cards. */
export const Tick = () => { const { w } = useWords(); return <svg className="fv_" viewBox="0 0 24 24" role="img" aria-label={w("guideVerified")}><circle cx="12" cy="12" r="10" /><path d="M7.500 12.500l3 3 6-6.500" /></svg>; };
export const Verified = () => {
  const { w } = useWords();
  return <svg className="pv" viewBox="0 0 24 24" role="img" aria-label={w("guideVerified")}><path d="M12 2.500l2.400 2 3.100-.3 1.200 2.900 2.700 1.600-.7 3.100.7 3.100-2.700 1.600-1.200 2.900-3.100-.3-2.400 2-2.400-2-3.100.3-1.200-2.900-2.700-1.600.7-3.100-.7-3.100 2.700-1.600 1.200-2.900 3.100.3zM8.500 12l2.500 2.500 4.500-5" /></svg>;
};
/** A photo, or the first letter when there is none. */
export function Pic({ src, name, className, lazy }: { src: string | null | undefined; name: string; className?: string; lazy?: boolean }) {
  // A photo that is gone from the storage gives way to the letter, not to the browser's broken picture.
  const [lost, setLost] = useState("");
  return src && lost !== src ? <img src={src} alt="" className={className} loading={lazy ? "lazy" : undefined} onError={() => setLost(src)} ref={(el) => { if (el?.complete && !el.naturalWidth && !lazy) setLost(src); }} /> : <span className={`hm-letter ${className ?? ""}`} aria-hidden="true">{name.trim()[0]?.toUpperCase()}</span>;
}
export const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
export const smooth = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
