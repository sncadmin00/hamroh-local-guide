import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useI18n, type Lang } from "@/lib/i18n";
import type { PublicDiary } from "@/lib/public-diary.functions";
import { dayName } from "./cabinet-parts";
import { CITY, type L } from "./shared";
import { send, site } from "./share";
import "./trip.css";
import "./diary.css";

const T = {
  none: { en: "This diary is private", ru: "Этот дневник закрыт", uz: "Bu kundalik yopiq" },
  failed: { en: "The page did not load", ru: "Страница не загрузилась", uz: "Sahifa ochilmadi" },
  again: { en: "Try again", ru: "Попробовать ещё раз", uz: "Qayta urinish" },
  tours: { en: "See the tours", ru: "Посмотреть туры", uz: "Turlarni ko'rish" },
  empty: { en: "The first entry will appear here soon.", ru: "Скоро здесь появится первая запись.", uz: "Tez orada bu yerda birinchi yozuv paydo bo'ladi." },
  day: { en: "Day", ru: "День", uz: "Kun" },
  friends: { en: "Send to friends", ru: "Отправить друзьям", uz: "Do'stlarga yuborish" },
  home: { en: "Local guides of Uzbekistan", ru: "Местные гиды Узбекистана", uz: "O'zbekistonning mahalliy gidlari" },
} satisfies Record<string, L>;

const isDay = (s: string | null | undefined): s is string => /^\d{4}-\d{2}-\d{2}/.test(s ?? "");

/** "3–7 октября 2026" when the trip stays within one month. */
const range = (from: string | null, to: string | null, lang: Lang) => {
  const [a, b] = [from, to].filter(isDay);
  if (!a) return "";
  if (!b || a.slice(0, 10) === b.slice(0, 10)) return `${dayName(a, lang)} ${a.slice(0, 4)}`;
  const last = `${dayName(b, lang)} ${b.slice(0, 4)}`;
  if (a.slice(0, 7) === b.slice(0, 7)) return `${Number(a.slice(8, 10))}–${last}`;
  return `${dayName(a, lang)}${a.slice(0, 4) === b.slice(0, 4) ? "" : ` ${a.slice(0, 4)}`} – ${last}`;
};

/** The city is typed by hand in the app, in any language. */
const cityOf = (typed: string | null) => {
  const s = typed?.trim().toLowerCase();
  return s ? Object.values(CITY).find((c) => Object.values(c.name).some((n) => n.toLowerCase() === s)) : undefined;
};

/** White over a photo, teal on the light parts. */
const Logo = ({ dark }: { dark?: boolean }) => <Link to="/" className="tp-logo">{dark ? <picture><source media="(max-width:800px)" srcSet="/hm/logo-w.svg" /><img src="/hm/logo-t.svg" alt="Hamroh" /></picture> : <img src="/hm/logo-t.svg" alt="Hamroh" />}</Link>;

/** Private or missing diary, or a failed load when `retry` is given. */
export function DiaryClosed({ retry }: { retry?: () => void }) {
  const { lang } = useI18n();
  return (
    <div className="tp">
      <header className="tp-hero no"><Logo /><div><h1>{(retry ? T.failed : T.none)[lang]}</h1>{retry ? <button type="button" className="tp-btn" onClick={retry}>{T.again[lang]}</button> : <Link to="/tours" className="tp-btn">{T.tours[lang]}</Link>}</div></header>
    </div>
  );
}

export function DiaryPage({ diary }: { diary: PublicDiary }) {
  const { lang } = useI18n();
  const [broken, setBroken] = useState(false);
  const city = cityOf(diary.city), cover = broken ? null : diary.cover_url;
  const days = diary.days.filter((d) => d.notes?.trim() || d.photos.length)
    .sort((a, b) => (isDay(a.date) && isDay(b.date) ? a.date.localeCompare(b.date) : 0) || (a.day ?? 0) - (b.day ?? 0));
  const title = diary.title?.trim() || city?.name[lang] || diary.city?.trim() || "Hamroh";
  const where = city?.name[lang] ?? diary.city?.trim();
  return (
    <div className="tp">
      <header className={`tp-hero af${cover ? "" : " bare"}`}>
        <img className="p" src={cover ?? city?.img ?? CITY.samarkand!.img} alt="" ref={(e) => { if (!broken && e?.complete && !e.naturalWidth) setBroken(true); }} onError={() => setBroken(true)} />
        <Logo dark />
        <div><p className="tp-who">{[where && title.includes(where) ? "" : where, range(diary.start_date, diary.end_date, lang)].filter(Boolean).join(", ")}</p><h1>{title}</h1></div>
      </header>
      {days.length ? days.map((d, i) => (
        <section className="dy" key={i}>
          <div><h2>{isDay(d.date) ? dayName(d.date, lang) : `${T.day[lang]} ${d.day ?? i + 1}`}</h2>{d.notes?.trim() ? <p>{d.notes.trim()}</p> : null}</div>
          {d.photos.length ? <div className={`dy-p${d.photos.length % 2 ? " odd" : ""}`}>{d.photos.map((src) => <img key={src} src={src} alt="" loading="lazy" />)}</div> : null}
        </section>
      )) : <section className="dy"><p>{T.empty[lang]}</p></section>}
      <div className="tp-sh"><button type="button" className="tp-btn" onClick={() => void send(lang, { text: title, url: `${site()}/diary/${diary.id}` })}>{T.friends[lang]}</button></div>
      <footer><Logo /><span>{T.home[lang]}</span></footer>
    </div>
  );
}
