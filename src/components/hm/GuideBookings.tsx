import { useEffect, useRef, useState } from "react";
import { Icon, digits, hm, longDate, Obj, shortDate, todayIso, useWords, word } from "./base";
import { MeetMap } from "@/components/home/MeetMap";
import { mapUrl } from "@/components/home/share";
import { maskContacts } from "@/lib/mask-contacts";
import { toast } from "sonner";
import { active, bookingMoney, cashDue, guestName, hook, isOver, isStarted, lapsed, loadGuide, passed, setOff } from "./guide-data";
import { useCabWords } from "./cab-words";
import { useThread } from "./BookingWindow";
import { Mic } from "./dictate";
import { MsgForm } from "./MsgForm";
import type { GuideWord } from "./guide-words";
import { AnswerBox, BookingRow, Chip, Chips, GoLink, langIn, nameOf, NearLine, noteOf, useAnswer, useDesk, useHere, whenOf, whoOf, type Any } from "./GuideParts";

export function BookingsPage() {
  const { g, lang, say } = useDesk();
  const { w } = useWords();
  const { c } = useCabWords();
  const [q, setQ] = useState("");
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hit = (b: Any) => { const s = `${guestName(b)} ${nameOf(b, lang)} ${b.date} ${longDate(b.date, lang)} ${shortDate(b.date, lang)} ${b.start_time ?? ""}`.toLowerCase(); return words.every((x) => s.includes(x)); };
  const now = active(g), old = passed(g), gone = g.bookings.filter((b) => ["cancelled", "declined"].includes(b.status));
  const live = [...now.filter((b) => b.status === "pending"), ...now.filter((b) => b.status !== "pending")].filter(hit), past = old.filter(hit), off = gone.filter(hit);
  const thin = (b: Any) => <GoLink key={b.id} className="g_e" to={{ view: "bookings", id: b.id }}><b>{shortDate(b.date, lang)}</b><span><b>{nameOf(b, lang)}</b><small>{whoOf(b, lang)}</small></span><Icon n="go" /></GoLink>;
  if (!now.length && !old.length && !gone.length) return <div className="scr"><div className="in"><div className="tr0"><Obj n="klyuch" /><p>{c("noBookings")}</p></div></div></div>;
  return (
    <div className="scr"><div className="in c2">
      <h2>{say("bookings")}</h2>
      <div className="cL">
        <div className="fs_"><form role="search" onSubmit={(e) => e.preventDefault()}><button className="go" aria-label={say("find")}><Icon n="find" /></button><input value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" maxLength={120} enterKeyHint="search" placeholder={say("find")} aria-label={say("find")} /><Mic text={() => ""} set={setQ} /></form></div>
        <div className="bq_l">{live.map((b) => <BookingRow key={b.id} b={b} state={b.status === "confirmed" ? say("sure") : undefined} />)}</div>
        {!live.length && !past.length && !off.length ? <p className="nt" role="status">{say("noFind")}</p> : null}
      </div>
      <div className="cR">
        {past.length ? <><h3>{say("past")}</h3><div className="g_x">{past.map(thin)}</div></> : null}
        {off.length ? <><h3>{say("cancelled")}</h3><div className="g_x">{off.map(thin)}</div></> : null}
      </div>
    </div></div>
  );
}

const WHY: GuideWord[] = ["cant1", "cant2", "cant3", "no3"];

/** A booking as the guide sees it: the answer, the place, the chat and ready phrases. */
export function GuideBooking({ b }: { b: Any }) {
  const { uid, lang, say, g } = useDesk();
  const { w } = useWords();
  const { c } = useCabWords();
  const { q, send } = useThread(b.id);
  const here = useHere(b.id);
  const [trip, setTrip] = useState(false), [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null), seen = useRef(0), pane = useRef<HTMLDivElement>(null);
  const n = q.data?.messages.length ?? 0;
  useEffect(() => { if (seen.current && n > seen.current) end.current?.scrollIntoView({ block: "end" }); seen.current = n; }, [n]);
  // Opening the chat marks it read, so the counters on the other pages follow.
  const unread = g.unread[b.id] ?? 0;
  useEffect(() => { if (unread && q.isSuccess) void loadGuide(); }, [unread, q.isSuccess]);
  const over = isOver(b), late = b.status === "expired" || lapsed(b), wait = b.status === "pending" && !late, ok = b.status === "confirmed" || b.status === "completed";
  const today = b.date === todayIso() && b.status === "confirmed" && !over, closed = ["cancelled", "declined", "expired"].includes(b.status);
  useEffect(() => { let on = true; if (ok) hook("guide-trip-link", { booking_id: b.id }).then((r) => { if (on && r.json?.url) setTrip(true); }).catch(() => {}); return () => { on = false; }; }, [b.id, ok]);
  const status = over && ok ? say("over") : late ? c("nExpired") : wait ? say("newReq") : b.status === "confirmed" ? say("sure") : b.status === "cancelled" ? say("off1") : say("changed");
  const place = maskContacts(b.tours?.meeting_point || ""), map = mapUrl(b.tours), point = b.tours?.meeting_lat != null, note = noteOf(b), due = late ? 0 : cashDue(b);
  const quick = async (text: string) => { if (busy) return; setBusy(true); try { await send(text); } catch { toast.error(say("failed")); } setBusy(false); };
  return (
    <>
      <div className="scr" ref={pane}>
        <div className="tch">
          <small>{status}</small><h2>{whenOf(b, lang)}</h2><p>{nameOf(b, lang)}</p>
          {today ? <div className="a">{map ? <a href={map} target="_blank" rel="noopener noreferrer"><Icon n="pin" />{w("route")}</a> : null}<button type="button" disabled={here.here || here.busy} onClick={() => void here.press().then((r) => { if (r) void q.refetch(); })}><Icon n={here.here ? "ok" : "pin"} />{say(here.here ? "guestsKnow" : "here")}</button></div> : null}
        </div>
        <div className="tci">
          <div className="cL">
            {wait ? <div className="gbk_"><NearLine b={b} /><AnswerBox b={b} /></div> : null}
            {place ? <div className="bm">{point ? <div className="hm-map" inert><MeetMap lat={b.tours.meeting_lat} lng={b.tours.meeting_lng} lang={lang} /></div> : null}<span><Icon n="pin" /><b>{place}</b></span>{map ? <a className="hit" href={map} target="_blank" rel="noopener noreferrer" aria-label={`${w("meeting")}: ${place}`} /> : null}</div> : null}
            <div className="tcf">
              <p><Icon n="usr" />{[whoOf(b, lang), langIn(b, lang)].filter(Boolean).join(", ")}</p>
              <p><Icon n="wal" />{say("sum")}: {digits(bookingMoney(b).tour, lang)} {say("uzs")}</p>
              {due ? <p><Icon n="ok" />{say("collect", { p: `${digits(due, lang)} ${say("uzs")}` })}</p> : null}
            </div>
            {trip ? <GoLink className="nB" to={{ view: "share", id: b.id }}><Icon n="shr" />{say(over ? "memory" : "invite")}</GoLink> : null}
            {b.status !== "confirmed" ? null : isStarted(b) ? <GoLink className="nB" to={{ view: "support" }}><Icon n="chat" />{w("support")}</GoLink> : <GoLink className="trl r" to={{ view: "bookings", id: b.id, w: "cancel" }}>{say("cant")}</GoLink>}
          </div>
          <div className="cR">
            <div className="cth"><i className="g_a" aria-hidden="true">{guestName(b)[0]}</i><span><b>{guestName(b)}</b><small>{langIn(b, lang)}</small></span></div>
            <div className="ms" role="log" aria-busy={q.isPending}>
              {note ? <p>{note}</p> : null}
              {q.isError ? <small className="nt">{w("loadError")}</small> : q.data?.messages.map((m) => <p key={m.id} className={m.sender_id === uid ? "me" : undefined}>{maskContacts(m.body)}</p>)}
              <div ref={end} />
            </div>
            {b.status === "confirmed" && !over ? <Chips label={c("message")}><Chip disabled={busy} onClick={() => void quick(say("late10"))}>{say("late10")}</Chip><Chip disabled={busy} onClick={() => void quick(say("warm"))}>{say("warm")}</Chip></Chips> : null}
          </div>
        </div>
      </div>
      {closed ? null : <MsgForm send={send} />}
    </>
  );
}

/** «Не смогу провести»: the reason, and whether to close the day. */
export function CantPage({ b, back }: { b: Any; back: () => void }) {
  const { lang, say } = useDesk();
  const { busy, act } = useAnswer(b);
  const [why, setWhy] = useState<GuideWord | "">(""), [shut, setShut] = useState(true);
  const go = async () => { if (!why || !(await act("cancel", { reason: say(why) }))) return; if (shut && !(await setOff([b.date], true))) toast.error(say("failed")); back(); };
  return (
    <div className="scr"><div className="in fm gcn_">
      <small className="kk">{nameOf(b, lang)}, {[shortDate(b.date, lang), b.start_time && hm(b.start_time)].filter(Boolean).join(", ")}</small>
      <h2>{say("cantQ")}</h2><p>{say("cantSub")}</p>
      <b>{say("whyNo", { n: guestName(b) })}</b>
      <Chips>{WHY.map((k) => <Chip key={k} on={why === k} onClick={() => setWhy(k)}>{say(k)}</Chip>)}</Chips>
      <label className="hm-ck"><input type="checkbox" checked={shut} onChange={(e) => setShut(e.target.checked)} />{say("cantDay")}</label>
      <button type="button" className="bt cn_x" disabled={!why || !!busy} onClick={() => void go()}>{say("cantGo")}</button>
      <button type="button" className="bt s" onClick={back}>{say("keep")}</button>
    </div></div>
  );
}
