import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import { sum } from "@/lib/money";

export type L = Record<Lang, string>;

const VERIFIED: L = { en: "We checked every guide ourselves", ru: "Каждого гида мы проверили сами", uz: "Har bir hamrohni o'zimiz tekshirdik" };

const CHECKS: L[] = [
  { en: "Identity confirmed", ru: "Личность подтверждена", uz: "Shaxsi tasdiqlangan" },
  { en: "Guide certificate checked in the registry", ru: "Сертификат гида проверен по реестру", uz: "Gid sertifikati reyestr bo'yicha tekshirilgan" },
  { en: "Trial tour taken together with us", ru: "Пробный тур пройден вместе с нами", uz: "Sinov turi biz bilan birga o'tkazilgan" },
];

// City names per language. `go` is the feed heading. New cities fall back to the DB name.
export const CITY: Record<string, { name: L; go: L; img: string; d: string; m: string }> = {
  samarkand: {
    name: { en: "Samarkand", ru: "Самарканд", uz: "Samarqand" },
    go: { en: "Where to go in Samarkand", ru: "Куда пойти в Самарканде", uz: "Samarqandda qayerga borish" },
    img: "/hm/gb/regday.webp", d: "50% 50%", m: "50% 50%",
  },
  bukhara: {
    name: { en: "Bukhara", ru: "Бухара", uz: "Buxoro" },
    go: { en: "Where to go in Bukhara", ru: "Куда пойти в Бухаре", uz: "Buxoroda qayerga borish" },
    img: "/hm/gb/kalyan.webp", d: "50% 50%", m: "50% 50%",
  },
  tashkent: {
    name: { en: "Tashkent", ru: "Ташкент", uz: "Toshkent" },
    go: { en: "Where to go in Tashkent", ru: "Куда пойти в Ташкенте", uz: "Toshkentda qayerga borish" },
    img: "/hm/gb/minor.webp", d: "50% 50%", m: "50% 50%",
  },
};

export const hours = (n: number, lang: Lang) => `${n} ${lang === "ru" ? "ч" : lang === "uz" ? "soat" : "h"}`;
export const from = (n: number, lang: Lang) => (lang === "ru" ? `от ${sum(n, lang)}` : lang === "uz" ? `${sum(n, lang)}dan` : `from ${sum(n, lang)}`);
/** "от 1 200 000 сум (≈ $99)": the hint is empty for locals. */
export const fromHint = (n: number, lang: Lang, hint: string) => from(n, lang) + (hint ? ` (${hint})` : "");
export const plain = (md: string) =>
  md.replace(/[#*_>`]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
export const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;

export function Photo({ src, name, className }: { src: string | null | undefined; name: string; className?: string }) {
  const [bad, setBad] = useState(false);
  // Some rows hold a bare storage path instead of a URL: show the initial, not a broken image.
  const ok = !!src && !bad && /^(https?:|\/|data:image\/(?!svg))/.test(src);
  return ok ? (
    <img src={src} alt="" loading="lazy" className={className} onError={() => setBad(true)} />
  ) : (
    <span className={`hh-mono ${className ?? ""}`} aria-hidden="true">{firstName(name).charAt(0).toUpperCase()}</span>
  );
}

export function Verified({ lang, label }: { lang: Lang; label?: string }) {
  return (
    <details className="hh-ver">
      <summary>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="m7 12.4 3.4 3.4L17 9" /></svg>
        {label ?? VERIFIED[lang]}
      </summary>
      <ul>{CHECKS.map((c) => <li key={c.en}>{c[lang]}</li>)}</ul>
    </details>
  );
}

