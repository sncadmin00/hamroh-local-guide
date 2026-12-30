import { toast } from "sonner";
import type { Lang } from "@/lib/i18n";
import { dayName, hm, people, type Booking } from "./cabinet-parts";
import type { L } from "./shared";
import { uzText } from "@/lib/uz-letters";

const COPIED: L = { en: "Copied. Paste it into a chat", ru: "Скопировано. Вставьте в переписку", uz: "Nusxa olindi. Suhbatga joylang" };
const COPY_FAILED: L = { en: "Could not copy", ru: "Не удалось скопировать", uz: "Nusxa olib bölmadi" };

export const site = () => (typeof window === "undefined" ? "https://hamrohim.com" : window.location.origin);

/** Opens the phone's share sheet; on computers without one copies the text. Call it straight from a tap. */
export async function send(lang: Lang, p: { text?: string; url?: string; file?: File | null }) {
  const data: ShareData = { ...(p.text ? { text: p.text } : {}), ...(p.url ? { url: p.url } : {}) };
  const all = [p.text, p.url].filter(Boolean).join("\n");
  try {
    if (navigator.share) {
      // Messengers drop the link when a picture is attached, so it goes inside the text.
      const withFile = p.file ? { text: all, files: [p.file] } : null;
      if (withFile && navigator.canShare?.(withFile)) await navigator.share(withFile);
      else await navigator.share(data);
      return true;
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return false;
  }
  try { await navigator.clipboard.writeText(all); toast.success(COPIED[lang]); return true; }
  catch { toast.error(COPY_FAILED[lang]); return false; }
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** Tourists get texts in the language of their tour. */
export const langOf = (language: string | null | undefined): Lang => (/^(russian|рус|ru)/i.test(language ?? "") ? "ru" : /^(uzbek|o.?zbek|узб|uz)/i.test(language ?? "") ? "uz" : "en");

/** Bookings keep the tour name with its language, "Old city (English)". */
export const plain = (experience: string) => experience.replace(/ \([A-Z][a-z]+\)$/, "");
export const titleOf = (t: { title: string; title_ru?: string | null; title_uz?: string | null; title_en?: string | null } | null | undefined, lang: Lang, fallback = "") => (lang === "uz" && t?.title_uz ? uzText(t.title_uz, [t.title_en]) : t?.[`title_${lang}`]) || t?.title || plain(fallback);

export const mapUrl = (t: { meeting_point: string | null; meeting_lat: number | null; meeting_lng: number | null } | null | undefined) =>
  t?.meeting_lat != null && t.meeting_lng != null ? `https://www.google.com/maps/search/?api=1&query=${t.meeting_lat},${t.meeting_lng}`
    : t?.meeting_point ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.meeting_point)}` : null;

export const inviteText = (b: Booking, lang: Lang) => {
  const when = `${dayName(b.date, lang)}${b.start_time ? `, ${hm(b.start_time)}` : ""}`, name = b.customer_name.trim().split(/\s+/)[0];
  return { ru: `${name}, до встречи ${when}. Всё о нашем туре здесь:`, uz: `${name}, ${when} da körişgunça. Tur haqida hammasi şu yerda:`, en: `${name}, see you on ${when}. Everything about our tour is here:` }[lang];
};
/** For a driver or a restaurant: no price, no tourist name or contacts. */
export const placeText = (b: Booking, lang: Lang) => {
  const t = b.tours, meet = { ru: "Встреча", uz: "Uçraşuv", en: "Meeting point" }[lang];
  return [`${dayName(b.date, lang)}${b.start_time ? `, ${hm(b.start_time)}` : ""}`, people(b.guests, lang), t?.meeting_point ? `${meet}: ${t.meeting_point}` : "", (t && mapUrl(t)) ?? ""].filter(Boolean).join("\n");
};
