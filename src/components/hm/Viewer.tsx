import { useTitle } from "./title";
import { meetingPlace } from "@/lib/meeting-place";
import { useFeeRate } from "@/hooks/useFeeRate";
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { pickTourDescriptionMd, pickTourIncluded, pickTourNotIncluded, useCategories, useGuide, useTour } from "@/lib/content-queries";
import { listGuideReviews, listTourReviews } from "@/lib/reviews.functions";
import { useWishlist } from "@/hooks/useWishlist";
import { useDetectedLocation } from "@/hooks/useDetectedLocation";
import { paragraphs } from "@/components/home/detail-shared";
import { plain } from "@/components/home/shared";
import { mapUrl } from "@/components/home/share";
import { MeetMap } from "@/components/home/MeetMap";
import { useShareTour } from "@/components/home/ShareTour";
import { addDays, categoryName, cap, cityName, count, dayChip, daysLeft, first, hm, Icon, languageName, languagesLong, money, ofTotal, Pic, range, Rating, shortDate, smooth, sortLangs, todayIso, Tongues, useWords, Verified } from "./base";
import { Heart, MiniTour, Row, placeHours, priceText, soft, startsAt, type Open, type Wish } from "./Cards";
import { BookWin } from "./BookWin";
import { CabContext, loginFor } from "./cab";
import { defaultLang, freeDays, guideMatches, inTrip, makeTour, matches, NO_FILTER, orderGuides, orderTours, priceFor, similarTours, tripHasTours, type Filter, type GuideItem, type Tour } from "./catalog";
import { GuideVoice } from "./voices";
import { NearTour } from "./Near";
import { Over } from "./Header";
import type { HomeData } from "./Home";
import { useLayer } from "./layers";
import { get, sawIt, set, useStore, type GuideOrder, type TourOrder } from "./store";
import { AHEAD, dayMark, Month, monthsAhead } from "./Trip";
import type { Word } from "./words";

export type View = { kind: "tour" | "guide"; slug?: string; list?: boolean; day?: string; time?: string; guests?: number; tongue?: string; ask?: boolean; pick?: boolean; filter?: { city?: string; category?: string; lang?: string } };
type Panel = "" | "order" | "city" | "category" | "day" | "lang" | "price" | "length";

const tourOrders: [TourOrder, Word][] = [["", "recommended"], ["r", "bestRating"], ["s", "mostBooked"], ["d", "nearestDate"], ["p", "cheapest"]];
const guideOrders: [GuideOrder, Word][] = [["", "recommended"], ["r", "bestRating"], ["s", "moreTours"]];

export function Viewer({ data, view, open, swap, showList, close, back }: {
  data: HomeData; view: View; open: Open;
  /** Another card came to the middle: the address follows it. */
  swap: (slug: string) => void; showList: () => void; close: () => void;
  /** Opened from another window: one step back, and no more suggestions. */
  back: (() => void) | null;
}) {
  const { lang, w } = useWords();
  const s = useStore();
  const { catalog } = data;
  const guides = view.kind === "guide";
  const wish = useWishlist();
  const categories = useCategories();
  const box = useRef<HTMLElement>(null), track = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  useLayer(true, close, box, true);

  /* ---------- what is in the window ---------- */
  const [filter, setFilter] = useState<Filter>(() => ({ ...NO_FILTER, cities: s.cities, category: s.category, day: s.when.a ?? "", to: s.when.b ?? "", lang: view.filter?.lang ?? "" }));
  const [trip, setTrip] = useState(() => !s.all && Object.keys(s.plan).length > 0);
  const change = (patch: Partial<Filter>) => { setFilter((f) => ({ ...f, ...patch })); if ("cities" in patch || "day" in patch) setTrip(false); setPanel(""); };
  // Links like /tours?city=samarkand name the city, the catalogue knows its id only after loading.
  const asked = useRef(view.filter);
  useEffect(() => {
    const a = asked.current;
    if (!a || !catalog.cities.length) return;
    asked.current = undefined;
    const city = catalog.cities.find((c) => c.slug === a.city || c.name === a.city);
    if (a.city || a.category || a.lang) { setTrip(false); setFilter({ ...NO_FILTER, cities: city ? [city.id] : [], category: a.category ?? "", lang: a.lang ?? "" }); }
  }, [catalog.cities]);

  const tourBySlug = useMemo(() => new Map(catalog.tours.map((t) => [t.slug, t])), [catalog.tours]);
  const guideBySlug = useMemo(() => new Map(catalog.guides.map((g) => [g.slug, g])), [catalog.guides]);
  const list = useMemo((): (Tour | GuideItem)[] => {
    const planned = trip && tripHasTours(catalog.tours, s.plan), fit = (t: Tour) => (filter.day ? t.cityId in s.plan : inTrip(t, s.plan)); // chosen dates win over the dates of the trip
    return guides
      ? orderGuides(catalog.guides.filter((g) => guideMatches(g, filter) && (!planned || g.cityId in s.plan || g.tours.some(fit))), s.guideOrder)
      : orderTours(catalog.tours.filter((t) => matches(t, filter) && (!planned || fit(t))), s.tourOrder);
  }, [guides, catalog.guides, catalog.tours, filter, trip, s.plan, s.guideOrder, s.tourOrder]);

  // A page that is not in the catalogue: hidden from lists, or opened by its owner before publishing.
  const known = !view.slug || (guides ? guideBySlug.has(view.slug) : tourBySlug.has(view.slug));
  const lone = !catalog.loading && !known;
  const inList = !view.slug || list.some((x) => x.slug === view.slug);
  const [touched, setTouched] = useState(false); // filters used inside the window
  const items = inList || touched || !view.slug ? list : known ? (guides ? orderGuides(catalog.guides, s.guideOrder) : orderTours(catalog.tours, s.tourOrder)) : [];
  // The card was opened from a place that ignores the filters: show it among all.
  const loose = !inList && !touched && known;
  useEffect(() => { if (loose && !catalog.loading) { setFilter(NO_FILTER); setTrip(false); } }, [loose, catalog.loading]);

  const asList = !!view.list && items.length > 6;
  const at = view.slug ? items.findIndex((x) => x.slug === view.slug) : 0;
  const [cur, setCur] = useState(Math.max(0, at));
  const i = Math.min(cur, Math.max(0, items.length - 1)), here = items[i];

  /* ---------- sliding ---------- */
  // On narrow screens the arrows sit on the photo, so they go when the photo scrolls away.
  const arrows = () => { const el = stage.current; el?.classList.toggle("dn_", (el.querySelector(".tvs.cur .tvc")?.scrollTop ?? 0) > 60); };
  useEffect(arrows, [i]);
  const mine = useRef(""); // the address this window has set itself
  const settle = useRef(0);
  const jump = (n: number, how: ScrollBehavior) => { const el = track.current, slide = el?.children[n] as HTMLElement | undefined; if (el && slide) el.scrollTo({ left: slide.offsetLeft - (el.clientWidth - slide.offsetWidth) / 2, behavior: how }); };
  const place = useCallback((n: number) => jump(n, "auto"), []);
  const keys = items.map((x) => x.id).join();
  useLayoutEffect(() => {
    if (asList || lone || catalog.loading || !items.length) return; // the cards are drawn after everything has loaded
    if (view.slug && view.slug === mine.current) return;
    const n = view.slug ? Math.max(0, items.findIndex((x) => x.slug === view.slug)) : 0;
    setCur(n); place(n);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `keys` stands for the items
  }, [view.slug, keys, asList, lone, catalog.loading, place]);
  useEffect(() => { const f = () => jump(i, "auto"); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, [i]);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  const slid = () => {
    const el = track.current;
    if (!el?.children.length) return;
    const step = (el.children[0] as HTMLElement).offsetWidth + 10, n = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / step)));
    if (n !== cur) setCur(n);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => { const x = items[n]; if (x && x.slug !== view.slug && (view.slug || n)) { mine.current = x.slug; swap(x.slug); } }, 160);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (asList || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || (e.target as HTMLElement).closest?.("input,textarea,.tv2,.tv3,.chips,.cl_")) return;
      const n = i + (e.key === "ArrowRight" ? 1 : -1);
      if (items[n]) { e.preventDefault(); jump(n, smooth()); }
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  });
  const seenId = asList || !here ? "" : `${guides ? "g" : "t"}:${here.id}`;
  useEffect(() => { if (!seenId) return; const t = setTimeout(() => sawIt(seenId), 1500); return () => clearTimeout(t); }, [seenId]);

  /* ---------- filters ---------- */
  const [panel, setPanel] = useState<Panel>(""), [cal, setCal] = useState(false);
  const from = todayIso(), last = monthsAhead(addDays(from, AHEAD));
  const langs = sortLangs([...new Set((guides ? catalog.guides : catalog.tours).flatMap((x) => x.langs))]);
  const cities = catalog.cities.filter((c) => (guides ? catalog.guides : catalog.tours).some((x) => x.cityId === c.id));
  const kinds = (categories.data ?? []).filter((k) => k.slug === filter.category || catalog.tours.some((t) => matches(t, { ...filter, category: k.slug })));
  const fits = (f: Filter) => (guides ? catalog.guides.some((g) => guideMatches(g, f)) : catalog.tours.some((t) => matches(t, f)));
  const opt = (key: string, text: string, on: boolean, patch: Partial<Filter>) => (
    <button key={key} type="button" aria-pressed={on} disabled={!on && !fits({ ...filter, ...patch })} onClick={() => { setTouched(true); change(patch); }}>{text}</button>
  );
  const bands = (key: "price" | "length", rows: [string, Word][]) => rows.map(([v, t]) => opt(v, w(t), filter[key] === v, { [key]: filter[key] === v ? "" : v }));
  const order = guides ? s.guideOrder : s.tourOrder, orders = guides ? guideOrders : tourOrders;
  const orderName = w((orders as [string, Word][]).find((o) => o[0] === order)![1]);
  const cityText = filter.cities.length ? filter.cities.map((id) => { const c = catalog.cities.find((x) => x.id === id); return c ? cityName(c.slug, c.name, lang) : ""; }).filter(Boolean).join(", ") : "";
  const dayText = !filter.day ? w("date") : filter.to && filter.to !== filter.day ? range(filter.day, filter.to, lang) : dayChip(filter.day, lang);
  const panels: { key: Panel; text: string; on: boolean }[] = [
    { key: "city", text: cityText || w("city"), on: !!cityText },
    ...(guides || kinds.length < 2 ? [] : [{ key: "category" as const, text: filter.category ? categoryName(filter.category, kinds.find((k) => k.slug === filter.category)?.name ?? filter.category, lang) : w("category"), on: !!filter.category }]),
    ...(guides ? [] : [{ key: "day" as const, text: dayText, on: !!filter.day }]),
    { key: "lang", text: filter.lang ? cap(languageName(filter.lang, lang)) : w("language"), on: !!filter.lang },
    ...(guides ? [{ key: "day" as const, text: dayText, on: !!filter.day }] : [
      { key: "price" as const, text: filter.price ? w(({ a: "upTo400", b: "mid", c: "over600" } as const)[filter.price as "a"]) : w("price"), on: !!filter.price },
      { key: "length" as const, text: filter.length ? w(({ a: "upTo3", b: "halfDay", c: "fullDay" } as const)[filter.length as "a"]) : w("duration"), on: !!filter.length },
    ]),
  ];
  const options: Record<Panel, ReactNode> = {
    "": null,
    order: (orders as [string, Word][]).map(([v, t]) => <button key={v} type="button" aria-pressed={order === v} onClick={() => { setTouched(true); mine.current = ""; set(guides ? { guideOrder: v as GuideOrder } : { tourOrder: v as TourOrder }); setPanel(""); }}>{w(t)}</button>),
    city: cities.map((c) => opt(c.id, cityName(c.slug, c.name, lang), filter.cities.includes(c.id), { cities: filter.cities.includes(c.id) ? filter.cities.filter((x) => x !== c.id) : [c.id] })),
    category: kinds.map((k) => opt(k.slug, categoryName(k.slug, k.name, lang), filter.category === k.slug, { category: filter.category === k.slug ? "" : k.slug })),
    day: <><button type="button" aria-expanded={cal} onClick={() => setCal(!cal)}><Icon n="cal" />{w("calendar")}</button>{Array.from({ length: 10 }, (_, n) => addDays(from, n)).map((d) => opt(d, dayChip(d, lang), filter.day === d && (!filter.to || filter.to === d), { day: filter.day === d ? "" : d, to: "" }))}</>,
    lang: langs.map((l) => opt(l, cap(languageName(l, lang)), filter.lang === l, { lang: filter.lang === l ? "" : l })),
    price: bands("price", [["a", "upTo400"], ["b", "mid"], ["c", "over600"]]),
    length: bands("length", [["a", "upTo3"], ["b", "halfDay"], ["c", "fullDay"]]),
  };
  const toggle = (p: Panel) => { setPanel(panel === p ? "" : p); setCal(false); };

  const total = lone ? "" : asList || !items.length ? count(items.length, guides ? "guide" : "tour", lang) : ofTotal(i + 1, items.length, lang);
  const waiting = catalog.loading;
  return (
    <Over>
      <div id="lay" data-hm-modal onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <section className="sheet tv" role="dialog" aria-modal="true" aria-label={w(guides ? "guides" : "tours")} ref={box}>
          <div className="tvh">
            <div className="tv1">
              {back ? <button type="button" className="tvz hm-back" aria-label={w("back")} onClick={back}><Icon n="go" /></button> : null}
              <b aria-live="polite">{waiting || (catalog.failed && !items.length) ? "" : total}</b>
              {items.length > 6 && !lone ? <button type="button" className="tvm" onClick={() => { mine.current = ""; setPanel(""); setCal(false); if (asList) open(guides ? { guide: items[0] as GuideItem } : { tour: items[0] as Tour }); else showList(); }}>{w(asList ? "single" : "list")}</button> : null}
              <button type="button" className="tvz" aria-label={w("closeHome")} onClick={close}><Icon n="x" /></button>
            </div>
            {lone ? null : (
              <>
                <div className="tv2" role="group" aria-label={w("sortFilters")}>
                  <button type="button" className={`or_ ${order ? "on" : ""}`} aria-expanded={panel === "order"} aria-label={w("orderIs", orderName)} onClick={() => toggle("order")}><Icon n="ord" /></button>
                  {panels.map((p) => <button key={p.key} type="button" className={p.on ? "on" : undefined} aria-expanded={panel === p.key} onClick={() => toggle(p.key)}>{p.text}<Icon n="dn" /></button>)}
                </div>
                {panel ? <div className={`tv3 ${panel === "day" ? "d_" : ""}`} role="group" aria-label={panel === "order" ? w("order") : panels.find((p) => p.key === panel)?.text}>{options[panel]}</div> : null}
                {panel === "day" && cal ? <Month className="tcl" last={last} start={filter.day ? monthsAhead(filter.day) : 0} mark={(d) => dayMark(d, filter.day, filter.to || filter.day)} allowed={(d) => fits({ ...filter, day: d, to: "" })} pick={(d) => { setTouched(true); setCal(false); change({ day: d === filter.day ? "" : d, to: "" }); }} /> : null}
              </>
            )}
          </div>
          <div className="tvg" ref={stage} onScrollCapture={arrows}>
            {waiting ? <div className="tvr"><article className="tvs cur" aria-busy="true"><div className="n0" role="status"><p>{w("loading")}</p></div></article></div>
              : lone ? <Lone kind={view.kind} slug={view.slug!} data={data} wish={wish} open={open} view={view} home={close} more={!back} />
              : catalog.failed && !items.length ? <div className="tvr"><article className="tvs cur"><div className="n0"><p>{w("loadError")}</p><button type="button" className="nB" onClick={catalog.retry}>{w("retry")}</button></div></article></div>
              : !items.length ? <div className="tvr"><article className="tvs cur"><div className="n0"><p>{w(filter.day ? (guides ? "noGuidesDates" : "noToursDates") : guides ? "nothing" : "noSuchTours")}</p><button type="button" className="nB" onClick={() => { setTouched(true); setTrip(false); setFilter(NO_FILTER); }}>{w(guides ? "allGuides" : "allTours")}</button></div></article></div>
              : asList ? (
                <div className="tvL">
                  {items.map((x) => "guide" in x
                    ? <a key={x.id} href={`/tours/${x.slug}`} onClick={soft(() => open({ tour: x }))}><Pic src={x.cover} name={x.name} lazy /><span><b>{x.name}</b><small>{placeHours(x, lang)}</small><small className="gst_">{x.reviews >= 5 ? <Rating value={x.rating} reviews={x.reviews} lang={lang} /> : w("isNew")}{x.bookings ? <> {count(x.bookings, "booking", lang)}</> : null}</small></span><em>{priceText(x, lang)}</em></a>
                    : <a key={x.id} href={`/guides/${x.slug}`} onClick={soft(() => open({ guide: x }))}><Pic src={x.photo} name={x.name} lazy /><span><b>{x.name}</b><small>{[x.city, languagesLong(x.langs, lang)].filter(Boolean).join(", ")}</small><small className="gst_">{x.reviews >= 5 ? <Rating value={x.rating} reviews={x.reviews} lang={lang} /> : null}{x.done ? count(x.done, "tour", lang) : null}</small></span></a>)}
                </div>
              ) : (
                <>
                  <div className="tvr" tabIndex={-1} ref={track} onScroll={slid}>
                    {items.map((x, n) => (
                      <article key={x.id} className={`tvs ${guides ? "gvs" : ""} ${n === i ? "cur" : ""}`} inert={n !== i} aria-label={x.name}>
                        {Math.abs(n - i) > 1 ? null : "guide" in x ? <TourSlide tour={x} active={n === i} day={x.slug === view.slug ? view.day : undefined} time={x.slug === view.slug ? view.time : undefined} filterDay={filter.day && (freeDays(x, filter.day, filter.to || filter.day)[0] ?? filter.day)} wish={wish} open={open} data={data} from={x.slug === view.slug ? view : undefined} home={close} more={!back} /> : <GuideSlide guide={x} active={n === i} wish={wish} open={open} />}
                      </article>
                    ))}
                  </div>
                  {i > 0 ? <button type="button" className="tva" aria-label={w("prevCard")} onClick={() => jump(i - 1, smooth())}><Icon n="go" /></button> : null}
                  {i < items.length - 1 ? <button type="button" className="tva r" aria-label={w("nextCard")} onClick={() => jump(i + 1, smooth())}><Icon n="go" /></button> : null}
                </>
              )}
          </div>
        </section>
      </div>
    </Over>
  );
}

function Lone({ kind, slug, data, wish, open, view, home, more }: { more: boolean; home: () => void; kind: View["kind"]; slug: string; data: HomeData; wish: Wish; open: Open; view: View }) {
  const { lang, w } = useWords();
  const tour = useTour(kind === "tour" ? slug : ""), guide = useGuide(kind === "guide" ? slug : "");
  const fee = useFeeRate().data;
  const q = kind === "tour" ? tour : guide;
  const g = guide.data, city = g && data.catalog.cities.find((c) => c.id === g.cityId);
  const card = kind === "tour" ? tour.data && fee != null && <TourSlide tour={makeTour(tour.data, lang, fee)} active day={view.day} time={view.time} filterDay="" wish={wish} open={open} data={data} from={view} home={home} more={more} />
    : g && <GuideSlide active wish={wish} open={open} guide={{ id: g.dbId, slug: g.id, name: first(g.name), full: g.name, photo: g.photo || null, cityId: g.cityId, citySlug: city?.slug ?? "", city: cityName(city?.slug, city?.name ?? "", lang), langs: g.languages, rating: g.rating, reviews: g.reviews, done: g.completedToursCount, verified: g.verified, tours: [], row: g }} />;
  return (
    <div className="tvr">
      <article className={`tvs cur ${kind === "guide" ? "gvs" : ""}`} aria-busy={q.isLoading}>
        {card || (q.isLoading || (kind === "tour" && tour.data) ? <div className="n0" role="status"><p>{w("loading")}</p></div> : (
          <div className="n0"><p>{w(q.isError ? "loadError" : kind === "tour" ? "notFoundTour" : "notFoundGuide")}</p>
            {q.isError ? <button type="button" className="nB" onClick={() => void q.refetch()}>{w("retry")}</button> : <Link className="nB" to={kind === "tour" ? "/tours" : "/guides"} replace>{w(kind === "tour" ? "allTours" : "allGuides")}</Link>}</div>
        ))}
      </article>
    </div>
  );
}

const Long = ({ title, text }: { title: string; text: string[] }) => (text.length ? <div className="nN hm-long"><details><summary><span><b>{title}</b></span><Icon n="dn" /></summary>{text.map((p, i) => <p key={i}>{p}</p>)}</details></div> : null);

function TourSlide({ tour: t, active, day: wantDay, time: wantTime, filterDay, wish, open, data, from, home, more }: { more: boolean; /** What a link to the booking window has already chosen. */ from?: View; home: () => void; tour: Tour; active: boolean; day?: string; time?: string; filterDay: string; wish: Wish; open: Open; data: HomeData }) {
  useTitle(active && t.name);
  const { lang, w } = useWords();
  const now = todayIso(), end = addDays(now, AHEAD);
  const days = useMemo(() => (t.free ? freeDays(t, now, end) : []), [t, now, end]);
  const plan = get().plan[t.cityId];
  const far = useDetectedLocation().data?.country;
  const wanted = [wantDay, filterDay].find((d) => d && (!t.free || days.includes(d)));
  const planDays = plan?.a && plan.b ? freeDays(t, plan.a, plan.b) : [];
  // From abroad the nearest free day is a guess, so the visitor chooses; at home it saves a tap.
  const guess = planDays[0] ?? (far && far !== "UZ" ? undefined : days[0]);
  const [picked, setPicked] = useState<string | undefined>();
  const day = picked ?? wanted ?? guess;
  const [cal, setCal] = useState(false);
  const times = (day && t.free?.days[day]) || [];
  const [clock, setClock] = useState<string | undefined>(wantTime);
  const time = times.find((x) => clock && hm(x) === hm(clock)) ?? times[0];
  const [n, setN] = useState(() => (from?.guests && t.sizes.includes(from.guests) ? from.guests : t.sizes.includes(2) ? 2 : t.sizes[0] ?? 1));
  const [tongue, setTongue] = useState(from?.tongue && t.langs.includes(from.tongue) ? from.tongue : "");
  const [ask, setAsk] = useState(!!from?.ask);
  const user = useContext(CabContext)?.user;
  const language = tongue || defaultLang(t.row, lang);
  const price = priceFor(t, n, language), most = t.sizes.at(-1) ?? n, least = t.sizes[0] ?? n;
  const step = (d: 1 | -1) => { const i = t.sizes.indexOf(n) + d; if (t.sizes[i] != null) setN(t.sizes[i]!); };
  // Up to four days: the chosen one, the trip days, then the nearest ones.
  const near = t.free ? days : Array.from({ length: 4 }, (_, i) => addDays(now, i + 1));
  const chips = [...new Set([...(day ? [day] : []), ...planDays, ...near])].slice(0, 4).sort();
  const fetchReviews = useServerFn(listTourReviews);
  const reviews = useQuery({ queryKey: ["tour-reviews", t.id], enabled: active, staleTime: 5 * 60_000, queryFn: () => fetchReviews({ data: { tourId: t.id } }) });
  const share = useShareTour(t.row, t.row.guides ?? null);
  const calendar = useRef<HTMLDivElement>(null);
  const text = paragraphs(pickTourDescriptionMd(t.row, lang) ?? "", plain).filter((p) => p !== t.hook && p !== t.name);
  const yes = [...pickTourIncluded(t.row, lang), ...(t.row.transport_included ? [w("transport")] : [])].map(plain).filter(Boolean), no = pickTourNotIncluded(t.row, lang).map(plain).filter(Boolean);
  const map = mapUrl(t.row), spoken = reviews.data?.filter((r) => r.comment.trim()) ?? [];
  const guide = data.catalog.guides.find((g) => g.id === t.guide.id);
  const guideLangs = guide?.langs ?? t.row.guides?.languages ?? [];
  const book = `/book/${t.slug}?${new URLSearchParams({ ...(day ? { date: day } : {}), guests: String(n), ...(time ? { time: hm(time) } : {}), ...(tongue ? { lang: tongue } : {}) })}`;
  const days_ = useRef<HTMLDivElement>(null), pick = !!from?.pick && active;
  // "Book" on the card: the same tour, already at the choice of the day.
  useEffect(() => {
    if (!pick) return;
    const t = setTimeout(() => { const el = days_.current, box = el?.closest(".tvc"); if (el && box) box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 16, behavior: smooth() }); }, 350);
    return () => clearTimeout(t);
  }, [pick]);
  const pickDay = () => { setCal(true); requestAnimationFrame(() => calendar.current?.scrollIntoView({ block: "center", behavior: smooth() })); };
  return (
    <>
      <div className="tvc">
        <div className="tvi"><Pic src={t.cover} name={t.name} /><Heart wish={wish} type="tour" id={t.id} name={t.name} city={t.city} /></div>
        <div className="tvt">
          <div className="tw1">
            <small className="gst_">{placeHours(t, lang)}<Rating value={t.rating} reviews={t.reviews} lang={lang} />{t.bookings || t.reviews < 5 ? <span className="hm-n">{t.bookings ? count(t.bookings, "booking", lang) : w("isNew")}</span> : null}</small>
            <h2>{t.name}</h2>
            {t.hook && t.hook !== t.name ? <p>{t.hook}</p> : null}
            {t.guide.slug ? <div className="fc"><a href={`/guides/${t.guide.slug}`} onClick={soft(() => open({ guide: t.guide }))}><Pic src={t.guide.photo} name={t.guide.name} /><span><b>{t.guide.name}</b><small><Tongues langs={guideLangs} checked={guide?.row.verifiedLanguages} lang={lang} /></small></span></a><GuideVoice id={t.guide.id} name={t.guide.name} kind="small" /></div> : null}
            <div className="tvb" ref={days_}>
              <div className="bk">
                <div className="chips" role="group" aria-label={w("day")}>
                  {chips.map((d) => <button key={d} type="button" aria-pressed={d === day} onClick={() => { setPicked(d); setCal(false); }}>{daysLeft(d) < 2 ? dayChip(d, lang) : shortDate(d, lang)}</button>)}
                  <button type="button" className="tcb" aria-expanded={cal} onClick={() => setCal(!cal)}><Icon n="cal" />{w("calendar")}</button>
                </div>
                {cal ? <div ref={calendar}><Month className="tcl" start={day ? monthsAhead(day) : 0} last={t.free ? monthsAhead(end) : 12} mark={(d) => (d === day ? "e" : "")} allowed={t.free ? (d) => days.includes(d) : undefined} pick={(d) => { setPicked(d); setCal(false); }} /></div> : null}
                {times.length ? <div className="chips" role="group" aria-label={w("time")}>{times.map((x) => <button key={x} type="button" aria-pressed={x === time} onClick={() => setClock(x)}>{hm(x)}</button>)}</div> : null}
                <div className="gq2"><span><b>{w("guests")}</b><small>{w("upTo", most)}</small></span><div className="stp_"><button type="button" aria-label={w("fewer")} disabled={n <= least} onClick={() => step(-1)}>−</button><b aria-live="polite">{n}</b><button type="button" aria-label={w("more")} disabled={n >= most} onClick={() => step(1)}>+</button></div></div>
                {t.langs.length > 1 ? <div className="chips" role="group" aria-label={w("tourLanguage")}>{sortLangs(t.langs).map((l) => <button key={l} type="button" aria-pressed={l === language} onClick={() => setTongue(l)}>{cap(languageName(l, lang))}</button>)}</div> : null}
              </div>
            </div>
            {active ? <NearTour places={data.catalog.places} at={{ lat: t.row.meeting_lat, lng: t.row.meeting_lng }} day={day} time={time} minutes={t.hours * 60} /> : null}
            <p className="nt">{w("freeCancel")}</p>
          </div>
          <div className="tw2">
            <Long title={w("aboutTour")} text={text} />
            {t.row.meeting_point || map ? <div className="nN"><h3>{w("meeting")}</h3><MeetMap lat={t.row.meeting_lat} lng={t.row.meeting_lng} lang={lang} /><a className="bm nm" href={map ?? undefined} target="_blank" rel="noopener noreferrer"><span><Icon n="pin" /><b>{meetingPlace(t.row, lang) || w("openMap")}</b></span></a></div> : null}
            {yes.length || no.length ? <div className="nN"><h3>{w("included")}</h3><ul className="inc_">{yes.map((x) => <li key={x}><Icon n="ok" />{x}</li>)}{no.map((x) => <li key={x} className="no_"><Icon n="x" /><s className="vh">{w("notIncluded")}: </s>{x}</li>)}</ul></div> : null}
            <Said list={spoken.slice(0, 6)} rating={t.rating} total={t.reviews} guide={t.guide.name} />
            <button type="button" className="nB" {...share}><Icon n="shr" />{w("share")}</button>
            {more && active ? <Row title={w("similar")}>{similarTours(t, data.catalog.tours).map((x) => <MiniTour key={x.id} tour={x} open={open} />)}</Row> : null}
          </div>
        </div>
      </div>
      <div className="tvf">
        <p><b>{price ? money(price, lang) : priceText(t, lang)}</b><small>{t.price.fixed ? w("forTour") : w("forGuests", count(n, "guest", lang))}</small></p>
        {day ? <a className="bt" href={user ? book : loginFor(book)} onClick={user ? soft(() => setAsk(true)) : undefined}>{w("book")}<small>{[shortDate(day, lang), time && hm(time)].filter(Boolean).join(", ")}</small></a>
          : <button type="button" className="bt" onClick={pickDay}>{w("pickDay")}</button>}
      </div>
      {ask && active && user && day && (!t.free || times.length) ? <BookWin tour={t} day={day} time={time} guests={n} language={language} close={() => setAsk(false)} home={home} /> : null}
    </>
  );
}

/** What travellers said, the same under a tour and under a guide. */
function Said({ list, rating, total, guide }: { list: { id: string; rating: number; comment: string; authorName?: string; reply?: string }[]; rating: number; total: number; guide: string }) {
  const { lang, w } = useWords();
  if (!list.length) return null;
  return (
    <div className="nN rvw9">
      <h3>{w("reviews")}{total >= 5 ? <small><Icon n="star" />{rating.toFixed(1).replace(".", lang === "en" ? "." : ",")}<i>{total}</i></small> : null}</h3>
      {list.map((r) => <figure key={r.id}><figcaption><b>{r.authorName || w("someGuest")}</b><span role="img" aria-label={w("outOf5", r.rating)}>{Array.from({ length: r.rating }, (_, k) => <Icon key={k} n="star" />)}</span></figcaption>{r.comment.trim() ? <p>{r.comment}</p> : null}{r.reply ? <blockquote><b>{guide}</b><p>{r.reply}</p></blockquote> : null}</figure>)}
    </div>
  );
}

function GuideSlide({ guide: g, active, wish, open }: { active: boolean; guide: GuideItem; wish: Wish; open: Open }) {
  useTitle(active && g.full);
  const { lang, w } = useWords();
  const text = paragraphs(g.row.bio ?? "", plain);
  const fetchReviews = useServerFn(listGuideReviews);
  const reviews = useQuery({ queryKey: ["guide-reviews", g.id], staleTime: 5 * 60_000, queryFn: () => fetchReviews({ data: { guideId: g.id } }) });
  return (
    <div className="tvc">
      <div className="gwl">
        <div className="gwa">
          <Pic src={g.photo} name={g.name} />
          <div>
            <h2>{g.name}{g.verified ? <Verified /> : null}</h2>
            <small className="gst_">{g.city}<Rating value={g.rating} reviews={g.reviews} lang={lang} />{g.done ? <span className="hm-n">{count(g.done, "tour", lang)}</span> : null}</small>
            <div className="gvl"><span><Tongues langs={g.langs} checked={g.row.verifiedLanguages} lang={lang} /></span></div>
          </div>
        </div>
        <Heart wish={wish} type="guide" id={g.id} name={g.name} city={g.city} />
        <GuideVoice id={g.id} name={g.name} kind="line" />
        <Long title={w("aboutMe")} text={text} />
      </div>
      <div className="tvt">
        {g.tours.length ? <h3>{w("tours")}</h3> : null}
        {g.tours.map((t) => <div className="gvt" key={t.id}><a href={`/tours/${t.slug}`} onClick={soft(() => open({ tour: t }))}><Pic src={t.cover} name={t.name} /><span><b>{t.name}</b><small>{placeHours(t, lang)}</small><em>{priceText(t, lang)}</em></span><Icon n="go" /></a>{startsAt(t, lang) ? <p className="tms_">{startsAt(t, lang)}</p> : null}</div>)}
        <Said list={reviews.data ?? []} rating={g.rating} total={g.reviews} guide={g.name} />
      </div>
    </div>
  );
}
