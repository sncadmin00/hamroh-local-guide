import { bookWord } from "./book-words";
import { PlaceRow } from "./Near";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { MyTrip } from "@/lib/my-bookings.functions";
import { useWishlist } from "@/hooks/useWishlist";
import { cityName, first, Icon, longDate, Obj, Pic, shortDate, todayIso, useWords } from "./base";
import { BookingCard, nameOf, Rate } from "./Bookings";
import { CabLink } from "./cab";
import { useCabWords, type CabWord } from "./cab-words";
import type { Room } from "./Cabinet";
import { GuideCard, TourCard } from "./Cards";
import { askFolder } from "./folder-ask";
import { FolderFace, folderTiles } from "./Folders";

export const LIVE = ["pending", "confirmed", "completed"];
/** A request nobody answered in time is as good as cancelled. */
export const isOff = (b: MyTrip) => !LIVE.includes(b.status) || (b.status === "pending" && b.over);
export const isPast = (b: MyTrip) => b.status === "completed" || (b.status === "confirmed" && b.over);
export const offWord = (b: MyTrip): CabWord =>
  b.status === "pending" || b.status === "expired" ? "silent" : b.status === "declined" ? "declined" : b.cancelled_by === "client" ? "byYou" : b.cancelled_by === "guide" ? "byGuide" : "byHamroh";

function Tabs({ page, unread }: { page: "trip" | "fav"; unread: number }) {
  const { w } = useWords();
  const { c } = useCabWords();
  return (
    <div className="trt"><div className="sg" role="group" aria-label={c("section")}>
      <CabLink to={{ page: "trip" }} current={page === "trip"} replace>{w("myBookings")}{unread ? <em className="ub" role="img" aria-label={w("newMessage")}>{unread}</em> : null}</CabLink>
      <CabLink to={{ page: "fav" }} current={page === "fav"} replace>{w("saved")}</CabLink>
    </div></div>
  );
}

function Row({ b, small }: { b: MyTrip; small?: string }) {
  const { lang } = useWords();
  const date = b.date.slice(0, 4) === todayIso().slice(0, 4) ? longDate(b.date, lang) : `${shortDate(b.date, lang)} ${b.date.slice(0, 4)}`;
  return (
    <CabLink className="trh" to={{ page: "trip", b: b.id }}>
      <Pic src={b.photo ?? b.tour?.cover_url} name={nameOf(b, lang)} lazy />
      <span><small>{[date, cityName(b.city, "", lang)].filter(Boolean).join(", ")}</small><b>{nameOf(b, lang)}</b><small>{small ?? first(b.guide.name)}</small></span><Icon n="go" />
    </CabLink>
  );
}

function Past({ b }: { b: MyTrip }) {
  const { w } = useWords();
  const [sent, setSent] = useState(false);
  return (
    <article className="trp hm-rate">
      <Row b={b} />
      {b.canReview && !b.reviewed ? <Rate b={b} sent={sent} setSent={setSent} /> : null}
      {b.code ? <Link className="nB" to="/trip/$code" params={{ code: b.code }}><Icon n="img" />{w("memory")}</Link> : null}
    </article>
  );
}

export function TripsPage({ data: { mine, catalog } }: Room) {
  const { w } = useWords();
  const { c } = useCabWords();
  const latest = (a: MyTrip, b: MyTrip) => b.date.localeCompare(a.date);
  const past = mine.all.filter(isPast).sort(latest), off = mine.all.filter(isOff).sort(latest);
  const unread = mine.all.reduce((n, b) => n + mine.unread(b.id), 0);
  return (
    <div className="scr"><div className="in">
      <Tabs page="trip" unread={unread} />
      <h2 className="ch2">{w("myBookings")}</h2>
      {mine.failed && !mine.all.length ? <div className="tr0"><Obj n="klyuch" /><p>{w("loadError")}</p><button type="button" className="nB" onClick={mine.retry}>{w("retry")}</button></div>
        : mine.loading ? null : !mine.all.length ? <div className="tr0"><Obj n="klyuch" /><p>{c("noBookings")}</p><Link className="nB" to="/tours">{w("tours")}</Link></div> : null}
      {mine.next.map((b, i) => <BookingCard key={b.id} b={b} catalog={catalog} unread={mine.unread(b.id)} today={!i && mine.today} />)}
      {past.length ? <h2>{c("past")}</h2> : null}
      {past.map((b) => <Past key={b.id} b={b} />)}
      {off.length ? <><h2>{c("off")}</h2><div className="trp">{off.map((b) => <Row key={b.id} b={b} small={c(offWord(b))} />)}</div></> : null}
    </div></div>
  );
}

export function SavedPage({ cab, data: { mine, catalog }, open, go }: Room) {
  const { w, lang } = useWords();
  const { c } = useCabWords();
  const wish = useWishlist();
  const unread = mine.all.reduce((n, b) => n + mine.unread(b.id), 0);
  const tiles = folderTiles(wish, catalog, w("saved"));
  // A guest has no folders, so the cards are shown at once.
  const at = wish.userId ? tiles.find((t) => (t.id ?? "none") === cab.f) : undefined;
  const flat = !wish.userId, known = new Set(wish.collections.map((x) => x.id));
  const here = (type: "tour" | "guide" | "place", id: string) => wish.items.some((i) => i.type === type && i.id === id && (flat || (at && (i.collectionId && known.has(i.collectionId) ? i.collectionId : null) === at.id)));
  const tours = catalog.tours.filter((t) => here("tour", t.id)), guides = catalog.guides.filter((g) => here("guide", g.id)), places = catalog.places.filter((p) => here("place", p.id));
  const loaded = wish.ready && !catalog.loading, up = () => go({ page: "fav" }, true);
  const things = [...tours.map((t) => ({ type: "tour" as const, id: t.id, name: t.name, city: t.city, photo: t.cover })), ...guides.map((g) => ({ type: "guide" as const, id: g.id, name: g.name, city: g.city, photo: g.photo })), ...places.map((p) => ({ type: "place" as const, id: p.id, name: p.label, city: p.city, photo: p.photo_url }))];
  return (
    <div className="scr"><div className="in">
      <Tabs page="fav" unread={unread} />
      {at ? (
        <div className="fd_h">
          <CabLink className="fd_b" to={{ page: "fav" }} label={w("back")} replace><Icon n="go" /></CabLink><h2>{at.name}</h2>
          {at.id || things.length ? <button type="button" className="fd_b" aria-label={`${c("actions")}: ${at.name}`} onClick={() => askFolder({ step: "menu", folder: { id: at.id, name: at.name, things }, gone: up })}><i aria-hidden="true">···</i></button> : null}
        </div>
      ) : <h2 className="ch2">{w("saved")}</h2>}
      {loaded && (at || flat ? !things.length : !tiles.length) ? <div className="tr0"><Obj n="granat" />{at ? null : <p>{c("noSaved")}</p>}<Link className="nB" to="/tours">{w("tours")}</Link></div> : null}
      {loaded && !flat && !at && tiles.length ? <div className="fd_g">{tiles.map((t) => <CabLink key={t.id ?? "none"} className="fd_t" to={{ page: "fav", f: t.id ?? "none" }} label={`${t.name}, ${t.count}`}><FolderFace tile={t} /></CabLink>)}</div> : null}
      {tours.length ? <><h2>{w("tours")}</h2><div className="hm-favs">{tours.map((t, i) => <TourCard key={t.id} tour={t} right={i % 2 === 1} wish={wish} open={open} />)}</div></> : null}
      {guides.length ? <><h2>{w("guides")}</h2><div className="trg">{guides.map((g) => <GuideCard key={g.id} guide={g} wish={wish} open={open} />)}</div></> : null}
      {places.length ? <><h2>{bookWord(lang, "places")}</h2><div className="hm-pls">{places.map((p) => <PlaceRow key={p.id} place={p} />)}</div></> : null}
    </div></div>
  );
}
