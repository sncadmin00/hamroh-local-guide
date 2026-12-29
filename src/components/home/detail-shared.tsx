import { useEffect, useState, type ReactNode } from "react";
import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { useI18n, type Lang } from "@/lib/i18n";
import type { L } from "./shared";
import "./home-page.css";
import "./detail.css";

const T = {
  back: { en: "Back", ru: "Назад", uz: "Orqaga" },
  error: { en: "Could not load the page. Please refresh.", ru: "Не удалось загрузить. Обновите страницу.", uz: "Yuklab bo'lmadi. Sahifani yangilang." },
  reviews: { en: "Reviews", ru: "Отзывы", uz: "Sharhlar" },
  outOf: { en: "out of 5", ru: "из 5", uz: "5 dan" },
} satisfies Record<string, L>;

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="hh hd">
      <div className="hh-top"><SiteHeader transparent sticky={false} /></div>
      <main>{children}</main>
      <div className="hh-foot"><SiteFooter /></div>
    </div>
  );
}

/** Returns to where the visitor came from; on a direct visit opens the tour, or the list. */
export function Back({ to, tour }: { to: "/tours" | "/guides"; tour?: string }) {
  const { lang } = useI18n();
  const router = useRouter();
  const can = useCanGoBack();
  const text = `‹ ${T.back[lang]}`;
  return can
    ? <button type="button" className="hd-back" onClick={() => router.history.back()}>{text}</button>
    : tour
      ? <Link to="/tours/$slug" params={{ slug: tour }} className="hd-back">{text}</Link>
      : <Link to={to} className="hd-back">{text}</Link>;
}

/** Loading, load error and "not found" all keep the dark header so the site menu stays readable. */
export function Blank({ to, state, missing }: { to: "/tours" | "/guides"; state: "loading" | "error" | "missing"; missing: string }) {
  const { lang } = useI18n();
  return (
    <Shell>
      <div className="hd-hero" aria-busy={state === "loading"}>
        <div>
          {state === "loading" ? null : (
            <>
              <div className="hd-row"><Back to={to} /></div>
              <h1 role={state === "error" ? "alert" : undefined}>{state === "error" ? T.error[lang] : missing}</h1>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}

export function More({ title, children }: { title: string; children: ReactNode }) {
  return <details className="hd-x"><summary>{title}</summary><div>{children}</div></details>;
}

export type Review = { id: string; rating: number; comment: string; authorName: string; createdAt: string; photoUrls: string[] };

/** Nothing is shown until there is at least one real review. */
export function Reviews({ items, lang }: { items: Review[]; lang: Lang }) {
  if (!items.length) return null;
  return (
    <More title={`${T.reviews[lang]}, ${items.length}`}>
      <ul className="hd-rev">
        {items.map((r) => (
          <li key={r.id}>
            <b>{r.authorName}</b>
            <span className="hh-meta">{`${r.rating} ${T.outOf[lang]}, ${day(r.createdAt, lang)}`}</span>
            {r.comment ? <p>{r.comment}</p> : null}
            {r.photoUrls.length ? (
              <span className="hd-pics">{r.photoUrls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" loading="lazy" /></a>)}</span>
            ) : null}
          </li>
        ))}
      </ul>
    </More>
  );
}

export const UZ_MONTH = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const day = (iso: string, lang: Lang) => {
  const d = new Date(iso);
  return lang === "uz" ? `${d.getDate()} ${UZ_MONTH[d.getMonth()]} ${d.getFullYear()}` : d.toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" });
};

/** Clean paragraphs out of markdown; some rows keep a literal "\n". */
export const paragraphs = (md: string, plain: (s: string) => string) =>
  md.replace(/\\n/g, "\n").split(/\n+/).map((s) => plain(s.replace(/^\s*[-•]\s+/, ""))).filter(Boolean);

/** First sentences up to `max` characters. */
export function opening(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end > 40 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

const LANGUAGES: Record<string, L> = {
  English: { en: "English", ru: "английский", uz: "ingliz" },
  Russian: { en: "Russian", ru: "русский", uz: "rus" },
  Uzbek: { en: "Uzbek", ru: "узбекский", uz: "o'zbek" },
  Tajik: { en: "Tajik", ru: "таджикский", uz: "tojik" },
  French: { en: "French", ru: "французский", uz: "fransuz" },
  German: { en: "German", ru: "немецкий", uz: "nemis" },
  Spanish: { en: "Spanish", ru: "испанский", uz: "ispan" },
  Italian: { en: "Italian", ru: "итальянский", uz: "italyan" },
  Korean: { en: "Korean", ru: "корейский", uz: "koreys" },
  Japanese: { en: "Japanese", ru: "японский", uz: "yapon" },
  Chinese: { en: "Chinese", ru: "китайский", uz: "xitoy" },
  Turkish: { en: "Turkish", ru: "турецкий", uz: "turk" },
  Arabic: { en: "Arabic", ru: "арабский", uz: "arab" },
  Persian: { en: "Persian", ru: "персидский", uz: "fors" },
};
export const languageName = (l: string, lang: Lang) => LANGUAGES[l]?.[lang] ?? l;
export const sentence = (parts: string[]) => {
  const s = parts.join(", ");
  return s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : "";
};

/** True while the element is on screen. */
export function useOnScreen(el: Element | null) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!el) return;
    const o = new IntersectionObserver((e) => setOn(!!e[0]?.isIntersecting), { threshold: 0.3 });
    o.observe(el);
    return () => o.disconnect();
  }, [el]);
  return on;
}
