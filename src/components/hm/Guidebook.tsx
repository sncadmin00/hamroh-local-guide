import { Title, useTitle } from "./title";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { useWishlist } from "@/hooks/useWishlist";
import { cap, Icon, longDate, Obj, ofTotal, Pic, smooth, useWords } from "./base";
import { bookWord as t } from "./book-words";
import { CabContext, CabLink, cabPath, loginFor, type OpenCab } from "./cab";
import { Heart, MiniTour, placeHours, priceText, Row, soft, type Open } from "./Cards";
import type { Tour } from "./catalog";
import { GuideMap, kept } from "./GuideMap";
import { keepVisit, say, takeVisit, useArticle, useArticles, useGuidebook, useVisits, type Block, type BookCity, type Fact, type Guidebook as Book, type PlaceItem, type Question, type Story } from "./guidebook";
import { Over } from "./Header";
import type { HomeData } from "./Home";
import { useLayer } from "./layers";

const at = (pos: string | null | undefined) => (pos ? { objectPosition: pos } : undefined);
/** A long number is set smaller. */
const long = (s: string) => (s.length > 9 ? "l" : undefined);

/** The guidebook over the home page. `at` is what is open inside: `city.samarkand`, `story.tigr`, `fact.f9` or `place.siab`; `places` is the list of all places. */
export function Guidebook({ at, data, open, go, back, close, deep }: { at?: string; data: HomeData; open: Open; go: OpenCab; back: () => void; close: () => void; deep: boolean }) {
  const { lang, w } = useWords();
  const box = useRef<HTMLElement>(null);
  const listed = at === "places", inside = listed ? undefined : at;
  const home = () => { kept.scroll = 0; kept.places = 0; kept.city = ""; kept.question = ""; close(); };
  useLayer(true, home, box, true);
  const q = useGuidebook(), book = q.data, { catalog } = data;
  const dot = inside?.indexOf(".") ?? -1, kind = inside?.slice(0, dot), key = inside?.slice(dot + 1);

  let card: ReactNode = null, title = t(lang, "title"), wait = false;
  if (listed) { title = t(lang, "places"); wait = catalog.placesLoading; }
  else if (kind === "place") {
    const p = catalog.places.find((x) => x.slug === key);
    wait = catalog.placesLoading;
    if (p) title = p.label;
    if (p) return <PlaceRun slug={p.slug} data={data} open={open} go={go} back={inside || deep ? back : null} home={home} box={box} />;
  } else if (kind === "art") { title = t(lang, "articles"); card = <ArticleCard slug={key!} />; }
  else if (kind && book) {
    const city = kind === "city" && book.cities.find((x) => x.slug === key), story = kind === "story" && book.stories.find((x) => x.slug === key), n = kind === "fact" ? book.facts.findIndex((x) => x.key === key) : -1;
    if (city) { title = say(city.name, lang); card = <CityCard city={city} tours={catalog.tours.filter((x) => x.cityId === city.city_id).slice(0, 3)} open={open} />; }
    else if (story) { title = say(story.title, lang); card = <StoryCard story={story} tours={catalog.tours.filter((x) => story.tour_ids?.includes(x.id))} open={open} />; }
    else if (n >= 0) { title = t(lang, "fact"); card = <Facts facts={book.facts} start={n} />; }
  } else wait = q.isLoading;
  const gone = <div className="tr0 hm-gone"><Obj n="aist" /><p>{q.isError ? w("loadError") : t(lang, "lost")}</p>{q.isError ? <button type="button" className="nB" onClick={() => void q.refetch()}>{w("retry")}</button> : <CabLink className="nB" to={{ page: "book" }} replace>{t(lang, "title")}</CabLink>}</div>;
  // A card opened by its own link leads back to the guidebook.
  const arrow = inside || deep ? <button type="button" className="hm-back" aria-label={w("back")} onClick={back}><Icon n="go" /></button> : null;
  const shut = <Icon n="x" />;
  return (
    <Over>
      <Title text={title} />
      <div id="lay" data-hm-modal onClick={(e) => { if (e.target === e.currentTarget) home(); }}>
        <section key={inside ? "card" : listed ? "places" : "book"} className={`sheet ${inside ? `tv tc_ xpc ${kind === "fact" ? "xpf_" : ""}` : "tr_ xp_"}`} role="dialog" aria-modal="true" aria-label={title} aria-busy={wait} ref={box}>
          {inside ? (
            <>
              <div className="tvh"><div className="tv1">{arrow}<b /><button type="button" className="tvz" aria-label={w("closeHome")} onClick={home}>{shut}</button></div></div>
              <div className="tcw"><div className="scr" key={inside}>{card ?? (wait ? null : gone)}</div></div>
            </>
          ) : (
            <>
              {listed ? (catalog.places.length ? <Places data={data} /> : <div className="scr"><div className="in">{wait ? null : gone}</div></div>) : book ? <Main book={book} data={data} open={open} home={home} /> : <div className="scr"><div className="in">{wait ? null : gone}</div></div>}
              <div className="bar">{arrow ?? <i />}<button type="button" aria-label={w("closeHome")} onClick={home}>{shut}</button></div>
            </>
          )}
        </section>
      </div>
    </Over>
  );
}

function Main({ book, data, open, home }: { book: Book; data: HomeData; open: Open; home: () => void }) {
  const { lang } = useWords();
  const articles = useArticles().data ?? [];
  const scr = useRef<HTMLDivElement>(null), cab = useContext(CabContext);
  useLayoutEffect(() => { scr.current!.scrollTop = kept.scroll; }, []);
  return (
    <div className="scr" ref={scr} onScroll={(e) => { if (e.target === e.currentTarget) kept.scroll = e.currentTarget.scrollTop; }}>
      <div className="in">
        <div className="xph"><h2>{t(lang, "title")}</h2><Obj n="aist" /></div>
        {book.cities.length ? <GuideMap book={book} openCity={(slug) => cab?.open({ page: "book", b: `city.${slug}` })} home={home} /> : null}
        <Mosaic facts={book.facts} />
        {book.questions.length ? <Questions book={book} tours={data.catalog.tours} open={open} scr={scr} /> : null}
        {articles.length ? <div className="xq xpb hm-art"><h3>{t(lang, "articles")}</h3>{articles.map((a) => <CabLink key={a.slug} className="trh" to={{ page: "book", b: `art.${a.slug}` }}><Pic src={a.cover_url} name={say(a.title_i18n, lang) || a.title} lazy /><span><b>{say(a.title_i18n, lang) || a.title}</b></span><Icon n="go" /></CabLink>)}</div> : null}
      </div>
    </div>
  );
}

/* ---------- all places, with the city as a filter ---------- */
function Places({ data: { catalog } }: { data: HomeData }) {
  const { lang, w } = useWords();
  const [city, setCity] = useState(kept.city);
  const pick = (slug: string) => { kept.city = slug; setCity(slug); };
  const scr = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { scr.current!.scrollTop = kept.places; }, []);
  const order = catalog.cities.map((c) => c.slug), rank = (slug: string) => { const i = order.indexOf(slug); return i < 0 ? order.length : i; };
  const sorted = [...catalog.places].sort((a, b) => rank(a.citySlug) - rank(b.citySlug));
  const cities = [...new Map(sorted.filter((p) => p.city).map((p) => [p.citySlug, p.city]))];
  const now = cities.some(([slug]) => slug === city) ? city : "", shown = sorted.filter((p) => !now || p.citySlug === now);
  const wish = useWishlist();
  return (
    <div className="scr" ref={scr} onScroll={(e) => { if (e.target === e.currentTarget) kept.places = e.currentTarget.scrollTop; }}>
      <div className="in">
        <div className="xph"><h2>{t(lang, "places")}</h2><Obj n="astrolyabiya" /></div>
        {cities.length > 1 ? (
          <div className="nK" role="group" aria-label={w("city")}>
            <button type="button" aria-pressed={!now} onClick={() => pick("")}>{w("all")}</button>
            {cities.map(([slug, name]) => <button key={slug} type="button" aria-pressed={slug === now} onClick={() => pick(slug === now ? "" : slug)}>{name}</button>)}
          </div>
        ) : null}
        <div className="fPl">{shown.map((p) => (
          <article key={p.id} className="fPc">
            <CabLink className="hit" to={{ page: "book", b: `place.${p.slug}` }} label={[p.label, p.city].filter(Boolean).join(", ")} onClick={() => { kept.run = shown.map((x) => x.slug); }}>{null}</CabLink>
            <Pic src={p.photo_url} name={p.label} lazy />
            {p.city ? <em>{p.city}</em> : null}
            <Heart wish={wish} type="place" id={p.id} name={p.label} city={p.city} />
            <div><h3>{say(p.title_i18n, lang) || p.label}</h3>{say(p.title_i18n, lang) ? <b>{p.label}</b> : null}</div>
          </article>
        ))}</div>
      </div>
    </div>
  );
}

/* ---------- facts ---------- */
const PAIR = ["", "t", "", "", "n", "", ""], SINGLE = ["n", "", "t"];
function Mosaic({ facts }: { facts: Fact[] }) {
  const { lang } = useWords();
  if (!facts.length) return null;
  const columns = [...new Set(facts.map((f) => f.col))].map((c) => facts.filter((f) => f.col === c));
  let n = 0, g = 0;
  return (
    <div className="xfm" role="group" aria-label={t(lang, "facts")}>
      {columns.map((col) => (
        <div key={col[0]!.key}>{col.map((f) => {
          const big = say(f.big, lang);
          return <CabLink key={f.key} className={col.length > 1 ? PAIR[n++ % 7] : `xb_ ${SINGLE[g++ % 3]}`} to={{ page: "book", b: `fact.${f.key}` }}><b className={long(big)}>{big}</b><span>{say(f.caption, lang)}</span></CabLink>;
        })}</div>
      ))}
    </div>
  );
}

function Facts({ facts, start }: { facts: Fact[]; start: number }) {
  const { lang } = useWords();
  const row = useRef<HTMLDivElement>(null);
  const width = () => (row.current!.firstElementChild as HTMLElement).offsetWidth;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only the fact that was pressed
  useLayoutEffect(() => { row.current!.scrollLeft = start * width(); }, []);
  const next = (i: number) => row.current!.scrollTo({ left: ((i + 1) % facts.length) * width(), behavior: smooth() });
  return (
    <div className="xfp" ref={row}>
      {facts.map((f, i) => {
        const big = say(f.big, lang), source = say(f.source_name, lang);
        return (
          <article key={f.key} className="xfs">
            <div className={`xfn ${long(big) ?? ""}`}><b>{big}</b></div>
            <div className="xfd"><h3>{cap(say(f.caption, lang))}</h3><p>{say(f.text, lang)}</p>
              <footer>{source && f.source_url ? <a target="_blank" rel="noopener noreferrer" href={f.source_url}>{source}</a> : <span>{source}</span>}<button type="button" aria-label={t(lang, "nextFact")} onClick={() => next(i)}><Icon n="go" /></button></footer>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/* ---------- questions ---------- */
function Questions({ book, tours, open, scr }: { book: Book; tours: Tour[]; open: Open; scr: RefObject<HTMLDivElement | null> }) {
  const { lang } = useWords();
  const [on, setOn] = useState(kept.question);
  // Another answer was open: they change at once, and the pressed question stays under the finger.
  const hold = useRef<{ el: HTMLElement; top: number } | null>(null), still = useRef(false);
  useLayoutEffect(() => { const h = hold.current; hold.current = null; if (h && scr.current) scr.current.scrollTop += h.el.getBoundingClientRect().top - h.top; });
  const press = (key: string, el: HTMLElement) => { still.current = !!on && on !== key; hold.current = { el, top: el.getBoundingClientRect().top }; kept.question = on === key ? "" : key; setOn(kept.question); };
  return (
    <div className="xq">
      {book.questions.map((q) => {
        const yes = on === q.key;
        return (
          <section key={q.key} className={yes ? "on" : undefined}>
            <h2><button type="button" aria-expanded={yes} aria-controls={`xq-${q.key}`} onClick={(e) => press(q.key, e.currentTarget)}>{say(q.title, lang)}<i><Icon n="plus" /></i></button></h2>
            <div className="xqb" id={`xq-${q.key}`} inert={!yes} style={still.current ? { transition: "none" } : undefined}><div><div className="xqi xpb"><Answer q={q} book={book} tours={tours} open={open} /></div></div></div>
          </section>
        );
      })}
    </div>
  );
}

function Answer({ q, book, tours, open }: { q: Question; book: Book; tours: Tour[]; open: Open }) {
  const { lang } = useWords();
  const slugs = q.city_slugs ?? [], cities = slugs.flatMap((s) => book.cities.find((c) => c.slug === s) ?? []), rest = slugs.length ? book.cities.filter((c) => !slugs.includes(c.slug)) : [];
  const row = (to: string, name: string, x: { photo: string | null; photo_pos: string | null }, small?: string) => <CabLink key={to} className="trh" to={{ page: "book", b: to }}>{x.photo ? <img loading="lazy" src={x.photo} alt="" style={at(x.photo_pos)} /> : <Pic src={null} name={name} />}<span><b>{name}</b>{small ? <small>{small}</small> : null}</span><Icon n="go" /></CabLink>;
  return (
    <>
      {cities.map((c) => row(`city.${c.slug}`, say(c.name, lang), c, say(c.days, lang)))}
      {(q.story_slugs ?? []).flatMap((s) => book.stories.find((x) => x.slug === s) ?? []).map((s) => row(`story.${s.slug}`, say(s.title, lang), s))}
      <Blocks blocks={q.blocks} />
      {rest.length ? <><h3>{t(lang, "other")}</h3><div className="xqc">{rest.map((c) => <CabLink key={c.slug} to={{ page: "book", b: `city.${c.slug}` }}>{c.photo ? <img loading="lazy" src={c.photo} alt="" style={at(c.photo_pos)} /> : <Pic src={null} name={say(c.name, lang)} />}<b>{say(c.name, lang)}</b></CabLink>)}</div></> : null}
      <Tours tours={tours.filter((x) => q.tour_ids?.includes(x.id))} open={open} />
    </>
  );
}

/* ---------- cards ---------- */
const Top = ({ src, pos }: { src: string | null; pos: string | null }) => (src ? <div className="xpi"><img src={src} alt="" style={at(pos)} /></div> : null);
function Blocks({ blocks, skip }: { blocks: Block[] | null; skip?: string | null }) {
  const { lang } = useWords();
  return <>{(blocks ?? []).map((b, i) => <div key={i}>{b.photo && b.photo !== skip ? <img loading="lazy" src={b.photo} alt="" style={at(b.photo_pos)} /> : null}{say(b.title, lang) ? <h3>{say(b.title, lang)}</h3> : null}<p>{say(b.text, lang)}</p></div>)}</>;
}
function Tours({ tours, open }: { tours: Tour[]; open: Open }) {
  const { lang, w } = useWords();
  if (!tours.length) return null;
  return <><h3>{w("tours")}</h3>{tours.map((x) => <a key={x.id} className="trh" href={`/tours/${x.slug}`} onClick={soft(() => open({ tour: x }))}><Pic src={x.cover} name={x.name} /><span><b>{x.name}</b><small>{placeHours(x, lang)}</small>{priceText(x, lang) ? <small className="xpr">{priceText(x, lang)}</small> : null}</span><Icon n="go" /></a>)}</>;
}
const Credit = ({ text }: { text: string }) => (text ? <p className="cr">{text}</p> : null);

function CityCard({ city: c, tours, open }: { city: BookCity; tours: Tour[]; open: Open }) {
  const { lang } = useWords();
  const days = say(c.days, lang), get = say(c.how_to_get, lang);
  return <><Top src={c.photo} pos={c.photo_pos} /><div className="tci xpb"><h2>{say(c.name, lang)}</h2>{days || get ? <div className="xcw">{days ? <b>{days}</b> : null}{get ? <p>{get}</p> : null}</div> : null}<Blocks blocks={c.blocks} skip={c.photo} /><Tours tours={tours} open={open} /><Credit text={say(c.credit, lang)} /></div></>;
}
function StoryCard({ story: s, tours, open }: { story: Story; tours: Tour[]; open: Open }) {
  const { lang } = useWords();
  return <><Top src={s.photo} pos={s.photo_pos} /><div className="tci xpb"><h2>{say(s.title, lang)}</h2><p>{say(s.text, lang)}</p><Tours tours={tours} open={open} /><Credit text={say(s.credit, lang)} /></div></>;
}
/** An article written by the team: paragraphs in plain text. */
function ArticleCard({ slug }: { slug: string }) {
  const { lang, w } = useWords();
  const [broken, setBroken] = useState(false);
  const q = useArticle(slug), a = q.data, title = a ? say(a.title_i18n, lang) || a.title : "";
  useTitle(title, 2);
  if (q.isPending) return <div className="hm-wait" aria-busy="true" />;
  if (!a) return <div className="tr0 hm-gone"><Obj n="aist" /><p>{q.isError ? w("loadError") : t(lang, "lost")}</p>{q.isError ? <button type="button" className="nB" onClick={() => void q.refetch()}>{w("retry")}</button> : null}</div>;
  const rich = (x: string) => x.split(/\*{1,2}([^*]+)\*{1,2}/).map((y, i) => (i % 2 ? <b key={i}>{y}</b> : y));
  const lines = (say(a.body_i18n, lang) || a.body_md).replace(/^#\s.*\n+/, "").split("\n").filter((l) => l.trim());
  return (
    <>
      {a.cover_url && !broken ? <div className="xpi"><img src={a.cover_url} alt="" onError={() => setBroken(true)} /></div> : null}
      <div className="tci xpb hm-read">
        <h2>{title}</h2>
        {a.published_at ? <small className="nt">{longDate(a.published_at.slice(0, 10), lang)} {a.published_at.slice(0, 4)}</small> : null}
        {lines.map((l, i) => (/^#+\s/.test(l) ? <h3 key={i}>{l.replace(/^#+\s*/, "")}</h3> : <p key={i}>{rich(l)}</p>))}
      </div>
    </>
  );
}
/** The places of the list one after another, like the tours. From a tour or a link: one place. */
function PlaceRun({ slug, data, open, go, back, home, box }: { slug: string; data: HomeData; open: Open; go: OpenCab; back: (() => void) | null; home: () => void; box: RefObject<HTMLElement | null> }) {
  const { lang, w } = useWords();
  const { catalog, user } = data;
  const run = kept.run.includes(slug) ? kept.run : [slug];
  const items = run.map((x) => catalog.places.find((p) => p.slug === x)).filter((x) => x != null);
  const track = useRef<HTMLDivElement>(null), mine = useRef(""), settle = useRef(0);
  const [i, setCur] = useState(Math.max(0, items.findIndex((p) => p.slug === slug)));
  useTitle(items[i]?.label);
  const jump = (n: number, how: ScrollBehavior) => { const el = track.current, slide = el?.children[n] as HTMLElement | undefined; if (el && slide) el.scrollTo({ left: slide.offsetLeft - (el.clientWidth - slide.offsetWidth) / 2, behavior: how }); };
  useLayoutEffect(() => {
    if (slug === mine.current) return;
    const n = Math.max(0, items.findIndex((p) => p.slug === slug));
    setCur(n); jump(n, "auto");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the address changes from outside
  }, [slug]);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  useEffect(() => { const f = () => jump(i, "auto"); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, [i]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { const n = i + (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0); if (n !== i && items[n]) { e.preventDefault(); jump(n, smooth()); } };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  });
  // On narrow screens the arrows sit on the photo, so they go when it scrolls away.
  const stage = useRef<HTMLDivElement>(null), arrows = () => { const el = stage.current; el?.classList.toggle("dn_", (el.querySelector(".tvs.cur .tvc")?.scrollTop ?? 0) > 60); };
  useEffect(arrows, [i]);
  const slid = () => {
    const el = track.current;
    if (!el?.children.length || items.length < 2) return;
    const n = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / ((el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft))));
    if (n !== i) setCur(n);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => { const x = items[n]; if (x && x.slug !== slug) { mine.current = x.slug; go({ page: "book", b: `place.${x.slug}` }, true); } }, 160);
  };
  return (
    <Over>
      <div id="lay" data-hm-modal onClick={(e) => { if (e.target === e.currentTarget) home(); }}>
        <section key="run" className="sheet tv xpr_" role="dialog" aria-modal="true" aria-label={t(lang, "places")} ref={box}>
          <div className="tvh"><div className="tv1">
            {back ? <button type="button" className="tvz hm-back" aria-label={w("back")} onClick={back}><Icon n="go" /></button> : null}
            <b aria-live="polite">{items.length > 1 ? ofTotal(i + 1, items.length, lang) : ""}</b>
            <button type="button" className="tvz" aria-label={w("closeHome")} onClick={home}><Icon n="x" /></button>
          </div></div>
          <div className="tvg" ref={stage} onScrollCapture={arrows}>
            <div className="tvr" tabIndex={-1} ref={track} onScroll={slid}>
              {items.map((p, n) => <article key={p.id} className={`tvs ${n === i ? "cur" : ""}`} inert={n !== i} aria-label={p.label}>{Math.abs(n - i) > 1 ? null : <div className="tvc"><PlaceCard place={p} user={user?.id ?? null} active={n === i} tours={catalog.tours.filter((x) => x.cityId === p.city_id).slice(0, 6)} open={open} /></div>}</article>)}
            </div>
            {i > 0 ? <button type="button" className="tva" aria-label={w("prevCard")} onClick={() => jump(i - 1, smooth())}><Icon n="go" /></button> : null}
            {i < items.length - 1 ? <button type="button" className="tva r" aria-label={w("nextCard")} onClick={() => jump(i + 1, smooth())}><Icon n="go" /></button> : null}
          </div>
        </section>
      </div>
    </Over>
  );
}
function PlaceCard({ place: p, user, active, tours, open }: { place: PlaceItem; user: string | null; active: boolean; tours: Tour[]; open: Open }) {
  const { lang, w } = useWords();
  const wish = useWishlist();
  const { ready, visited, toggle } = useVisits(user);
  const been = visited(p.id), title = say(p.title_i18n, lang), text = say(p.text_i18n, lang), tip = say(p.tip, lang), where = encodeURIComponent([p.name, p.city].filter(Boolean).join(", "));
  const press = () => { if (ready) toggle(p.id, !been).then(() => toast(t(lang, been ? "again" : "noMore")), () => toast.error(w("notSent"))); };
  // Pressed before logging in: the mark is made on return.
  useEffect(() => {
    if (!active || !user || !ready || !takeVisit(p.id) || been) return;
    toggle(p.id, true).then(() => toast(t(lang, "noMore")), () => toast.error(w("notSent")));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the list of visits is known
  }, [user, ready, active]);
  const inner = <><Icon n="ok" />{t(lang, been ? "wasHere" : "been")}</>;
  return (
    <>
      <div className="tvi"><Pic src={p.photo_url} name={p.label} /><Heart wish={wish} type="place" id={p.id} name={p.label} city={p.city} /></div>
      <div className="tvt hm-plc">
        <small>{[p.label, p.city].filter(Boolean).join(", ")}</small>
        <h2>{title || p.label}</h2>
        {text ? <p>{text}</p> : null}
        {tip ? <p className="nt">{tip}</p> : null}
        {user ? <button type="button" className="bt s vd_" aria-pressed={been} onClick={press}>{inner}</button> : <a className="bt s vd_" onClick={() => keepVisit(p.id)} href={loginFor(cabPath({ page: "book", b: `place.${p.slug}` }))}>{inner}</a>}
        <div className="two"><a className="bt s" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${where}`}>{t(lang, "google")}</a><a className="bt s" target="_blank" rel="noopener noreferrer" href={`https://yandex.com/maps/?text=${where}`}>{t(lang, "yandex")}</a></div>
        <Row title={w("toursNear")}>{tours.map((x) => <MiniTour key={x.id} tour={x} open={open} />)}</Row>
        <Credit text={say(p.credit, lang)} />
      </div>
    </>
  );
}
