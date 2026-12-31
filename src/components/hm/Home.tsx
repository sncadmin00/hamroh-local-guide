import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useCategories, type CityRow } from "@/lib/content-queries";
import { useWishlist } from "@/hooks/useWishlist";
import { addDays, categoryName, CITY_PHOTO, cityName, count, Icon, moreIn, range, shortDate, smooth, todayIso, useWords } from "./base";
import { BookingCards, LostCard, ReviewCard, useMyBookings } from "./Bookings";
import { CabLink } from "./cab";
import { GuideCard, MiniTour, Order, Row, soft, TourCard, type Open } from "./Cards";
import { freeDays, guideMatches, inTrip, matches, NO_FILTER, orderGuides, orderTours, tripDays, tripHasTours, useCatalog, type Tour } from "./catalog";
import { Footer } from "./Footer";
import { say, useGuidebook } from "./guidebook";
import { Header, useRoles, useUser } from "./Header";
import { get, savePlan, set, start, useStore } from "./store";
import { DatesSheet, TripSheet, TripStrip } from "./Trip";
import type { Word } from "./words";

/** Tours on one page of the feed. */
const STEP = 6;
const TOP_WORDS: Word[] = ["welcome", "findMate"];

/** The search line; its text changes every few seconds. */
function BigSearch({ open }: { open: () => void }) {
  const { w } = useWords();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => { if (!document.hidden) setI((x) => x + 1); }, 3400);
    return () => clearInterval(t);
  }, []);
  return (
    <button type="button" className="nQ big" aria-label={w("search")} onClick={open}>
      <span className="rl" aria-hidden="true">{i ? <b key={i - 1} className="o">{w(TOP_WORDS[(i - 1) % TOP_WORDS.length]!)}</b> : null}<b key={i} className={i ? "i" : undefined}>{w(TOP_WORDS[i % TOP_WORDS.length]!)}</b></span>
      <i><Icon n="find" /></i>
    </button>
  );
}

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function useHome() {
  const { lang } = useWords();
  const catalog = useCatalog(lang);
  const user = useUser();
  const mine = useMyBookings(user?.id ?? null);
  useEffect(start, []);
  // Cities with something to see; the rest would only be dead buttons.
  const cities = useMemo(() => {
    const live = new Set([...catalog.tours.map((t) => t.cityId), ...catalog.guides.map((g) => g.cityId)]);
    return catalog.cities.filter((c) => live.has(c.id));
  }, [catalog.tours, catalog.guides, catalog.cities]);
  // A city of the guidebook can be in the trip before it has tours.
  const { plan } = useStore();
  const book = useGuidebook(Object.keys(plan).some((k) => !/^[0-9a-f]{8}-/.test(k))).data;
  const tripCities = useMemo(() => [...catalog.cities, ...(book?.cities ?? []).filter((c) => !c.city_id).map((c): CityRow => ({ id: c.slug, slug: c.slug, name: say(c.name, lang), lat: c.lat, lng: c.lng, sort_order: 0 }))], [catalog.cities, book, lang]);
  useEffect(() => {
    const now = catalog.cities.filter((c) => c.slug in plan);
    if (now.length) void savePlan(Object.fromEntries(Object.entries(plan).map(([k, z]) => [now.find((c) => c.slug === k)?.id ?? k, z])));
  }, [catalog.cities, plan]);
  const photo = (c: CityRow) => CITY_PHOTO[c.slug] ?? catalog.tours.find((t) => t.cityId === c.id && t.cover)?.cover ?? book?.cities.find((x) => x.slug === c.slug)?.photo ?? null;
  return { catalog, user, mine, cities, tripCities, photo };
}
export type HomeData = ReturnType<typeof useHome>;

export function CityArches({ data, picked, toggle, near }: { data: HomeData; picked: string[]; toggle: (id: string) => void; near?: ReactNode }) {
  const { lang, w } = useWords();
  return (
    <div className="nC" role="group" aria-label={w("city")}>
      {near}
      {data.cities.map((c) => {
        const n = data.catalog.tours.filter((t) => t.cityId === c.id).length, src = data.photo(c);
        return <button key={c.id} type="button" aria-pressed={picked.includes(c.id)} disabled={!n} onClick={() => toggle(c.id)}><i>{src ? <img src={src} alt="" /> : <Icon n="pin" />}</i><b>{cityName(c.slug, c.name, lang)}</b><small>{!n && (data.catalog.loading || data.catalog.failed) ? "" : count(n, "tour", lang)}</small></button>;
      })}
    </div>
  );
}

/** Choosing a city drops a category that the city does not have. */
export function toggleCity(id: string, tours: Tour[]) {
  const s = get(), cities = s.near ? [id] : s.cities.includes(id) ? s.cities.filter((x) => x !== id) : [...s.cities, id];
  const keep = !s.category || tours.some((t) => (!cities.length || cities.includes(t.cityId)) && t.cats.some((c) => c.slug === s.category));
  set({ cities, near: false, category: keep ? s.category : "" });
}
export function Home({ data, open, search }: { data: HomeData; open: Open; search: () => void }) {
  const { lang, w } = useWords();
  const { catalog, mine, cities, tripCities } = data;
  const roles = useRoles(data.user);
  const s = useStore();
  const wish = useWishlist();
  const categories = useCategories();
  const [trip, setTrip] = useState(false);
  const [dating, setDating] = useState(false);
  const [finding, setFinding] = useState(false);
  const [pages, setPages] = useState(0);
  const chosen = [s.tab, s.category, s.near, s.all, s.tourOrder, s.guideOrder, s.when.a, s.when.b, ...s.cities].join();
  useEffect(() => setPages(0), [chosen]);

  const planned = tripHasTours(catalog.tours, s.plan), narrowed = planned && !s.all;
  // Dates chosen in the filter win over the dates of the trip; the trip then narrows by its cities only.
  const { a: day = "", b: to = "" } = s.when, fit = (t: Tour) => (day ? t.cityId in s.plan : inTrip(t, s.plan));
  const dated = !!day || (narrowed && Object.values(s.plan).some((z) => z.a));
  const booked = new Set(mine.next.map((b) => b.tour?.slug));
  const free = catalog.tours.filter((t) => !booked.has(t.slug));
  const base = narrowed ? free.filter(fit) : free;
  const filter = { ...NO_FILTER, cities: s.cities, category: s.category, day, to };
  const list = orderTours(base.filter((t) => matches(t, filter)), s.tourOrder);
  const kinds = (categories.data ?? []).filter((k) => base.some((t) => matches(t, { ...filter, category: k.slug })));
  // A chosen category goes away together with its last tour in these cities and dates.
  const lost = !!s.category && !!categories.data && catalog.tours.length > 0 && !kinds.some((k) => k.slug === s.category);
  useEffect(() => { if (lost) set({ category: "" }); }, [lost]);
  const people = orderGuides(catalog.guides.filter((g) => (!narrowed || g.cityId in s.plan || g.tours.some(fit)) && guideMatches(g, filter)), s.guideOrder);
  const daysOf = (t: Tour) => { const d = day ? freeDays(t, day, to) : narrowed && s.plan[t.cityId]?.a ? tripDays(t, s.plan) : null; return d?.length ? d : null; };

  // Free a day before or after the chosen dates.
  const shown = new Set(list.map((t) => t.id));
  const close = dated && list.length < 3 ? free.flatMap((t) => {
    const z = day ? s.when : s.plan[t.cityId];
    if (!z?.a || !z.b || shown.has(t.id) || (narrowed && !(t.cityId in s.plan)) || !matches(t, { ...filter, day: "" })) return [];
    const from = addDays(z.a, -1) < todayIso() ? todayIso() : addDays(z.a, -1), days = freeDays(t, from, addDays(z.b, 1));
    return days.length ? [{ t, days }] : [];
  }).slice(0, 6) : [];
  const only = s.cities.length === 1 && s.category && list.length > 0 && list.length < 3 ? cities.find((c) => c.id === s.cities[0]) : undefined;
  const more = only ? orderTours(base.filter((t) => t.cityId === only.id && !shown.has(t.id)), "").slice(0, 3) : [];

  const findNear = () => {
    if (s.near) { set({ near: false, cities: [] }); return; }
    if (!navigator.geolocation) { toast(w("noGeo")); return; }
    setFinding(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setFinding(false);
      const here = { lat: coords.latitude, lng: coords.longitude };
      const ids = cities.filter((c) => c.lat != null && c.lng != null && km(here, { lat: Number(c.lat), lng: Number(c.lng) }) <= 120 && catalog.tours.some((t) => t.cityId === c.id)).map((c) => c.id);
      if (ids.length) set({ near: true, cities: ids, category: "" }); else toast(w("noNear"));
    }, () => { setFinding(false); toast(w("noLocation")); }, { timeout: 8000, maximumAge: 600_000 });
  };

  /* ---------- the parts, then their order for each state ---------- */
  const top = (
    <>
      <BigSearch open={search} />
      <TripStrip cities={tripCities} live={cities} edit={() => setTrip(true)} />
      {mine.lost ? <LostCard b={mine.lost} catalog={catalog} open={open} /> : null}
    </>
  );
  // Drawn twice, shown once: beside the badges on a wide screen, under the cities on a phone. Not for guides.
  const lead = roles.data?.guide ? null : <CabLink className="fB" to={{ page: "be" }}>{w("leadTours")}<Icon n="go" /></CabLink>;
  const booking = <BookingCards mine={mine} catalog={catalog} />;
  const cityRow = Object.keys(s.plan).length > 0 || cities.length < 2 ? null : (
    <CityArches data={data} picked={s.near ? [] : s.cities} toggle={(id) => toggleCity(id, free)} near={
      <button type="button" aria-pressed={s.near} aria-busy={finding} onClick={findNear}><i><Icon n="pin" /></i><b>{w("near")}</b></button>
    } />
  );
  const quick = ([[todayIso(), "today"], [addDays(todayIso(), 1), "tomorrow"]] as const).map(([d, t]) => ({ d, text: w(t), on: day === d && to === d }));
  const dayName = quick.find((q) => q.on)?.text ?? (day ? range(day, to || day, lang) : ""), other = !!day && !quick.some((q) => q.on);
  const dayRow = (
    <div className="fD" role="group" aria-label={w("dates")}>
      {quick.map((q) => <button key={q.d} type="button" aria-pressed={q.on} onClick={() => set({ when: q.on ? {} : { a: q.d, b: q.d } })}>{q.text}</button>)}
      <button type="button" aria-haspopup="dialog" aria-pressed={other} onClick={() => setDating(true)}><Icon n="cal" />{other ? dayName : w("calendar")}</button>
    </div>
  );
  const kindRow = kinds.length > 1 || s.category ? (
    <div className="nK" role="group" aria-label={w("category")}>
      <button type="button" aria-pressed={!s.category} onClick={() => set({ category: "" })}>{w("all")}</button>
      {kinds.map((k) => <button key={k.id} type="button" aria-pressed={s.category === k.slug} onClick={() => set({ category: s.category === k.slug ? "" : k.slug })}>{categoryName(k.slug, k.name, lang)}</button>)}
    </div>
  ) : null;
  const tags = [...(s.near ? [{ key: "near", text: w("near"), off: () => set({ near: false, cities: [] }) }] : cities.filter((c) => !planned && s.cities.includes(c.id)).map((c) => ({ key: c.id, text: cityName(c.slug, c.name, lang), off: () => toggleCity(c.id, free) }))),
    ...(s.category ? [{ key: "k", text: categoryName(s.category, categories.data?.find((k) => k.slug === s.category)?.name ?? s.category, lang), off: () => set({ category: "" }) }] : []),
    ...(day ? [{ key: "d", text: dayName, off: () => set({ when: {} }) }] : [])];
  const dropped = () => { setPages(0); set({ cities: [], category: "", when: {}, near: false, tourOrder: "", guideOrder: "" }); };
  const guides = s.tab === "g";
  const tabs = (
    <>
      <div className="fH" id="tt">
        <div role="group" aria-label={w("toursOrGuides")}>{([["", "tours"], ["g", "guides"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={s.tab === k} onClick={() => set({ tab: k })}>{w(t)}</button>)}</div>
        {guides ? <Order key="g" value={s.guideOrder} change={(guideOrder) => set({ guideOrder })} options={[["", w("recommended")], ["r", w("bestRating")], ["s", w("moreTours")]]} />
          : <Order key="t" value={s.tourOrder} change={(tourOrder) => set({ tourOrder })} options={[["", w("recommended")], ["r", w("bestRating")], ["s", w("mostBooked")], ["d", w("nearestDate")], ["p", w("cheapest")]]} />}
      </div>
      {planned ? (
        <div className="sg fsg" role="group" aria-label={w("whichTours")}>
          <button type="button" aria-pressed={!s.all} onClick={() => set({ all: false })}>{w(!day && Object.values(s.plan).some((z) => z.a) ? "inMyDates" : "myCities")}</button>
          <button type="button" aria-pressed={s.all} onClick={() => set({ all: true, cities: [] })}>{w("all")}</button>
        </div>
      ) : null}
      {dayRow}
      {kindRow}
      {tags.length || (guides ? s.guideOrder : s.tourOrder) ? <div className="fX"><div className="nTg" role="group" aria-label={w("filtersOn")}>{tags.map((t) => <button key={t.key} type="button" aria-label={w("removeFilter", t.text)} onClick={t.off}>#{t.text}<Icon n="x" /></button>)}</div><button type="button" onClick={dropped}>{w("reset")}</button></div> : null}
    </>
  );
  const next = (rest: number) => (rest > 0 ? <button type="button" className="nB fM" onClick={() => setPages(pages + 1)}>{w("moreCards")}<small>{rest}</small></button> : null);
  const nearby = close.length ? <Row key="close" title={w("otherDates")}>{close.map(({ t, days }) => <MiniTour key={t.id} tour={t} day={days[0]} note={days.slice(0, 2).map((d) => shortDate(d, lang)).join(", ")} open={open} />)}</Row> : null;
  // One sideways row between the cards: tours on the days next to the trip.
  const rows = dated && nearby ? [nearby] : [];
  const shownTours = list.slice(0, STEP * (pages + 1)), shownGuides = people.slice(0, STEP * (pages + 1) + 2);
  const feed = catalog.failed ? <div className="n0"><p>{w("loadError")}</p><button type="button" className="nB" onClick={catalog.retry}>{w("retry")}</button></div>
    : catalog.loading ? <div className="hm-wait" aria-hidden="true" />
    : guides ? (people.length ? <><div className="fGg">{shownGuides.map((g) => <GuideCard key={g.id} guide={g} open={open} />)}</div>{next(people.length - shownGuides.length)}</> : <div className="n0"><p aria-live="polite">{w(dated ? "noGuidesDates" : "noGuides")}</p><button type="button" className="nB" onClick={() => { dropped(); set({ all: true }); }}>{w("allGuides")}</button></div>)
    : list.length ? (
      <>
        <div className="fL">
          {shownTours.flatMap((t, i) => [<TourCard key={t.id} tour={t} days={daysOf(t)} wish={wish} open={open} />, ...(i % 3 === 2 && i < list.length - 1 && rows[(i - 2) / 3] ? [rows[(i - 2) / 3]!] : [])])}
          {shownTours.length === list.length ? rows.slice(Math.floor((list.length - 1) / 3)) : null}
        </div>
        {next(list.length - shownTours.length)}
        {more.length ? <Row title={moreIn(only!.slug, only!.name, lang)}>{more.map((t) => <MiniTour key={t.id} tour={t} open={open} />)}</Row> : null}
      </>
    ) : <><div className="n0"><p aria-live="polite">{w(dated ? "noToursDates" : "noSuchTours")}</p><button type="button" className="nB" onClick={() => { dropped(); set({ all: true }); }}>{w("allTours")}</button></div>{nearby}</>;
  return (
    <div className="hm hm-page">
      <Header greet mini={{ text: w("searchHint"), open: search }} />
      <h1 className="vh">Hamroh</h1>
      <main id="g" className="g">
        {top}
        <div className="fQ">
          <div className="nM fV">
            {([["shd", "b1a", "b1b"], ["lng", "b2a", "b2b"], ["chat", "b3a", "b3b"], ["cal", "b4a", "b4b"], ["star", "b5a", "b1b"]] as const).map(([n, a, b]) => <span key={n}><Icon n={n} />{w(a)} <br />{w(b)}</span>)}
          </div>
          {lead}
        </div>
        {mine.review && !mine.today ? <ReviewCard key={mine.review.id} b={mine.review} catalog={catalog} /> : null}
        {booking}
        {cityRow}
        {lead}
        <section aria-labelledby="tt">{tabs}{feed}</section>
      </main>
      <Footer credits />
      <Dock />
      {trip ? <TripSheet cities={tripCities.filter((c) => c.id in s.plan || cities.includes(c))} photo={data.photo} close={() => setTrip(false)} /> : null}
      {dating ? <DatesSheet close={() => setDating(false)} /> : null}
    </div>
  );
}

/** The four sections at the bottom of a phone. Goes away while reading down, returns on the way up. */
function Dock() {
  const { w } = useWords();
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const f = () => { const y = window.scrollY; if (Math.abs(y - last) < 8) return; setAway(y > last && y > 120); last = y; };
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <nav id="dock" className={away ? "off" : undefined} aria-label={w("sections")} onFocus={() => setAway(false)}>
      <a href="/" aria-current="page" onClick={soft(() => window.scrollTo({ top: 0, behavior: smooth() }))}><Icon n="hom" />{w("homeTab")}</a>
      <CabLink to={{ page: "book" }}><Icon n="stk" />{w("guidebook")}</CabLink>
      <CabLink to={{ page: "trip" }}><Icon n="cal" />{w("myBookings")}</CabLink>
      <CabLink to={{ page: "tools" }}><Icon n="tls" />{w("tools")}</CabLink>
    </nav>
  );
}
