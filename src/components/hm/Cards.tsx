import { useState, type MouseEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useWishlist } from "@/hooks/useWishlist";
import type { Lang } from "@/lib/i18n";
import { useShareTour } from "@/components/home/ShareTour";
import { cap, count, hm, Icon, languageName, list, money, Pic, shortDate, sortLangs, Tick, useWords, word } from "./base";
import { GuideVoice } from "./voices";
import { weekOf, type GuideItem, type Tour } from "./catalog";
import { useCabWords } from "./cab-words";
import { askFolder } from "./folder-ask";

export type Wish = ReturnType<typeof useWishlist>;
/** Real links, so they can be copied or opened in a new tab; a plain click opens the window over the page. */
export const soft = (f: () => void) => (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); f(); };

export function Heart({ wish, type, id, name, city, text }: { wish: Wish; type: "tour" | "guide" | "place"; id: string; name: string; city: string; /** A wide button with these words, off and on, instead of the round one. */ text?: [string, string] }) {
  const { w } = useWords();
  const { c } = useCabWords();
  const on = wish.isWishlisted(type, id);
  const failed = () => void toast.error(w("notSent"));
  const press = () => {
    if (!wish.ready) return;
    if (!on) return wish.userId ? askFolder({ step: "save", thing: { type, id, name, city } }) : void wish.save(type, id, null);
    const from = wish.items.find((i) => i.type === type && i.id === id)?.collectionId ?? null;
    // The folder may be gone by the time the card is taken back: then it returns without one.
    const back = () => void wish.save(type, id, from).catch(() => wish.save(type, id, null)).catch(failed);
    wish.remove(type, id).then(() => toast(c("unsaved"), { action: { label: c("undo"), onClick: back } }), failed);
  };
  if (text) return <button type="button" className={`bt fvb ${on ? "s" : ""}`} aria-pressed={on} onClick={press}><Icon n="hrt" />{text[on ? 1 : 0]}</button>;
  return <button type="button" className="pls hrt" aria-pressed={on} aria-label={`${w(on ? "unsave" : "save")}: ${name}`} onClick={press}><Icon n="hrt" /></button>;
}

export const priceText = (t: Tour, lang: Lang) => (t.price.from <= 0 ? "" : t.price.fixed ? money(t.price.from, lang) : word(lang, "onlyFrom", money(t.price.from, lang)));
export const placeHours = (t: { city: string; hours: number }, lang: Lang) => [t.city, t.hours > 0 ? count(t.hours, "hour", lang) : ""].filter(Boolean).join(", ");
export const startsAt = (t: Tour, lang: Lang) => (t.free?.times.length ? word(lang, "startsAt", list(t.free.times.map(hm), lang)) : "");

/** `pick`: straight to choosing the day. */
export type Open = (to: { tour?: Tour; guide?: { slug: string }; day?: string; time?: string; pick?: boolean }) => void;

const OWN: Record<string, string> = { Russian: "Русский", English: "English", Uzbek: "Özbekça", German: "Deutsch", French: "Français", Spanish: "Español", Italian: "Italiano", Korean: "한국어", Japanese: "日本語", Chinese: "中文", Turkish: "Türkçe", Arabic: "العربية" };
const score = (n: number, lang: Lang) => n.toFixed(1).replace(".", lang === "en" ? "." : ",");
const WEEK2: Record<Lang, string[]> = { ru: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"], uz: ["Du", "Se", "Ço", "Pa", "Ju", "Şa", "Ya"], en: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] };

/** `days`: free trip days, shown as buttons instead of the week. */
export function TourCard({ tour: t, days, wish, open }: { tour: Tour; days?: string[] | null; wish: Wish; open: Open }) {
  const { lang, w } = useWords();
  const share = useShareTour(t.row, t.row.guides ?? null);
  const go = soft(() => open({ tour: t })), who = soft(() => open({ guide: t.guide })), face = `/guides/${t.guide.slug}`;
  const week = weekOf(t), times = t.free?.times ?? [], langs = sortLangs(t.langs).map((l) => OWN[l] ?? cap(languageName(l, lang)));
  const chip = (day: string, time: string | undefined, text: string) => (
    <button key={day + (time ?? "")} type="button" aria-label={w("freeAt", [shortDate(day, lang), time && hm(time)].filter(Boolean).join(", "))} onClick={() => open({ tour: t, day, time, pick: true })}>{text}</button>
  );
  const at = (d: string) => t.free?.days[d] ?? [], price = priceText(t, lang), from = money(t.price.from, lang), around = price.split(from);
  return (
    <article className="fT">
      <a className="hit" href={`/tours/${t.slug}`} aria-label={[t.name, t.city].filter(Boolean).join(", ")} onClick={go} />
      <div className="fTg">
        <a className="av" href={face} aria-label={w("guideIs", t.guide.name)} onClick={who}><Pic src={t.guide.photo} name={t.guide.name} lazy /></a>
        <GuideVoice id={t.guide.id} name={t.guide.name} kind="dot" />
        <a className="nm" href={face} tabIndex={-1} aria-hidden="true" onClick={who}><b>{t.guide.name}{t.guide.verified ? <Tick /> : null}</b><small>{t.guide.reviews < 5 ? w("newGuide") : <><i className="st_g">★</i><b>{score(t.guide.rating, lang)}</b> · {count(t.guide.reviews, "review", lang)}</>}</small></a>
        <button type="button" className="sb" aria-label={`${w("share")}: ${t.name}`} {...share}><Icon n="shr" /></button>
        <Heart wish={wish} type="tour" id={t.id} name={t.name} city={t.city} />
      </div>
      <h3>{t.name}</h3>
      <div className={`fTw ${t.points.length ? "" : "o_"}`}><Pic src={t.cover} name={t.name} lazy />{t.points.length ? <ul>{t.points.map((x) => <li key={x}>{x}</li>)}</ul> : null}</div>
      <div className="fTf">
        {t.hours > 0 ? <span><Icon n="clk" />{count(t.hours, "hour", lang)}</span> : null}
        {langs.length ? <span><Icon n="lng" />{langs.slice(0, 2).join(", ")}{langs.length > 2 ? ` +${langs.length - 2}` : ""}</span> : null}
        {t.most ? <span><Icon n="ppl" />{cap(w("upTo", count(t.most, "guest", lang)))}</span> : null}
        {t.city ? <span><Icon n="pin" />{t.city}</span> : null}
        {t.included.length ? <span className="z"><Icon n="ok" /><u>{t.included.join(", ")}</u></span> : null}
      </div>
      {days?.length ? (
        <div className="fTp">
          {days.length === 1 && at(days[0]!).length ? at(days[0]!).slice(0, 3).map((h, i) => chip(days[0]!, h, i ? hm(h) : `${shortDate(days[0]!, lang)}, ${hm(h)}`))
            : days.slice(0, 3).map((d) => chip(d, at(d)[0], shortDate(d, lang)))}
          {days.length > 3 ? <i>{w("nMore", days.length - 3)}</i> : null}
        </div>
      ) : week ? (
        <div className="fTd">
          <div role="img" aria-label={w("weekDays", WEEK2[lang].filter((_, i) => week[i]).join(", "))}>{WEEK2[lang].map((d, i) => <i key={d} className={week[i] ? "y" : undefined}>{d}</i>)}</div>
          <p>{(times.length > 3 ? times.slice(0, 2) : times).map((x) => <span key={x}>{hm(x)}</span>)}{times.length > 3 ? <span>+{times.length - 2}</span> : null}</p>
        </div>
      ) : null}
      <div className="fTb"><b>{around[0] ? <small>{around[0]}</small> : null}{price ? from : ""}{around[1] ? <small>{around[1]}</small> : null}</b><button type="button" aria-label={`${w("book")}: ${t.name}`} onClick={() => open({ tour: t, pick: true })}>{w("book")}</button></div>
    </article>
  );
}

/** Photo, name, city and rating. Nothing else. */
export function GuideCard({ guide: g, open }: { guide: GuideItem; open: Open }) {
  const { lang, w } = useWords();
  return (
    <article className="fG">
      <a className="hit" href={`/guides/${g.slug}`} aria-label={[g.name, w("guide").toLowerCase(), g.city].filter(Boolean).join(", ")} onClick={soft(() => open({ guide: g }))} />
      <Pic src={g.photo} name={g.name} lazy />
      <div><h3>{g.name}{g.verified ? <Tick /> : null}</h3><p><span>{g.city}</span><span>{g.reviews < 5 ? w("isNew") : <><i className="st_g">★</i><b>{score(g.rating, lang)}</b></>}</span></p></div>
    </article>
  );
}

/** The small tour of the sideways rows. With `day` it opens on that day. */
export function MiniTour({ tour: t, day, note, open }: { tour: Tour; day?: string; note?: string; open: Open }) {
  const { lang } = useWords();
  const time = day ? t.free?.days[day]?.[0] : undefined;
  return (
    <article className="fS">
      <a className="hit" href={`/tours/${t.slug}`} aria-label={[t.name, t.city].filter(Boolean).join(", ")} onClick={soft(() => open({ tour: t, day, time }))} />
      <Pic src={t.cover} name={t.name} lazy />
      <div><h3>{t.name}</h3><p>{note ?? t.city}</p><b>{priceText(t, lang)}</b></div>
    </article>
  );
}
export const Row = ({ title, children }: { title: string; children: ReactNode[] }) => (children.length ? <section className="fR"><h2>{title}</h2><div>{children}</div></section> : null);

/** "Рекомендуем" with a menu of orders. */
export function Order<T extends string>({ value, options, change, short }: { short?: boolean; value: T; options: [T, string][]; change: (v: T) => void }) {
  const { w } = useWords();
  const [open, setOpen] = useState(false);
  const name = options.find((o) => o[0] === value)![1];
  return (
    <div className="nO" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); (e.currentTarget.firstElementChild as HTMLElement).focus(); } }}>
      <button type="button" className={`${short ? "ic" : ""} ${value ? "on" : ""}`} aria-haspopup="true" aria-expanded={open} aria-label={w("orderIs", name)} onClick={() => setOpen(!open)}><Icon n="ord" />{short ? null : name}</button>
      {open ? (
        <div className="nOm" role="group" aria-label={w("order")}>
          {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={(e) => { change(v); setOpen(false); (e.currentTarget.closest(".nO")!.firstElementChild as HTMLElement).focus({ preventScroll: true }); }}>{text}{v === value ? <Icon n="ok" /> : null}</button>)}
        </div>
      ) : null}
    </div>
  );
}
