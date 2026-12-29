import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueries, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Guide } from "@/data/guides";
import { getGuideFreeDays } from "@/lib/guide-trip.functions";
import { pickTourTitle, useCities, useGuide, useGuideTours } from "@/lib/content-queries";
import { useTravellerPrice } from "@/hooks/useFeeRate";
import { useI18n, type Lang } from "@/lib/i18n";
import { useUsdHint } from "@/hooks/useUsdHint";
import { WEEK, dayName, message } from "./cabinet-parts";
import { Blank, languageName, sentence } from "./detail-shared";
import { CITY, Photo, firstName, fromHint, hours, type L } from "./shared";
import { download, send, site } from "./share";
import "./trip.css";

const T = {
  missing: { en: "Guide not found", ru: "Гид не найден", uz: "Gid topilmadi" },
  guide: { en: "Guide", ru: "Гид", uz: "Gid" },
  pick: { en: "Choose a day", ru: "Выбрать день", uz: "Kun tanlash" },
  qr: { en: "QR code", ru: "QR-код", uz: "QR-kod" },
  tours: { en: "My tours", ru: "Мои туры", uz: "Turlarim" },
  days: { en: "My free days", ru: "Мои свободные дни", uz: "Bo'sh kunlarim" },
  noDays: { en: "No free days in the next two months.", ru: "В ближайшие два месяца свободных дней нет.", uz: "Yaqin ikki oyda bo'sh kun yo'q." },
  failed: { en: "Could not load. Please refresh the page.", ru: "Не удалось загрузить. Обновите страницу.", uz: "Yuklab bo'lmadi. Sahifani yangilang." },
  which: { en: "Which tour?", ru: "Какой тур?", uz: "Qaysi tur?" },
  more: { en: "More days", ru: "Ещё дни", uz: "Yana kunlar" },
  scan: { en: "Point your phone camera here", ru: "Наведите камеру телефона", uz: "Telefon kamerasini tuting" },
  print: { en: "Card for printing", ru: "Карточка для печати", uz: "Chop etish uchun vizitka" },
  share: { en: "Send the link", ru: "Отправить ссылку", uz: "Havolani yuborish" },
  close: { en: "Close", ru: "Закрыть", uz: "Yopish" },
  back: { en: "My tours and free days", ru: "Мои туры и свободные дни", uz: "Turlarim va bo'sh kunlarim" },
  home: { en: "Local guides of Uzbekistan", ru: "Местные гиды Узбекистана", uz: "O'zbekistonning mahalliy gidlari" },
} satisfies Record<string, L>;
const calm = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
const dow = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
const month = (d: string, lang: Lang) => dayName(d, lang).split(" ")[1]!.replace(/^(iy..|...).*$/, "$1");

export function GuideCard({ slug }: { slug: string }) {
  const { lang } = useI18n();
  const { data: guide, isLoading, isError } = useGuide(slug);
  if (isLoading || isError || !guide) return <Blank to="/guides" state={isLoading ? "loading" : isError ? "error" : "missing"} missing={T.missing[lang]} />;
  return <Card key={guide.id} g={guide} slug={slug} lang={lang} />;
}

function Card({ g, slug, lang }: { g: Guide; slug: string; lang: Lang }) {
  const name = firstName(g.name);
  const usd = useUsdHint();
  const { data: cities = [] } = useCities();
  const { data: tours = [] } = useGuideTours(g.dbId);
  const freeFn = useServerFn(getGuideFreeDays);
  const pay = useTravellerPrice();
  const free = useQuery({ queryKey: ["free-days", g.dbId], enabled: !!g.dbId, queryFn: () => freeFn({ data: { guide_id: g.dbId! } }) });
  // Tours with a timetable can be booked only on their own days.
  const slots = useQueries({ queries: tours.map((t) => ({ queryKey: ["tour-open-slots", t.id], queryFn: async () => {
    const r = await fetch(`/api/public/tours/${t.id}/slots`);
    return r.ok ? ((await r.json()) as { slots?: { date: string; start_time: string; duration_minutes: number }[] }).slots ?? [] : [];
  } })) });
  const open = (i: number, d: string) => { const s = slots[i]?.data ?? []; return !s.length || s.some((x) => x.date === d); };
  const [pick, setPick] = useState(""), [all, setAll] = useState(false), [qr, setQr] = useState<{ size: number; d: string } | null>(null), [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), days = useRef<HTMLElement>(null), shown = useRef("");
  const waiting = free.isLoading || slots.some((s) => s.isLoading);
  const list = (free.data ?? []).filter((d) => tours.some((_, i) => open(i, d)));
  const city = cities.find((c) => c.id === g.cityId), place = city ? CITY[city.slug]?.name[lang] ?? city.name : "";
  const line = [T.guide[lang], place].filter(Boolean).join(", "), spoken = sentence(g.languages.map((l) => languageName(l, lang)));
  const url = `${site()}/card/${slug}`;

  // The link «#days» arrives before the days are on the page.
  const ready = !waiting && !!tours.length;
  useEffect(() => { if (ready && window.location.hash === "#days") days.current?.scrollIntoView(); }, [ready]);

  const show = async () => { const { qrSvg } = await import("./cards"); setQr(qrSvg(url)); dialog.current?.showModal(); };
  const print = async () => {
    setBusy(true);
    try { const { printCard } = await import("./cards"); download(await printCard({ name, line: [line, spoken].filter(Boolean).join(". "), back: T.back[lang], photo: g.photo, url }), `hamroh-${slug}.pdf`); }
    catch (e) { toast.error(message(e)); } finally { setBusy(false); }
  };
  return (
    <div className="tp" lang={lang}>
      <header className="tp-hero cd">
        <Photo src={g.photo} name={g.name} className="p" />
        <div className="tp-top"><Link to="/" className="tp-logo"><img src="/hm/logo-w.svg" alt="Hamroh" /></Link><button type="button" className="tp-qr" onClick={() => void show()}>{T.qr[lang]}</button></div>
        <div><h1>{name}</h1><p className="tp-w">{line}{spoken ? <><br />{spoken}</> : null}</p>{tours.length ? <button type="button" className="tp-btn" onClick={() => days.current?.scrollIntoView({ behavior: calm() })}>{T.pick[lang]}</button> : null}</div>
      </header>
      {tours.length ? (
        <>
          <section className="tp-t"><h2>{T.tours[lang]}</h2><div>
            {tours.map((t) => <Link key={t.id} to="/tours/$slug" params={{ slug: t.slug }}><Photo src={t.cover_url} name={pickTourTitle(t, lang)} /><span><b>{pickTourTitle(t, lang)}</b>{[Number(t.duration_hours) > 0 ? hours(Number(t.duration_hours), lang) : "", pay(t.price_from) ? fromHint(pay(t.price_from)!, lang, usd(pay(t.price_from)!)) : ""].filter(Boolean).join(", ")}</span></Link>)}
          </div></section>
          <section className="tp-d" id="days" ref={days} aria-busy={waiting}>
            <h2>{T.days[lang]}</h2>
            {free.isError ? <p role="alert">{T.failed[lang]}</p> : waiting ? null : !list.length ? <p>{T.noDays[lang]}</p> : (
              <>
                <div className="tp-ds">{(all ? list : list.slice(0, 14)).map((d) => <button type="button" key={d} aria-pressed={d === pick} aria-label={dayName(d, lang)} onClick={() => setPick(d === pick ? "" : d)}>{WEEK[lang][dow(d)]}<b>{Number(d.slice(8))}</b>{month(d, lang)}</button>)}</div>
                {!all && list.length > 14 ? <button type="button" className="tp-x" onClick={() => setAll(true)}>{T.more[lang]}</button> : null}
                {pick ? <div className="tp-go" role="status" ref={(e) => { if (e && shown.current !== pick) { shown.current = pick; e.scrollIntoView({ block: "nearest", behavior: calm() }); } }}><h3>{dayName(pick, lang)}. {T.which[lang]}</h3>{tours.map((t, i) => (open(i, pick) ? <Link key={t.id} to="/book/$slug" params={{ slug: t.slug }} search={{ date: pick }}><span>{pickTourTitle(t, lang)}</span><i>›</i></Link> : null))}</div> : null}
              </>
            )}
          </section>
        </>
      ) : null}
      <footer><Link to="/" className="tp-logo"><img src="/hm/logo-t.svg" alt="Hamroh" /></Link><span>{T.home[lang]}</span></footer>
      <dialog ref={dialog} aria-label={T.qr[lang]} onClick={(e) => { if (e.target === dialog.current) dialog.current.close(); }}>
        <h2>{name}</h2><p>{T.scan[lang]}</p>
        {qr ? <svg viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges" role="img" aria-label={T.qr[lang]}><path d={qr.d} /></svg> : null}
        <button type="button" className="tp-btn" disabled={busy} onClick={() => void print()}>{T.print[lang]}</button>
        <button type="button" className="tp-btn ln" onClick={() => void send(lang, { url })}>{T.share[lang]}</button>
        <button type="button" className="tp-x" onClick={() => dialog.current?.close()}>{T.close[lang]}</button>
      </dialog>
    </div>
  );
}
