import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useCategories, type CityRow } from "@/lib/content-queries";
import { useWishlist } from "@/hooks/useWishlist";
import { addDays, categoryName, CITY_PHOTO, cityName, count, Icon, moreIn, Obj, Pic, todayIso, useWords } from "./base";
import { BookingCards, LostCard, ReviewCard, useMyBookings } from "./Bookings";
import { CabLink } from "./cab";
import { GuideCard, More, Order, soft, TourCard, type Open } from "./Cards";
import { freeDays, guideMatches, inTrip, matches, NO_FILTER, orderGuides, orderTours, tripDays, tripHasTours, useCatalog, type GuideItem, type Tour } from "./catalog";
import { Footer } from "./Footer";
import { say, useGuidebook } from "./guidebook";
import { Header, useUser } from "./Header";
import { get, savePlan, set, start, useStore } from "./store";
import { TripSheet, TripStrip } from "./Trip";
import type { Word } from "./words";

export type OpenList = (list: "tours" | "guides") => void;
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
        return <button key={c.id} type="button" aria-pressed={picked.includes(c.id)} disabled={!n} onClick={() => toggle(c.id)}><i>{src ? <img src={src} alt="" /> : <Icon n="pin" />}</i><b>{cityName(c.slug, c.name, lang)}</b><small>{count(n, "tour", lang)}</small></button>;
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
export function Home({ data, open, openList, search }: { data: HomeData; open: Open; openList: OpenList; search: () => void }) {
  const { lang, w } = useWords();
  const { catalog, user, mine, cities, tripCities } = data;
  const s = useStore();
  const wish = useWishlist();
  const categories = useCategories();
  const [trip, setTrip] = useState(false);
  const [finding, setFinding] = useState(false);

  const planned = tripHasTours(catalog.tours, s.plan), narrowed = planned && !s.all;
  const dated = narrowed && Object.values(s.plan).some((z) => z.a);
  const booked = new Set(mine.next.map((b) => b.tour?.slug));
  const free = catalog.tours.filter((t) => !booked.has(t.slug));
  const base = narrowed ? free.filter((t) => inTrip(t, s.plan)) : free;
  const filter = { ...NO_FILTER, cities: s.cities, category: s.category };
  const list = orderTours(base.filter((t) => matches(t, filter)), s.tourOrder);
  const kinds = (categories.data ?? []).filter((k) => base.some((t) => (!s.cities.length || s.cities.includes(t.cityId)) && t.cats.some((c) => c.slug === k.slug)));
  const people = orderGuides(catalog.guides.filter((g) => (!narrowed || g.cityId in s.plan || g.tours.some((t) => inTrip(t, s.plan))) && guideMatches(g, filter)), s.guideOrder);
  const daysOf = (t: Tour) => { const d = narrowed && s.plan[t.cityId]?.a ? tripDays(t, s.plan) : null; return d?.length ? d : null; };

  // Free a day before or after the trip dates.
  const shown = new Set(list.map((t) => t.id));
  const close = dated && list.length < 3 ? free.flatMap((t) => {
    const z = s.plan[t.cityId];
    if (!z?.a || !z.b || shown.has(t.id) || !matches(t, filter)) return [];
    const from = addDays(z.a, -1) < todayIso() ? todayIso() : addDays(z.a, -1), days = freeDays(t, from, addDays(z.b, 1));
    return days.length ? [{ t, days }] : [];
  }).slice(0, 6) : [];
  const only = s.cities.length === 1 && s.category && list.length > 0 && list.length < 3 ? cities.find((c) => c.id === s.cities[0]) : undefined;
  const more = only ? orderTours(base.filter((t) => t.cityId === only.id && !shown.has(t.id)), "").slice(0, 3) : [];

  const cards = (ts: Tour[], days: (t: Tour) => string[] | null) => ts.map((t, i) => <TourCard key={t.id} tour={t} right={i % 2 === 1} days={days(t)} wish={wish} open={open} />);
  const row = (ts: Tour[], days: (t: Tour) => string[] | null, end?: ReactNode) => <div className="nTw"><div className={`nTr ${ts.length === 1 && !end ? "one" : ""}`}>{cards(ts, days)}{end}</div></div>;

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
  const booking = <BookingCards mine={mine} catalog={catalog} />;
  const cityRow = Object.keys(s.plan).length > 0 || cities.length < 2 ? null : (
    <CityArches data={data} picked={s.near ? [] : s.cities} toggle={(id) => toggleCity(id, free)} near={
      <button type="button" aria-pressed={s.near} aria-busy={finding} onClick={findNear}><i><Icon n="pin" /></i><b>{w("near")}</b></button>
    } />
  );
  const kindRow = kinds.length > 1 || s.category ? (
    <div className="nK" role="group" aria-label={w("category")}>
      <button type="button" aria-pressed={!s.category} onClick={() => set({ category: "" })}>{w("all")}</button>
      {kinds.map((k) => <button key={k.id} type="button" aria-pressed={s.category === k.slug} onClick={() => set({ category: s.category === k.slug ? "" : k.slug })}>{categoryName(k.slug, k.name, lang)}</button>)}
    </div>
  ) : null;
  const tags = [...(s.near ? [{ key: "near", text: w("near"), off: () => set({ near: false, cities: [] }) }] : cities.filter((c) => !planned && s.cities.includes(c.id)).map((c) => ({ key: c.id, text: cityName(c.slug, c.name, lang), off: () => toggleCity(c.id, free) }))),
    ...(s.category ? [{ key: "k", text: categoryName(s.category, categories.data?.find((k) => k.slug === s.category)?.name ?? s.category, lang), off: () => set({ category: "" }) }] : [])];
  const tours = (
    <section aria-labelledby="tt">
      <div className="nH" id="tt">
        <h2>{w("tours")}</h2>
        {planned ? (
          <div className="sg" role="group" aria-label={w("whichTours")}>
            <button type="button" aria-pressed={!s.all} onClick={() => set({ all: false })}>{w(Object.values(s.plan).some((z) => z.a) ? "inMyDates" : "myCities")}</button>
            <button type="button" aria-pressed={s.all} onClick={() => set({ all: true, cities: [] })}>{w("all")}</button>
          </div>
        ) : null}
        {list.length > 1 ? <Order short={planned} value={s.tourOrder} change={(tourOrder) => set({ tourOrder })} options={[["", w("recommended")], ["r", w("bestRating")], ["s", w("mostBooked")], ["d", w("nearestDate")], ["p", w("cheapest")]]} /> : null}
      </div>
      {tags.length ? <div className="nTg" role="group" aria-label={w("filtersOn")}>{tags.map((t) => <button key={t.key} type="button" aria-label={w("removeFilter", t.text)} onClick={t.off}>#{t.text}<Icon n="x" /></button>)}</div> : null}
      {list.length ? row(list.slice(0, 6), daysOf, list.length > 2 ? <More href="/tours" text={w("allTours")} n={list.length} go={() => openList("tours")} /> : null) : catalog.failed ? (
        <div className="n0"><p>{w("loadError")}</p><button type="button" className="nB" onClick={catalog.retry}>{w("retry")}</button></div>
      ) : catalog.loading ? <div className="hm-wait" aria-hidden="true" /> : (
        <div className="n0"><p aria-live="polite">{w(dated ? "noToursDates" : "noSuchTours")}</p><button type="button" className="nB" onClick={() => set({ all: true, cities: [], category: "", near: false })}>{w("allTours")}</button></div>
      )}
      {close.length ? <><div className="nH"><h2>{w("otherDates")}</h2></div>{row(close.map((x) => x.t), (t) => close.find((x) => x.t === t)!.days)}</> : null}
      {more.length ? <><div className="nH"><h2>{moreIn(only!.slug, only!.name, lang)}</h2></div>{row(more, daysOf)}</> : null}
    </section>
  );
  const guides = people.length ? (
    <section>
      <div className="nH"><h2>{w("guides")}</h2>{people.length > 1 ? <Order value={s.guideOrder} change={(guideOrder) => set({ guideOrder })} options={[["", w("recommended")], ["r", w("bestRating")], ["s", w("moreTours")]]} /> : null}</div>
      <div className="nS">{people.slice(0, 8).map((g) => <GuideCard key={g.id} guide={g} wish={wish} open={open} />)}{people.length > 2 ? <More guides href="/guides" text={w("allGuides")} n={people.length} go={() => openList("guides")} /> : null}</div>
    </section>
  ) : null;

  const day = (
    <div className="nD">
      <CabLink to={{ page: "diary" }}><Obj n="dnevnik" />{w("diary")}</CabLink>
      <CabLink to={{ page: "wallet" }}><Obj n="koshelek" />{w("wallet")}</CabLink>
    </div>
  );
  const badges = (
    <div className="nM">
      <span><Icon n="shd" />{w("b1a")}<br />{w("b1b")}</span><span><Icon n="lng" />{w("b2a")}<br />{w("b2b")}</span><span><Icon n="chat" />{w("b3a")}<br />{w("b3b")}</span>
      <span><Icon n="cal" />{w("b4a")}<br />{w("b4b")}</span><span><Icon n="star" />{w("b5a")}<br />{w("b1b")}</span>
    </div>
  );
  const rest = <>{cityRow}{kindRow}{tours}{guides}<Picks tours={free} guides={catalog.guides} wished={wish.isWishlisted} open={open} /><Seen tours={catalog.tours} guides={catalog.guides} open={open} /></>;
  const early = mine.today || !!mine.review;
  return (
    <div className="hm hm-page">
      <Header greet mini={{ text: w("searchHint"), open: search }} />
      <h1 className="vh">Hamroh</h1>
      <main id="g" className="g">
        {top}
        {mine.review && !mine.today ? <ReviewCard key={mine.review.id} b={mine.review} catalog={catalog} /> : null}
        {booking}
        {early ? day : null}
        {rest}
        {badges}
        {early ? null : day}
        {user === null ? <CabLink className="nE" to={{ page: "be" }}><span><b>{w("becomeGuide")}</b><small>{w("zero")}</small></span><Icon n="go" /></CabLink> : null}
      </main>
      <Footer credits />
      {trip ? <TripSheet cities={tripCities.filter((c) => c.id in s.plan || cities.includes(c))} photo={data.photo} close={() => setTrip(false)} /> : null}
    </div>
  );
}

function Picks({ tours, guides, wished, open }: { tours: Tour[]; guides: GuideItem[]; wished: (type: "tour" | "guide", id: string) => boolean; open: Open }) {
  const { w } = useWords();
  const { pick } = useStore();
  const since = Date.now() - 30 * 86400000;
  const sets: { key: string; text: string; tours: Tour[]; guides: GuideItem[] }[] = [
    { key: "top", text: w("top"), tours: tours.filter((t) => t.advance > 0).sort((a, b) => b.advance - a.advance).slice(0, 8), guides: [] },
    { key: "new", text: w("fresh"), tours: tours.filter((t) => t.publishedAt && Date.parse(t.publishedAt) > since).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!)).slice(0, 8), guides: [] },
    { key: "fav", text: w("saved"), tours: tours.filter((t) => wished("tour", t.id)), guides: guides.filter((g) => wished("guide", g.id)) },
  ].filter((x) => x.tours.length + x.guides.length);
  const now = sets.find((x) => x.key === pick) ?? sets[0];
  if (!now) return null;
  return (
    <section id="nP" aria-label={w("picks")}>
      <div className="nPt" role="group" aria-label={w("picks")}>{sets.map((x) => <button key={x.key} type="button" aria-pressed={x === now} onClick={() => set({ pick: x.key })}>{x.text}</button>)}</div>
      <div className="nPr" key={now.key}>
        {now.tours.map((t) => <a key={t.id} href={`/tours/${t.slug}`} onClick={soft(() => open({ tour: t }))}><Pic src={t.cover} name={t.name} lazy /><b>{t.name}</b></a>)}
        {now.guides.map((g) => <a key={g.id} className="o" href={`/guides/${g.slug}`} onClick={soft(() => open({ guide: g }))}><Pic src={g.photo} name={g.name} lazy /><b>{g.name}</b></a>)}
      </div>
    </section>
  );
}

function Seen({ tours, guides, open }: { tours: Tour[]; guides: GuideItem[]; open: Open }) {
  const { w } = useWords();
  const { seen } = useStore();
  const items = seen.flatMap((id): ReactNode[] => {
    const t = id.startsWith("t:") ? tours.find((x) => x.id === id.slice(2)) : undefined, g = id.startsWith("g:") ? guides.find((x) => x.id === id.slice(2)) : undefined;
    return t ? [<a key={id} href={`/tours/${t.slug}`} onClick={soft(() => open({ tour: t }))}><Pic src={t.cover} name={t.name} lazy /><span><b>{t.name}</b><small>{t.city}</small></span></a>]
      : g ? [<a key={id} href={`/guides/${g.slug}`} onClick={soft(() => open({ guide: g }))}><Pic src={g.photo} name={g.name} lazy /><span><b>{g.name}</b><small>{[w("guide"), g.city].filter(Boolean).join(", ")}</small></span></a>] : [];
  });
  return items.length ? <section><div className="nH"><h2>{w("seen")}</h2></div><div className="nV">{items}</div></section> : null;
}
