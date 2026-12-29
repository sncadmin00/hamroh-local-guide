import { useState, type MouseEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useWishlist } from "@/hooks/useWishlist";
import type { Lang } from "@/lib/i18n";
import { cap, count, dayTitle, hm, Icon, languagesShort, list, money, Pic, Rating, shortDate, useWords, Verified, word } from "./base";
import { GuideVoice } from "./voices";
import { nearestDay, type GuideItem, type Tour } from "./catalog";
import { useCabWords } from "./cab-words";
import { askFolder } from "./folder-ask";
import { useStore } from "./store";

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

export type Open = (to: { tour?: Tour; guide?: { slug: string }; day?: string; time?: string }) => void;

/** `days`: free trip days, shown as buttons instead of the usual start times. */
export function TourCard({ tour: t, right, days, wish, open }: { tour: Tour; right: boolean; days?: string[] | null; wish: Wish; open: Open }) {
  const { lang, w } = useWords();
  const { tourOrder } = useStore();
  const near = tourOrder === "d" ? nearestDay(t) : null, times = startsAt(t, lang);
  const chip = (day: string, time: string | undefined, text: string) => (
    <button key={day + (time ?? "")} type="button" aria-label={w("freeAt", [shortDate(day, lang), time && hm(time)].filter(Boolean).join(", "))} onClick={() => open({ tour: t, day, time })}>{text}</button>
  );
  const at = (d: string) => t.free?.days[d] ?? [];
  return (
    <article className={`nT ${right ? "r" : ""}`}>
      <div>
        <a className="hit" href={`/tours/${t.slug}`} aria-label={[t.name, t.city].filter(Boolean).join(", ")} onClick={soft(() => open({ tour: t, day: days?.[0] }))} />
        <Pic className="im" src={t.cover} name={t.name} lazy />
        <Heart wish={wish} type="tour" id={t.id} name={t.name} city={t.city} />
        {t.guide.slug ? <a className="fa" href={`/guides/${t.guide.slug}`} aria-label={w("guideIs", t.guide.name)} onClick={soft(() => open({ guide: t.guide }))}><Pic src={t.guide.photo} name={t.guide.name} lazy /></a> : null}
        <span className="tg_">{tourOrder === "s" && t.bookings ? count(t.bookings, "booking", lang) : t.reviews >= 5 ? <Rating value={t.rating} reviews={t.reviews} lang={lang} /> : w("isNew")}</span>
        <h3>{t.name}</h3>
        <div className="f"><p>{placeHours(t, lang)}</p><b>{priceText(t, lang)}</b></div>
        {days?.length ? (
          <div className="fp">
            {days.length === 1 && at(days[0]!).length
              ? at(days[0]!).slice(0, 3).map((h, i) => chip(days[0]!, h, i ? hm(h) : `${shortDate(days[0]!, lang)}, ${hm(h)}`))
              : days.slice(0, 3).map((d) => chip(d, at(d)[0], shortDate(d, lang)))}
            {days.length > 3 ? <i>{w("nMore", days.length - 3)}</i> : null}
          </div>
        ) : near ? <p className="tms_">{`${cap(dayTitle(near.day, lang))}, ${hm(near.time)}`}</p> : times ? <p className="tms_">{times}</p> : null}
      </div>
    </article>
  );
}

export function GuideCard({ guide: g, wish, open }: { guide: GuideItem; wish: Wish; open: Open }) {
  const { lang, w } = useWords();
  return (
    <article className="nG">
      <a className="hit" href={`/guides/${g.slug}`} aria-label={[g.name, w("guide").toLowerCase(), g.city].filter(Boolean).join(", ")} onClick={soft(() => open({ guide: g }))} />
      <div className="to"><Pic src={g.photo} name={g.name} lazy /></div>
      <Heart wish={wish} type="guide" id={g.id} name={g.name} city={g.city} />
      <GuideVoice id={g.id} name={g.name} kind="dot" />
      <div className="bo">
        <h3>{g.name}{g.verified ? <Verified /> : null}</h3>
        <small>{g.city}</small><small>{languagesShort(g.langs, lang)}</small>
        {g.reviews >= 5 || g.done ? <small className="gst_"><Rating value={g.rating} reviews={g.reviews} lang={lang} />{g.done ? count(g.done, "tour", lang) : ""}</small> : null}
      </div>
    </article>
  );
}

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
export const More = ({ href, text, n, guides, go }: { href: string; text: string; n: number; guides?: boolean; go: () => void }): ReactNode => (
  <a className={`nTa ${guides ? "g_" : ""}`} href={href} onClick={soft(go)}><i><Icon n="go" /></i><b>{text}</b><small>{n}</small></a>
);
