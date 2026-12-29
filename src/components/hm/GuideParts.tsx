import { createContext, useContext, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { sendMessage } from "@/lib/messages.functions";
import { maskContacts } from "@/lib/mask-contacts";
import { titleOf } from "@/components/home/share";
import type { Lang } from "@/lib/i18n";
import { cap, cityName, CITY_PHOTO, count, dayTitle, daysLeft, hm, Icon, inDays, languageName, shortMonth, weekday, word } from "./base";
import { answer, clashes, guestName, neighbour, people, startsAt, type Answer, type GuideState } from "./guide-data";
import type { GuideWord, Say } from "./guide-words";
import { get, set, useStore } from "./store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;
export const VIEWS = ["calendar", "tours", "new", "bookings", "earnings", "payouts", "tips", "reviews", "profile", "documents", "free", "card", "share", "bells", "help", "support", "events", "timeoff", "ai", "places", "referral"] as const;
export type View = (typeof VIEWS)[number];
/** `id`: a booking, a tour or a day; `w`: a smaller window inside the page. */
export type At = { view?: View; id?: string; w?: string };

export type City = { id: string; slug: string; name: string; lat?: number | null; lng?: number | null };
export type Desk = { g: GuideState; uid: string; lang: Lang; say: Say; cities: City[]; reload: () => Promise<void> };
export const DeskContext = createContext<Desk | null>(null);
export const useDesk = () => useContext(DeskContext)!;

export function GoLink({ to, className, label, children, replace, current, onClick }: { to: At; className?: string; label?: string; children?: ReactNode; replace?: boolean; current?: boolean; onClick?: () => void }) {
  return <Link to="/guide" search={to as never} replace={replace} resetScroll={false} className={className} aria-label={label} aria-current={current ? "page" : undefined} onClick={onClick}>{children}</Link>;
}

export const cityOf = (cities: City[], id: string | null | undefined, lang: Lang) => { const c = cities.find((x) => x.id === id); return c ? cityName(c.slug, c.name, lang) : ""; };
export const coverOf = (t: Any, cities: City[]): string | null => t?.cover_url || CITY_PHOTO[cities.find((c) => c.id === t?.city_id)?.slug ?? ""] || null;
export const nameOf = (b: Any, lang: Lang) => titleOf(b.tours, lang, b.experience || "");
export const tourName = (t: Any, lang: Lang, say: Say) => titleOf(t, lang) || say("newTour");
export const whoOf = (b: Any, lang: Lang) => `${guestName(b)}, ${count(people(b), "person", lang)}`;
export const langIn = (b: Any, lang: Lang) => (b.language ? languageName(b.language, lang) : "");
export const whenOf = (b: Any, lang: Lang) => [dayTitle(b.date, lang), b.start_time && hm(b.start_time)].filter(Boolean).join(", ");
export const noteOf = (b: Any) => maskContacts(b.notes || "").trim();

/** One action at a time; `false` or an error says "It didn't work". */
export function useBusy() {
  const { say } = useDesk();
  const [busy, setBusy] = useState("");
  const run = async (key: string, f: () => Promise<boolean | void>) => {
    if (busy) return;
    setBusy(key);
    try { if ((await f()) === false) toast.error(say("failed")); } catch { toast.error(say("failed")); }
    setBusy("");
  };
  return { busy, run };
}

export function useAnswer(b: Any) {
  const { say } = useDesk();
  const [busy, setBusy] = useState("");
  const act = async (a: Answer, more?: Parameters<typeof answer>[2]) => {
    if (busy) return false;
    setBusy(a);
    const r = await answer(b, a, more);
    setBusy("");
    if (r !== "ok") toast.error(say(r === "TimeTaken" ? "taken" : r === "NotChanged" ? "changed" : "failed"));
    return r === "ok";
  };
  return { busy, act };
}

export const Chips = ({ label, children }: { label?: string; children: ReactNode }) => <div className="chips" role="group" aria-label={label}>{children}</div>;
export const Chip = ({ on, onClick, children, disabled }: { on?: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) => <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick}>{children}</button>;

const HOURS = Array.from({ length: 13 }, (_, i) => `${String(i + 7).padStart(2, "0")}:00`);
const WHY: GuideWord[] = ["no1", "no2", "no3"];

/** The answer to a request: accept, another time of the same day, refuse with a reason. */
export function AnswerBox({ b }: { b: Any }) {
  const { g, lang, say } = useDesk();
  const { busy, act } = useAnswer(b);
  const [mode, setMode] = useState<"" | "time" | "no">(""), [pick, setPick] = useState("");
  const go = (m: typeof mode) => { setMode(m); setPick(""); };
  if (b.proposed_date) return <p className="g_w"><Icon n="clk" />{say("offered", { w: [dayTitle(b.proposed_date, lang), b.proposed_time && hm(b.proposed_time)].filter(Boolean).join(", "), n: guestName(b) })}</p>;
  if (mode) {
    const time = mode === "time", len = b.duration_minutes || 120;
    const send = async () => { if (await act(time ? "propose" : "decline", time ? { date: b.date, time: pick } : { reason: say(pick as GuideWord) })) go(""); };
    return (
      <>
        <div className="g_f">
          <b>{time ? `${say("otherTime")}, ${dayTitle(b.date, lang)}` : say("whyNo", { n: guestName(b) })}</b>
          <Chips label={say(time ? "otherTime" : "refuse")}>
            {time ? HOURS.filter((h) => !clashes(g, b.date, h, len, b.id) && startsAt(b.date, h) > Date.now() + 3600000 && h !== b.start_time?.slice(0, 5)).map((h) => <Chip key={h} on={pick === h} onClick={() => setPick(h)}>{h}</Chip>)
              : WHY.map((k) => <Chip key={k} on={pick === k} onClick={() => setPick(k)}>{say(k)}</Chip>)}
          </Chips>
        </div>
        <div className="two"><button type="button" className="bt s" onClick={() => go("")}>{say("back")}</button><button type="button" className="bt" disabled={!pick || !!busy} onClick={() => void send()}>{say(time ? "offer" : "refuse")}</button></div>
      </>
    );
  }
  return (
    <>
      <button type="button" className="bt g_y" disabled={!!busy} onClick={() => void act("accept")}>{say("accept")}<Icon n="ok" /></button>
      <div className="two"><button type="button" className="bt s" onClick={() => go("time")}>{say("otherTime")}</button><button type="button" className="bt s g_n" onClick={() => go("no")}>{say("refuse")}</button></div>
    </>
  );
}

/** What else the guide has that day. */
export function NearLine({ b }: { b: Any }) {
  const { g, lang, say } = useDesk();
  const n = neighbour(g, b), gap = n ? Math.max(0, n.gap) : 0;
  const len = [Math.floor(gap / 60) ? `${Math.floor(gap / 60)} ${say("h")}` : "", gap % 60 ? `${gap % 60} ${say("m")}` : ""].filter(Boolean).join(" ") || count(0, "hour", lang);
  return <p className="gn_"><span><Icon n="cal" />{n ? say("sameDay", { n: nameOf(n.other, lang), h: hm(n.other.start_time), g: len }) : say("noOther")}</span></p>;
}

/** «Я на месте»: tells the guests in the chat, once. */
export function useHere(id: string) {
  const { lang, say } = useDesk();
  const { here } = useStore();
  const send = useServerFn(sendMessage);
  const [busy, setBusy] = useState(false);
  const press = async () => {
    setBusy(true);
    try { await send({ data: { booking_id: id, body: word(lang, "hereMessage") } }); set({ here: [...get().here, id] }); return true; }
    catch { toast.error(say("failed")); return false; }
    finally { setBusy(false); }
  };
  return { here: here.includes(id), busy, press };
}

/** A booking as a card with a date tile; gold while it waits for an answer. */
export function BookingRow({ b, state }: { b: Any; state?: string }) {
  const { g, lang, say } = useDesk();
  const wait = b.status === "pending", left = daysLeft(b.date), unread = g.unread[b.id] ?? 0;
  const day = left > 1 ? inDays(left, lang) : left < 0 ? cap(weekday(b.date, lang)) : dayTitle(b.date, lang);
  const when = [day, b.start_time && hm(b.start_time)].filter(Boolean).join(", "), title = nameOf(b, lang), who = whoOf(b, lang);
  const tag = wait ? say("newReq") : state;
  return (
    <article className={`bq_ ${wait ? "bq_w" : ""}`}>
      <div className="bq_r">
        <GoLink className="hit" to={{ view: "bookings", id: b.id }} label={[when, title, tag, who].filter(Boolean).join(". ")} />
        <span className="bq_d"><small>{weekday(b.date, lang)}</small><b>{Number(b.date.slice(8, 10))}</b><small>{shortMonth(b.date, lang)}</small></span>
        <span className="bq_t"><b>{when}</b><strong>{title}</strong><span><em className={`bq_s ${wait ? "w" : "k"}`}>{tag ?? who}</em><small>{tag ? who : ""}</small></span></span>
        {unread ? <em className="ub" role="img" aria-label={say("newN", { n: unread })}>{unread}</em> : <Icon n="go" />}
      </div>
    </article>
  );
}

/** One section of a form that opens and closes. */
export function Fold({ on, toggle, art, title, sub, warn, children }: { on: boolean; toggle: () => void; art: ReactNode; title: string; sub?: string; warn?: boolean; children: ReactNode }) {
  return (
    <section className={on ? "on" : undefined}>
      <button type="button" aria-expanded={on} onClick={toggle}>{art}<span><b>{title}</b>{sub ? <small className={warn ? "bwt" : undefined}>{sub}</small> : null}</span><Icon n="dn" /></button>
      {on ? <div className="fm">{children}</div> : null}
    </section>
  );
}
