import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, languagesLong, Pic, useWords } from "./base";
import { placeHours, priceText, soft, type Open } from "./Cards";
import { bookWord } from "./book-words";
import type { Catalog, GuideItem, Tour } from "./catalog";
import { say } from "./guidebook";
import { CabLink } from "./cab";
import { Over } from "./Header";
import { useLayer } from "./layers";
import { Mic } from "./dictate";
import { askedFor, useStore } from "./store";

const flat = (s: string) => s.toLowerCase().replaceAll("ё", "е").replace(/[ʻʼ'’‘`]/g, "").replaceAll("ö", "o").replaceAll("ğ", "g").replaceAll("ş", "sh").replaceAll("ç", "ch");
/** Whole-word start, and Russian endings do not get in the way: "бухаре" finds "Бухара". */
const hits = (word: string, ask: string) => word.startsWith(ask) || (ask.length > 4 && word.length > 3 && word.startsWith(ask.slice(0, -1)));
const words = (s: string) => flat(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const fits = (text: string, ask: string[]) => { const ws = words(text); return ask.every((a) => ws.some((x) => hits(x, a))); };
function Marked({ text, ask }: { text: string; ask: string[] }): ReactNode {
  return text.split(/([^\p{L}\p{N}]+)/u).map((p, i) => (p && ask.some((a) => hits(flat(p), a)) ? <mark key={i}>{p}</mark> : p));
}

const all = (t: Tour) => [t.name, t.hook, t.row.title, t.row.title_ru, t.row.title_en, t.row.title_uz, t.city, t.citySlug, t.row.cities?.name, t.guide.name, ...t.cats.map((c) => c.name)].join(" ");

export function Search({ catalog, cities, start, close, open }: { catalog: Catalog; cities: (pick: (id: string) => void) => ReactNode; start?: string; close: () => void; open: Open }) {
  const { lang, w } = useWords();
  const { asked } = useStore();
  const [q, setQ] = useState(start ?? "");
  const [hears, setHears] = useState(false);
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  useLayer(true, close, box, true);

  const ask = words(q);
  const tours = ask.length ? catalog.tours.filter((t) => fits(all(t), ask)) : [];
  const lead = new Set(tours.map((t) => t.guide.id));
  const guides = ask.length ? catalog.guides.filter((g) => lead.has(g.id) || fits([g.full, g.city, g.citySlug, languagesLong(g.langs, lang), g.langs.join(" ")].join(" "), ask)) : [];
  const places = ask.length ? catalog.places.filter((p) => fits([...Object.values(p.name_i18n ?? {}), ...Object.values(p.title_i18n ?? {}), p.name, p.city, p.citySlug].join(" "), ask)) : [];
  const leave = (f: () => void) => soft(() => { askedFor(q); f(); });
  const tour = (t: Tour) => <a key={t.id} className="li" href={`/tours/${t.slug}`} onClick={leave(() => open({ tour: t }))}><Pic src={t.cover} name={t.name} /><span><b><Marked text={t.name} ask={ask} /></b><small>{placeHours(t, lang)}</small></span>{priceText(t, lang) ? <em>{priceText(t, lang)}</em> : null}</a>;
  const guide = (g: GuideItem) => <a key={g.id} className="li" href={`/guides/${g.slug}`} onClick={leave(() => open({ guide: g }))}><Pic className="o" src={g.photo} name={g.name} /><span><b><Marked text={g.name} ask={ask} /></b><small>{[g.city, languagesLong(g.langs, lang)].filter(Boolean).join(", ")}</small></span></a>;
  return (
    <Over>
      <div id="sr" data-hm-modal role="dialog" aria-modal="true" aria-label={w("search")} ref={box}>
        <form id="srf" role="search" onSubmit={(e) => { e.preventDefault(); askedFor(q); input.current?.blur(); }}>
          <div>
            <i><Icon n="find" /></i>
            <input id="sq" ref={input} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" maxLength={120} enterKeyHint="search" placeholder={w("searchHint")} aria-label={w("searchHint")} />
            {q && !hears ? <button type="button" className="hm-wipe" aria-label={w("clear")} onClick={() => { setQ(""); input.current?.focus(); }}><Icon n="x" /></button> : <Mic text={() => ""} set={setQ} live={setHears} done={(v) => { setQ(v); askedFor(v); }} />}
          </div>
          <button type="button" aria-label={w("closeSearch")} onClick={close}><Icon n="x" /></button>
        </form>
        <div id="srb">
          {!ask.length ? (
            <>
              {asked.map((x) => <button key={x} type="button" className="li ps" onClick={() => setQ(x)}><Icon n="clk" /><span><b>{x}</b></span></button>)}
              {cities(() => close())}
            </>
          ) : tours.length || guides.length || places.length ? (
            <div aria-live="polite">
              {tours.length ? <><h2>{w("tours")}</h2>{tours.map(tour)}</> : null}
              {guides.length ? <><h2>{w("guides")}</h2>{guides.map(guide)}</> : null}
              {places.length ? <><h2>{bookWord(lang, "places")}</h2>{places.map((p) => <CabLink key={p.id} className="li" to={{ page: "book", b: `place.${p.slug}` }} onClick={() => askedFor(q)}><Pic src={p.photo_url} name={p.label} /><span><b><Marked text={p.label} ask={ask} /></b><small>{[say(p.title_i18n, lang), p.city].filter(Boolean).join(", ")}</small></span></CabLink>)}</> : null}
            </div>
          ) : catalog.loading || catalog.placesLoading ? <p className="n0" aria-busy="true" aria-label={w("loading")} />
          : catalog.failed ? <div className="n0"><p role="alert">{w("loadError")}</p><button type="button" className="nB" onClick={catalog.retry}>{w("retry")}</button></div> : (
            <div className="n0"><p aria-live="polite">{w("nothing")}</p><CabLink className="nB" to={{ page: "ai", f: q.trim() }} onClick={() => askedFor(q)}>{w("askAi")}</CabLink></div>
          )}
        </div>
      </div>
    </Over>
  );
}
