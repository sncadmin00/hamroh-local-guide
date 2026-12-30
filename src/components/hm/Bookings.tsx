import { meetingPlace } from "@/lib/meeting-place";
import { NearTour } from "./Near";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listMyBookings, type MyTrip } from "@/lib/my-bookings.functions";
import { listMessageThreads, sendMessage } from "@/lib/messages.functions";
import { submitReview } from "@/lib/reviews.functions";
import { mapUrl, titleOf } from "@/components/home/share";
import { useShareTour } from "@/components/home/ShareTour";
import { addDays, cityName, dayTitle, daysLeft, first, hm, Icon, inDays, longDate, Pic, shortDate, todayIso, useWords, word } from "./base";
import { CabLink } from "./cab";
import { cabWord } from "./cab-words";
import { placeHours, priceText, soft, type Open } from "./Cards";
import { freeDays, type Catalog, type Tour } from "./catalog";
import { get, set, useStore } from "./store";
import type { Lang } from "@/lib/i18n";

/** What the traveller's own bookings change on the home page. */
export function useMyBookings(user: string | null) {
  const load = useServerFn(listMyBookings), threads = useServerFn(listMessageThreads);
  const { hidden } = useStore();
  const trips = useQuery({ queryKey: ["my-bookings", user], enabled: !!user, refetchInterval: 60_000, queryFn: () => load() });
  const chats = useQuery({ queryKey: ["message-threads", user], enabled: !!user, refetchInterval: 15_000, queryFn: () => threads() });
  const now = todayIso(), all = user ? trips.data ?? [] : [];
  const next = all.filter((b) => (b.status === "pending" || b.status === "confirmed") && !b.over && b.date >= now)
    .sort((a, b) => (a.date + (a.start_time ?? "")).localeCompare(b.date + (b.start_time ?? "")));
  return {
    all, loading: !!user && trips.isPending, failed: trips.isError, retry: () => void trips.refetch(),
    settled: !user || trips.isSuccess || trips.isError,
    next, today: next[0]?.status === "confirmed" && next[0].date === now,
    review: all.find((b) => b.over && !b.reviewed && b.canReview && b.date >= addDays(now, -30)),
    lost: all.find((b) => b.status === "cancelled" && b.cancelled_by === "guide" && b.date >= now && !hidden.includes(b.id)),
    unread: (id: string) => chats.data?.find((c) => c.booking_id === id)?.unread ?? 0,
  };
}
export type Mine = ReturnType<typeof useMyBookings>;

export const nameOf = (b: MyTrip, lang: Lang) => titleOf(b.tour, lang, b.experience);
export const whenOf = (b: MyTrip, lang: Lang) => [dayTitle(b.date, lang), b.start_time && hm(b.start_time)].filter(Boolean).join(", ");
export const tourOf = (b: MyTrip, c: Catalog) => c.tours.find((t) => t.slug === b.tour?.slug);

export function Here({ id, short }: { id: string; short?: boolean }) {
  const { lang, w } = useWords();
  const { here } = useStore();
  const send = useServerFn(sendMessage);
  const [busy, setBusy] = useState(false);
  const told = here.includes(id);
  const go = async () => {
    setBusy(true);
    try { await send({ data: { booking_id: id, body: word(lang, "hereMessage") } }); set({ here: [...get().here, id] }); }
    catch { toast.error(w("notSent")); }
    finally { setBusy(false); }
  };
  return <button type="button" className={short ? undefined : "im_"} disabled={told || busy} onClick={() => void go()}>{told ? <Icon n="ok" /> : null}{told && short ? cabWord(lang, "guideKnows") : w(told ? "knowsHere" : "imHere")}</button>;
}

export function BookingCard({ b, catalog, unread, today }: { b: MyTrip; catalog: Catalog; unread: number; today?: boolean }) {
  const { lang, w } = useWords();
  const left = daysLeft(b.date), t = tourOf(b, catalog), map = mapUrl(b.tour);
  const city = t ? placeHours(t, lang) : cityName(b.city, "", lang);
  const small = b.proposed_date ? w("newTime") : b.status === "pending" ? w("waiting") : today && b.tour?.meeting_point ? meetingPlace(b.tour, lang) : city;
  return (
    <article className={`nK_ ${today ? "td" : ""}`}>
      <CabLink className="hit" to={{ page: "trip", b: b.id }} label={w("bookingIs", `${nameOf(b, lang)}, ${whenOf(b, lang)}`)}>{null}</CabLink>
      {left > 1 ? <small className="lf_">{inDays(left, lang)}</small> : null}
      <h2>{whenOf(b, lang)}</h2>
      <p>{nameOf(b, lang)}</p>
      <div className="w">
        <Pic src={b.guide.photo_url} name={b.guide.name} />
        <span><b>{first(b.guide.name)}</b>{small ? <small>{small}</small> : null}</span>
        {unread ? <em className="ub cu" role="img" aria-label={w("newMessage")}><Icon n="chat" />{unread}</em> : null}
      </div>
      {today ? (
        <>
          <div className="a">
            {map ? <a href={map} target="_blank" rel="noopener noreferrer"><Icon n="pin" />{w("route")}</a> : null}
            <CabLink to={{ page: "trip", b: b.id }}><Icon n="chat" />{w("chat")}</CabLink>
          </div>
          <Here id={b.id} />
        </>
      ) : null}
    </article>
  );
}

export function BookingCards({ mine, catalog }: { mine: Mine; catalog: Catalog }) {
  const { w } = useWords();
  const [lead, ...rest] = mine.next;
  if (!lead) return null;
  return (
    <>
      <BookingCard b={lead} catalog={catalog} unread={mine.unread(lead.id)} today={mine.today} />
      {lead.status === "confirmed" ? <NearTour places={catalog.places} at={{ lat: lead.tour?.meeting_lat ?? null, lng: lead.tour?.meeting_lng ?? null }} day={lead.date} time={lead.start_time} minutes={lead.minutes} /> : null}
      {rest.length ? (
        <div className="nBs">
          {rest.slice(0, 2).map((b) => <BookingCard key={b.id} b={b} catalog={catalog} unread={mine.unread(b.id)} />)}
          {rest.length > 2 ? <CabLink className="nB" to={{ page: "trip" }}>{w("allBookings")} {mine.next.length}</CabLink> : null}
        </div>
      ) : null}
    </>
  );
}

/** Stars, then a few words. `sent` lets the card above thank the visitor. */
export function Rate({ b, sent, setSent }: { b: MyTrip; sent: boolean; setSent: (v: boolean) => void }) {
  const { w } = useWords();
  const client = useQueryClient();
  const post = useServerFn(submitReview);
  const [stars, setStars] = useState(0), [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await post({ data: { bookingId: b.id, rating: stars, comment: text.trim(), photos: [] } });
      setSent(true); // the card stays with a thank-you until the next visit
      void client.invalidateQueries({ queryKey: ["tours"] });
    } catch { toast.error(w("notSent")); }
    finally { setBusy(false); }
  };
  return (
    <>
      <div className="rvs" role="group" aria-label={w("grade")}>
        {[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" aria-label={w("outOf5", i)} aria-pressed={i <= stars} disabled={sent} onClick={() => setStars(i)}><Icon n="star" /></button>)}
      </div>
      {sent ? (text.trim() ? <p className="rvt">{text.trim()}</p> : null) : stars ? (
        <>
          <textarea rows={3} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder={w("reviewHint")} aria-label={w("reviewHint")} />
          <button type="button" className="bt" disabled={busy} onClick={() => void send()}>{w("sendReview")}</button>
        </>
      ) : null}
    </>
  );
}

export function ReviewCard({ b, catalog }: { b: MyTrip; catalog: Catalog }) {
  const { lang, w } = useWords();
  const [sent, setSent] = useState(false);
  const t = tourOf(b, catalog);
  const share = useShareTour({ slug: b.tour?.slug ?? "", title: nameOf(b, lang), cover_url: b.tour?.cover_url ?? null, duration_hours: t?.hours ?? null, short_description: t?.hook }, b.guide);
  return (
    <article className="b w6 au bkd rvw">
      <CabLink className="bkh" to={{ page: "trip", b: b.id }}><small><Icon n="ok" />{w("tourDone")}, {longDate(b.date, lang)}</small><h2>{nameOf(b, lang)}</h2></CabLink>
      <div className="rvg"><Pic src={b.guide.photo_url} name={b.guide.name} /><span aria-live="polite"><b>{first(b.guide.name)}</b><small>{w(sent ? "reviewSent" : "rateTour")}</small></span></div>
      <Rate b={b} sent={sent} setSent={setSent} />
      {b.code ? <CabLink className="bkg" to={{ page: "trip", b: b.id, w: "memory" }}><Pic src={b.photo ?? b.tour?.cover_url} name={nameOf(b, lang)} /><span><b>{w("memory")}</b><small>{w("memoryNote")}</small></span><Icon n="go" /></CabLink> : null}
      {b.tour ? <button type="button" className="bt s" {...share}><Icon n="shr" />{w("share")}</button> : null}
    </article>
  );
}

/** The guide cancelled: other tours that are free on the same day in the same city. */
export function LostCard({ b, catalog, open }: { b: MyTrip; catalog: Catalog; open: Open }) {
  const { lang, w } = useWords();
  const t = tourOf(b, catalog);
  const others = catalog.tours.filter((x) => x.citySlug === (t?.citySlug ?? b.city) && x.slug !== b.tour?.slug && x.guide.name !== first(b.guide.name) && freeDays(x, b.date, b.date).length).slice(0, 3);
  const line = (x: Tour) => [x.guide.name, (x.free?.days[b.date] ?? []).map(hm).join(", "), priceText(x, lang)].filter(Boolean).join(", ");
  const why = b.reason?.trim().replace(/[.\s]+$/, "");
  return (
    <article className="b w6 au bkd gx_">
      <div className="bkh"><small className="bwt"><Icon n="cal" />{w("guideCant")}<i>{shortDate(b.date, lang)}</i></small><h2>{nameOf(b, lang)}</h2></div>
      <p className="nt">{why ? w("reason", why[0]!.toLowerCase() + why.slice(1)) : w("bookingOff")}</p>
      {others.length ? <b className="gx_b">{w("freeThatDay")}</b> : null}
      {others.map((x) => <a key={x.id} className="row" href={`/tours/${x.slug}`} onClick={soft(() => open({ tour: x, day: b.date }))}><Pic src={x.cover} name={x.name} /><span><b>{x.name}</b><small>{line(x)}</small></span><Icon n="go" /></a>)}
      {t ? <a className="bt s" href={`/tours/${t.slug}`} onClick={soft(() => open({ tour: t }))}>{w("anotherDay", first(b.guide.name))}</a> : null}
      <button type="button" className="g_m" onClick={() => set({ hidden: [...get().hidden, b.id] })}>{w("hide")}</button>
    </article>
  );
}
