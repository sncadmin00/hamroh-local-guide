import { meetingPlace } from "@/lib/meeting-place";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { MeetMap } from "@/components/home/MeetMap";
import { download, mapUrl } from "@/components/home/share";
import { getBookingPdfShareUrl } from "@/lib/booking-pdf.functions";
import { getMessageThread, sendMessage } from "@/lib/messages.functions";
import { cancelBookingAsClient, respondToProposal, type MyTrip } from "@/lib/my-bookings.functions";
import { addDays, cap, cityName, count, dayTitle, first, hm, Icon, inDays, daysLeft, languageName, longDate, money, Pic, todayIso, useWords } from "./base";
import { Here, nameOf, Rate, tourOf, whenOf } from "./Bookings";
import { CabLink } from "./cab";
import { useCabWords } from "./cab-words";
import type { Room } from "./Cabinet";
import { placeHours, soft } from "./Cards";
import { MsgForm } from "./MsgForm";
import { isOff, isPast, offWord } from "./MyTrips";

const HOUR = 3600000;
const startOf = (b: MyTrip) => Date.parse(`${b.date}T${b.start_time ? hm(b.start_time) : "00:00"}:00+05:00`);
/** Free until 48 hours before the start; a request without an answer can always be taken back. */
const isFree = (b: MyTrip) => b.status === "pending" || startOf(b) - Date.now() >= 48 * HOUR;
const freeUntil = (b: MyTrip) => ({ day: addDays(b.date, -2), time: b.start_time ? hm(b.start_time) : "" });

export const plusMinutes = (t: string, n: number) => { const [h, m] = t.split(":").map(Number), x = (h! * 60 + m! + n) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };

export function useThread(id: string) {
  const client = useQueryClient();
  const load = useServerFn(getMessageThread), post = useServerFn(sendMessage);
  const key = ["message-thread", id];
  const q = useQuery({ queryKey: key, queryFn: () => load({ data: { booking_id: id } }), refetchInterval: 20_000 });
  const n = q.data?.messages.length;
  useEffect(() => {
    const channel = supabase.channel(`booking_messages:${id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "booking_messages", filter: `booking_id=eq.${id}` }, () => void client.invalidateQueries({ queryKey: ["message-thread", id] }))
      .subscribe();
    return () => void supabase.removeChannel(channel);
  }, [id, client]);
  // Loading a conversation marks it read, so the counters follow it.
  useEffect(() => { if (n !== undefined) void client.invalidateQueries({ queryKey: ["message-threads"] }); }, [n, client]);
  const send = async (body: string) => { await post({ data: { booking_id: id, body } }); await client.invalidateQueries({ queryKey: ["message-thread", id] }); };
  return { q, send };
}

export function BookingPage({ b, data: { catalog, mine }, open }: Room & { b: MyTrip }) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const client = useQueryClient();
  const { q, send } = useThread(b.id);
  const answer = useServerFn(respondToProposal), pdf = useServerFn(getBookingPdfShareUrl);
  const [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const pane = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null), seen = useRef(0);
  const n = q.data?.messages.length ?? 0;
  // The page opens at its top; only a message that comes while it is open moves it down.
  useEffect(() => { if (seen.current && n > seen.current) end.current?.scrollIntoView({ block: "end" }); seen.current = n; }, [n]);

  const t = tourOf(b, catalog), off = isOff(b), past = isPast(b), left = daysLeft(b.date), map = mapUrl(b.tour);
  const day = !off && !past && b.status === "confirmed" && b.date === todayIso();
  const status = off ? c(offWord(b)) : past ? w("tourDone") : b.proposed_date ? w("newTime") : b.status === "pending" ? w("waiting") : left > 1 ? inDays(left, lang) : c("confirmed");
  const hours = b.minutes ? count(Math.round((b.minutes / 60) * 10) / 10, "hour", lang) : "";
  const time = b.start_time ? hm(b.start_time) : "";
  const line = [time && b.minutes ? `${time}–${plusMinutes(time, b.minutes)}` : time, hours].filter(Boolean).join(", ");
  const who = [count(b.guests, "person", lang), b.language ? languageName(b.language, lang) : ""].filter(Boolean).join(", ");

  const reply = async (accept: boolean) => {
    setBusy(true);
    try { await answer({ data: { id: b.id, accept } }); toast(c(accept ? "confirmed" : "refused")); }
    catch (e) { const m = (e as Error).message; toast.error(c(/TIME_(CONFLICT|BLOCKED)/.test(m) ? "taken" : /PAST_TIME/.test(m) ? "gone" : /NOT_CHANGED/.test(m) ? "stale" : "failed")); }
    finally { setBusy(false); void client.invalidateQueries({ queryKey: ["my-bookings"] }); }
  };
  const save = async () => {
    setBusy(true);
    try {
      const { url } = await pdf({ data: { id: b.id } });
      const { pathname, search } = new URL(url), r = await fetch(`${pathname}${search}&locale=${lang}`);
      if (!r.ok) throw new Error(String(r.status));
      download(await r.blob(), `hamroh-booking-${b.id.slice(0, 8)}.pdf`);
    }
    catch { toast.error(c("failed")); }
    finally { setBusy(false); }
  };
  const guideFace = <><Pic src={b.guide.photo_url} name={b.guide.name} /><span><b>{first(b.guide.name)}</b><small>{cityName(b.city, "", lang)}</small></span></>;
  return (
    <>
      <div className="scr" ref={pane}>
        <div className="tch">
          <small>{status}</small><h2>{[dayTitle(b.date, lang), time].filter(Boolean).join(", ")}</h2><p>{nameOf(b, lang)}</p>
          {day ? <div className="a">{map ? <a href={map} target="_blank" rel="noopener noreferrer"><Icon n="pin" />{w("route")}</a> : null}<Here id={b.id} short /></div> : null}
        </div>
        <div className="tci">
          <div className="cL">
            {b.proposed_date && b.status === "pending" && !b.over ? (
              <div className="cn_m">
                <b>{[longDate(b.proposed_date, lang), b.proposed_time && hm(b.proposed_time)].filter(Boolean).join(", ")}</b><small>{b.proposed_note || w("newTime")}</small>
                <div className="wn_b"><button type="button" className="bt s" disabled={busy} onClick={() => void reply(false)}>{c("refuse")}</button><button type="button" className="bt" disabled={busy} onClick={() => void reply(true)}>{c("agree")}</button></div>
              </div>
            ) : null}
            {off && b.reason?.trim() ? <p className="nt">{b.reason.trim()}</p> : null}
            {past ? (
              <div className="hm-rate">
                {b.canReview && !b.reviewed ? <Rate b={b} sent={sent} setSent={setSent} /> : null}
                {b.code ? <CabLink className="nB" to={{ page: "trip", b: b.id, w: "memory" }}><Icon n="img" />{w("memory")}</CabLink> : null}
              </div>
            ) : !off && b.tour?.meeting_point ? (
              <div className="bm"><div className="hm-map" inert><MeetMap lat={b.tour.meeting_lat} lng={b.tour.meeting_lng} lang={lang} /></div><span><Icon n="pin" /><b>{meetingPlace(b.tour, lang)}</b></span><CabLink className="hit" to={{ page: "trip", b: b.id, w: "map" }} label={`${w("meeting")}: ${b.tour.meeting_point}`}>{null}</CabLink></div>
            ) : null}
            <div className="tcf">
              {line ? <p><Icon n="clk" />{line}</p> : null}
              {who ? <p><Icon n="usr" />{who}</p> : null}
              {b.total ? <p><Icon n="wal" />{money(b.total, lang)}</p> : null}
            </div>
            {t ? <a className="trh" href={`/tours/${t.slug}`} onClick={soft(() => open({ tour: t }))}><Pic src={t.cover} name={t.name} /><span><b>{c("programme")}</b><small>{placeHours(t, lang)}</small></span><Icon n="go" /></a> : null}
            {b.status === "confirmed" || b.status === "completed" ? <button type="button" className="nB pdf_" disabled={busy} onClick={() => void save()}><Icon n="doc" />{c("pdf")}</button> : null}
            {!off && !past ? <CabLink className="trl r" to={{ page: "trip", b: b.id, w: "cancel" }}>{c(b.status === "pending" ? "withdraw" : "cancel")}</CabLink> : null}
          </div>
          <div className="cR">
            {b.guide.slug ? <a className="cth" href={`/guides/${b.guide.slug}`} onClick={soft(() => open({ guide: { slug: b.guide.slug! } }))}>{guideFace}</a> : <div className="cth">{guideFace}</div>}
            <div className="ms" role="log" aria-busy={q.isPending}>
              {q.isError ? <small className="nt">{w("loadError")}</small> : q.data?.messages.map((m) => <p key={m.id} className={m.sender_role === q.data.role ? "me" : undefined}>{m.body}</p>)}
              <div ref={end} />
            </div>
          </div>
        </div>
      </div>
      {mine.all.length ? <MsgForm send={send} /> : null}
    </>
  );
}

export function CancelPage({ b, data: { mine }, go }: Room & { b: MyTrip }) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const client = useQueryClient();
  const cancel = useServerFn(cancelBookingAsClient), post = useServerFn(sendMessage);
  const [why, setWhy] = useState(""), [busy, setBusy] = useState(false);
  const pending = b.status === "pending", free = isFree(b), until = freeUntil(b), guide = first(b.guide.name);
  const at = [longDate(until.day, lang), until.time].filter(Boolean).join(", ");
  const back = () => go({ page: "trip", b: b.id }, true);
  const run = async (f: () => Promise<unknown>, done: () => void) => { setBusy(true); try { await f(); done(); } catch { toast.error(c("failed")); } finally { setBusy(false); } };
  return (
    <div className="scr"><div className="tci">
      <small className="nt">{nameOf(b, lang)}, {whenOf(b, lang)}</small>
      <h2>{c(pending ? "withdrawQ" : "cancelQ")}</h2>
      <div className={`cn_t ${free ? "" : "late"}`}><Icon n={free ? "ok" : "clk"} /><span><b>{c(pending ? "notYet" : free ? "isFree" : "under48")}</b><small>{pending ? c("anyTime") : free ? c("freeUntil", at) : c("freeEnded", at, guide)}</small></span></div>
      {pending ? null : <div className="cn_m"><b>{c("canMove")}</b><small>{c("moveNote")}</small><button type="button" className="bt s" disabled={busy} onClick={() => void run(() => post({ data: { booking_id: b.id, body: c("askDayText") } }), () => { void client.invalidateQueries({ queryKey: ["message-thread", b.id] }); back(); })}>{c("askDay")}</button></div>}
      <small className="nt">{c("reason")}</small>
      <div className="chips" role="group" aria-label={c("reason")}>{(["why1", "why2", "why3", "why4"] as const).map((k) => <button key={k} type="button" aria-pressed={why === c(k)} onClick={() => setWhy(why === c(k) ? "" : c(k))}>{c(k)}</button>)}</div>
      <button type="button" className="bt cn_x" disabled={busy} onClick={() => void run(() => cancel({ data: { id: b.id, reason: why || undefined } }), () => { toast(c("cancelled", guide)); mine.retry(); go({ page: "trip" }, true); })}>{c(pending ? "withdraw" : "cancel")}</button>
      <button type="button" className="bt s" onClick={back}>{c("keep")}</button>
      <small className="nt hm-c">{c("getsMessage", guide)}</small>
    </div></div>
  );
}

export function MapPage({ b }: { b: MyTrip }) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const t = b.tour, google = mapUrl(t), pin = t?.meeting_lat != null && t.meeting_lng != null;
  const yandex = !t ? "" : pin ? `https://yandex.com/maps/?ll=${t.meeting_lng},${t.meeting_lat}&pt=${t.meeting_lng},${t.meeting_lat}&z=17&l=map` : `https://yandex.com/maps/?text=${encodeURIComponent(t.meeting_point ?? "")}`;
  return (
    <div className="scr">
      {pin ? <div className="tcm" aria-hidden="true" inert><MeetMap lat={t.meeting_lat} lng={t.meeting_lng} lang={lang} /></div> : null}
      <div className="tci">
        <small className="nt">{[whenOf(b, lang), first(b.guide.name)].join(", ")}</small>
        <h2>{cap(meetingPlace(t, lang) || w("meeting"))}</h2>
        {google ? <a className="bt" href={google} target="_blank" rel="noopener noreferrer">{c("google")}</a> : null}
        {google ? <a className="bt s" href={yandex} target="_blank" rel="noopener noreferrer">{c("yandex")}</a> : null}
        {pin ? <p className="cr">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></p> : null}
      </div>
    </div>
  );
}
