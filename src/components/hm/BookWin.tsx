import { meetingPlace } from "@/lib/meeting-place";
import { createPortal } from "react-dom";
import { useContext, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getBookingSource } from "@/hooks/useTrackSource";
import { trackEvent } from "@/lib/analytics";
import { createBooking } from "@/lib/booking.functions";
import { computeBasePriceClient, readTourPricingClient } from "@/lib/content-queries";
import { getCurrentOffer } from "@/lib/legal-offer.functions";
import type { MyTrip } from "@/lib/my-bookings.functions";
import { count, dayTitle, daysLeft, first, hm, Icon, languageName, longDate, money, Pic, useWords, weekday, word } from "./base";
import { nameOf } from "./Bookings";
import { CabContext } from "./cab";
import { useCabWords } from "./cab-words";
import { priceFor, type Tour } from "./catalog";
import { Over } from "./Header";
import { useLayer } from "./layers";
import { get, set } from "./store";

const COLOURS = ["#0a7c80", "#c9a24a", "#4aa3c7", "#e08a5b", "#8fd0c8"];
/** Confetti falls once; people who asked for less motion see none. */
const Confetti = () => <div className="wn_c" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ "--x": `${(i * 37) % 100}%`, "--s": `${((i * 13) % 10) / 14}s`, "--c": COLOURS[i % 5], "--d": `${((i * 29) % 60) - 30}px`, "--r": `${(i * 47) % 360}deg` } as CSSProperties} />)}</div>;

export function Win({ kind, title, close, children }: { kind: "ask" | "sent" | "yes" | "fd_"; title: string; close: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayer(true, close, box, true);
  // Straight into the page: inside a moving window a fixed layer would cover only that window.
  return createPortal(<Over><div id="win" data-hm-modal onClick={(e) => { if (e.target === e.currentTarget) close(); }}><div className={`wn_ ${kind}`} role="dialog" aria-modal="true" aria-label={title} ref={box}>{children}</div></div></Over>, document.body);
}
const Lines = ({ rows }: { rows: [string, ReactNode][] }) => <dl className="wn_d">{rows.filter((r) => r[1]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;

/** "Are you sure?", then "Request sent". Nothing is written before the visitor says yes. */
export function BookWin({ tour: t, day, time, guests, language, close, home }: { tour: Tour; day: string; time?: string; guests: number; language: string; close: () => void; home: () => void }) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const cab = useContext(CabContext), user = cab?.user;
  const client = useQueryClient();
  const send = useServerFn(createBooking), fetchOffer = useServerFn(getCurrentOffer);
  const offer = useQuery({ queryKey: ["current-offer"], queryFn: () => fetchOffer() });
  const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>;
  const known = (meta.full_name || meta.name || [meta.first_name, meta.last_name].filter(Boolean).join(" ")).trim();
  const [name, setName] = useState(""), [busy, setBusy] = useState(false), [bad, setBad] = useState(""), [done, setDone] = useState<{ id: string; status: string } | null>(null);

  const pricing = readTourPricingClient(t.row);
  const mode = pricing.available_modes.map((m) => ({ m, p: computeBasePriceClient(pricing, m, guests) })).filter((x): x is { m: typeof x.m; p: number } => x.p != null).sort((a, b) => a.p - b.p)[0]?.m;
  const price = priceFor(t, guests, language) ?? 0;
  const when = `${longDate(day, lang)}, ${weekday(day, lang)}`, at = time ? hm(time) : "";
  const start = Date.parse(`${day}T${at || "00:00"}:00+05:00`), free = start - Date.now() >= 48 * 3600000;

  if (t.row.guides?.user_id && t.row.guides.user_id === user?.id) return <Win kind="ask" title={c("ownTour")} close={close}><div className="wn_i"><h2>{c("ownTour")}</h2><button type="button" className="bt" onClick={close}>{c("ok")}</button></div></Win>;

  if (done) {
    const yes = done.status === "confirmed";
    const toBooking = () => cab?.open({ page: "trip", b: done.id });
    const inside = <p>{yes ? c("expects", t.guide.name, t.name) : c("sentText", t.name, [longDate(day, lang), at].filter(Boolean).join(", "))}</p>;
    return (
      <Win kind={yes ? "yes" : "sent"} title={c(yes ? "confirmed" : "sent")} close={home}>
        <div className="wn_h"><Pic src={t.cover} name={t.name} /><Confetti /><span><Icon n={yes ? "ok" : "go"} /></span></div>
        <div className="wn_i c_">
          <h2>{c(yes ? "confirmed" : "hooray")}</h2>
          {inside}
          {yes ? <Lines rows={[[w("day"), when], [w("time"), at], [c("meet"), meetingPlace(t.row, lang)]]} /> : (
            <>
              <ol className="wn_s"><li className="ok_">{c("sent")}</li><li className="now_" aria-current="step">{c("waits", t.guide.name)}</li><li>{c("confirmed")}</li></ol>
              <p className="nt">{c("notConfirmed")}</p>
            </>
          )}
          <button type="button" className="bt" onClick={home}>{c("ok")}</button>
          <button type="button" className="g_m" onClick={toBooking}>{c(yes ? "openBooking" : "viewRequest")}</button>
        </div>
      </Win>
    );
  }

  const go = async () => {
    const who = known || name.trim();
    if (!who) { setBad(c("yourName")); document.getElementById("hm-who")?.focus(); return; }
    if (!offer.data || !mode) { setBad(c("failed")); void offer.refetch(); return; }
    setBusy(true); setBad("");
    try {
      const row = await send({ data: {
        tour_id: t.id, slot_id: null, language: language || undefined, date: day, start_time: time, adults: guests, children: 0, pricing_mode: mode, group_category: null,
        customer_name: who, notes: "", source: getBookingSource(), locale: lang, offer_version: offer.data.version, offer_accepted: true as const, expected_total: price,
      } });
      trackEvent("booking_created", { tour_id: t.id, guide_id: t.guide.id, instant: row.status === "confirmed", total: price });
      if (row.status !== "confirmed") set({ sent: [...get().sent, row.id] });
      setDone(row);
      void client.invalidateQueries({ queryKey: ["my-bookings"] });
    } catch (e) {
      const m = (e as Error).message ?? "";
      if (/already booked|TIME_/i.test(m)) { toast.error(c("timeTaken")); void client.invalidateQueries({ queryKey: ["tours"] }); close(); }
      else if (/PRICE_CHANGED/.test(m)) { setBad(c("newPrice")); void client.invalidateQueries({ queryKey: ["tours"] }); void client.invalidateQueries({ queryKey: ["service-fee-rate"] }); }
      else { if (/offer has been updated/i.test(m)) void offer.refetch(); setBad(c("failed")); }
    } finally { setBusy(false); }
  };
  const [before, after] = c("offerNote", "\u0001").split("\u0001");
  return (
    <Win kind="ask" title={c("sure")} close={close}>
      <div className="wn_i">
        <h2>{c("sure")}</h2>
        <p className="wn_t">{t.name}</p>
        <Lines rows={[
          [w("day"), when], [w("time"), at], [w("guests"), String(guests)], [w("language"), languageName(language, lang)], [w("guide"), t.guide.name],
          [w("price"), price ? money(price, lang) : ""],
        ]} />
        {known ? null : <div className="fm"><label>{c("yourName")}<input id="hm-who" autoComplete="name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></label></div>}
        <p className="nt">{free ? w("freeCancel") : c("noFree")}</p>
        {bad ? <p className="hm-bad" role="alert">{bad}</p> : null}
        <div className="wn_b"><button type="button" className="bt s" onClick={close}>{c("no")}</button><button type="button" className="bt" disabled={busy || offer.isPending} onClick={() => void go()}>{c("yes")}</button></div>
        <small className="nt hm-c">{before}<a href="/offer" target="_blank">{c("offerName")}</a>{after}</small>
      </div>
    </Win>
  );
}

/** Shown once, when the guide has said yes to a request sent from this browser. */
export function YesWin({ b, close }: { b: MyTrip; close: () => void }) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const cab = useContext(CabContext);
  return (
    <Win kind="yes" title={c("confirmed")} close={close}>
      <div className="wn_h"><Pic src={b.photo ?? b.tour?.cover_url} name={nameOf(b, lang)} /><Confetti /><span><Icon n="ok" /></span></div>
      <div className="wn_i c_">
        <h2>{c("confirmed")}</h2>
        <p>{c("expects", first(b.guide.name), nameOf(b, lang))}</p>
        <Lines rows={[[w("day"), daysLeft(b.date) < 2 ? dayTitle(b.date, lang) : `${longDate(b.date, lang)}, ${weekday(b.date, lang)}`], [w("time"), b.start_time ? hm(b.start_time) : ""], [c("meet"), meetingPlace(b.tour, lang)]]} />
        <button type="button" className="bt" onClick={() => { close(); cab?.open({ page: "trip", b: b.id }); }}>{c("openBooking")}</button>
        <button type="button" className="g_m" onClick={close}>{word(lang, "close")}</button>
      </div>
    </Win>
  );
}
