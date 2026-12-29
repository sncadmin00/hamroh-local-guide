import { useEffect, useMemo, useRef, useState, type PointerEvent as Pt } from "react";
import { toast } from "sonner";
import { hm, cap, count, dayTitle, Icon, longDate, Pic, smooth, todayIso, weekday, WEEK } from "./base";
import { addOwn, bookingsOn, dropOwn, guestName, isOff, ownOn, people, saveNote, setOff, tashkentToday, type GuideState } from "./guide-data";
import { coverOf, GoLink, langIn, nameOf, useBusy, useDesk, whoOf } from "./GuideParts";

const FULL = {
  ru: ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"],
  uz: ["duşanba", "seşanba", "çorşanba", "payşanba", "juma", "şanba", "yakşanba"],
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
};
const MONTH = {
  ru: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
  uz: ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const longDay = (d: string, lang: keyof typeof FULL) => FULL[lang][WEEK.en.indexOf(weekday(d, "en"))];

/** One day of the living ribbon: a booked day carries the photo of the tour, a free one is an empty arch. */
export function DayFace({ day, on, picked, press }: { day: string; on: boolean; picked?: boolean; press: () => void }) {
  const { g, lang, say, cities } = useDesk();
  const items = [
    ...bookingsOn(g, day).map((b) => ({ id: b.id, h: b.start_time ? hm(b.start_time) : "", s: b.status === "pending" ? say("new1") : `${guestName(b)}, ${people(b)}`, wait: b.status === "pending", pic: coverOf(b.tours, cities), n: nameOf(b, lang), own: false })),
    ...ownOn(g, day).map((o) => ({ id: o.id, h: o.time, s: say("own"), wait: false, pic: null, n: o.name, own: true })),
  ].sort((a, b) => a.h.localeCompare(b.h));
  const off = isOff(g, day), note = !!g.notes[day];
  const label = [longDate(day, lang), longDay(day, lang), ...items.map((x) => `${x.h} ${x.n || x.s}, ${x.s}`), off ? say("dayOff") : items.length ? "" : say("free"), note ? say("memo") : ""].filter(Boolean).join(", ");
  return (
    <button type="button" data-day={day} className={`gdy_ lc-d ${off ? "z" : ""} ${on ? "s l-sel" : ""} ${picked ? "l-pt" : ""}`} aria-expanded={on} aria-label={label} onClick={press}>
      <span className="gd0"><small>{day === todayIso() ? say("soon1") : cap(weekday(day, lang))}</small><b>{Number(day.slice(8))}</b></span>
      <span className="gd1">
        {items.length ? items.map((x) => (
          <span key={x.id} className={`ga_ ${x.wait ? "w" : ""}`}><i className={x.own ? "o" : undefined}>{x.own ? <Icon n="usr" /> : <Pic src={x.pic} name={x.n || "•"} />}</i><b>{x.h}</b><small>{x.s}</small></span>
        )) : <span className="ga_"><i className={off ? "z" : "f"}>{note ? <Icon n="note" /> : null}</i><b>&nbsp;</b><small>{off ? say("dayOff") : ""}</small></span>}
      </span>
    </button>
  );
}

/** What is on the opened day, and what can be done with it. */
export function DayCard({ day }: { day: string }) {
  const { g, lang, say } = useDesk();
  const { busy, run } = useBusy();
  const [form, setForm] = useState<"" | "note" | "own">("");
  const books = bookingsOn(g, day), mine = ownOn(g, day), off = isOff(g, day), saved = g.notes[day]?.text;
  const toggle = () => run("d", async () => {
    const ok = await setOff([day], !off);
    if (ok) toast(say(off ? "opened" : "closed"), { action: { label: say("undo"), onClick: () => void setOff([day], off) } });
    return ok;
  });
  return (
    <div className="g_v">
      <b>{cap(dayTitle(day, lang))}, {longDay(day, lang)}</b>
      {books.length || mine.length ? (
        <div className="g_x">
          {books.map((b) => <GoLink key={b.id} className="g_e" to={{ view: "bookings", id: b.id }}><b>{b.start_time && hm(b.start_time)}</b><span><b>{nameOf(b, lang)}</b><small>{b.status === "pending" ? `${say("reqOf")} ` : ""}{[whoOf(b, lang), langIn(b, lang)].filter(Boolean).join(", ")}</small></span><Icon n="go" /></GoLink>)}
          {mine.map((o) => <div key={o.id} className="g_e"><b>{o.time}</b><span><b>{o.name || say("own")}</b><small>{o.time}–{o.end}, {say("ownOnly")}</small></span><button type="button" className="g_u" disabled={!!busy} onClick={() => void run(o.id, () => dropOwn(o.id))}>{say("remove")}</button></div>)}
        </div>
      ) : <p>{say(off ? "offText" : "freeText")}</p>}
      {saved && form !== "note" ? <button type="button" className="lc-n" aria-label={`${say("memo")}: ${saved}`} onClick={() => setForm("note")}><Icon n="note" />{saved}</button> : null}
      {form === "note" ? (
        <form className="fm" onSubmit={(e) => { e.preventDefault(); const text = String(new FormData(e.currentTarget).get("note") ?? ""); void run("n", async () => { const ok = await saveNote(day, text); if (ok) setForm(""); return ok; }); }}>
          <label>{say("noteOnly")}<textarea name="note" rows={3} maxLength={2000} defaultValue={saved} autoFocus /></label>
          <div className="two"><button type="button" className="bt s" onClick={() => setForm("")}>{say("back")}</button><button className="bt" disabled={!!busy}>{say("save")}</button></div>
        </form>
      ) : form === "own" ? (
        <form className="fm" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "");
          void run("o", async () => { const r = await addOwn(day, v("a"), v("z"), v("n")); if (r === "ok") setForm(""); else if (r !== "failed") toast.error(say(r === "order" ? "endLater" : "taken")); return r !== "failed"; });
        }}>
          <label>{say("own")}<input name="n" maxLength={50} required autoFocus /></label>
          <div className="two"><label>{say("start")}<input name="a" type="time" defaultValue="10:00" required /></label><label>{say("end")}<input name="z" type="time" defaultValue="12:00" required /></label></div>
          <div className="two"><button type="button" className="bt s" onClick={() => setForm("")}>{say("back")}</button><button className="bt" disabled={!!busy}>{say("save")}</button></div>
        </form>
      ) : (
        <div className="chips">
          {!books.length && !mine.length ? <button type="button" disabled={!!busy} onClick={() => void toggle()}>{say(off ? "openDay" : "closeDay")}</button> : null}
          {!off ? <button type="button" onClick={() => setForm("own")}>{say("own")}</button> : null}
          {!saved ? <button type="button" onClick={() => setForm("note")}>{say("memo")}</button> : null}
        </div>
      )}
    </div>
  );
}

const wide = () => window.matchMedia("(min-width:900px)").matches;
const tone = (g: GuideState, d: string) => { const b = bookingsOn(g, d); return b.some((x) => x.status === "pending") ? "l-wt" : b.length || ownOn(g, d).length ? "l-bk" : isOff(g, d) ? "l-of" : ""; };

/** The living ribbon: a list of one month on a phone, three months in a row on a computer. Hold a day and drag to close or open several. */
export function CalendarPage({ day }: { day?: string }) {
  const { g, lang, say } = useDesk();
  const today = todayIso();
  const months = useMemo(() => [0, 1, 2].map((n) => new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7)), [today]);
  const all = useMemo(() => { const out: string[] = []; for (let i = 0; i < 95; i++) { const d = tashkentToday(i); if (d.slice(0, 7) > months[2]!) break; out.push(d); } return out; }, [months]);
  const start = day && all.includes(day) ? day : undefined;
  const [big, setBig] = useState(true);
  const [m, setM] = useState(() => Math.max(0, months.indexOf(start?.slice(0, 7) ?? "")));
  const [open, setOpen] = useState<string | undefined>(start);
  const [drag, setDrag] = useState<{ a: string; b: string } | null>(null);
  const live = useRef<typeof drag>(null), hold = useRef(0), moved = useRef(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const q = window.matchMedia("(min-width:900px)"), f = () => setBig(q.matches); f(); q.addEventListener("change", f); return () => q.removeEventListener("change", f); }, []);
  const days = big ? all : all.filter((d) => d.startsWith(months[m]!));
  const strip = big ? all : Array.from({ length: new Date(Date.UTC(+months[m]!.slice(0, 4), +months[m]!.slice(5), 0)).getUTCDate() }, (_, i) => `${months[m]}-${String(i + 1).padStart(2, "0")}`);
  const month = (i: number) => MONTH[lang][+months[i]!.slice(5) - 1]!;

  const show = (d: string) => { const r = box.current, el = r?.querySelector<HTMLElement>(`[data-day="${d}"]`)?.parentElement; if (r && el) r.scrollTo({ left: el.offsetLeft - 40, behavior: smooth() }); };
  useEffect(() => { if (big && start) show(start); }, [big, start]);
  // The wheel moves the ribbon sideways, as on the home page rows.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const f = (e: WheelEvent) => { if (!wide() || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; const max = el.scrollWidth - el.clientWidth; if ((e.deltaY > 0 && el.scrollLeft < max - 1) || (e.deltaY < 0 && el.scrollLeft > 0)) { e.preventDefault(); el.scrollLeft += e.deltaY; } };
    el.addEventListener("wheel", f, { passive: false });
    return () => el.removeEventListener("wheel", f);
  }, []);
  const follow = () => { const r = box.current; if (!r || !big) return; const d = [...r.querySelectorAll<HTMLElement>("[data-day]")].find((x) => x.parentElement!.offsetLeft + x.offsetWidth > r.scrollLeft + 40)?.dataset.day; const i = d ? months.indexOf(d.slice(0, 7)) : -1; if (i >= 0 && i !== m) setM(i); };

  const empty = (d: string) => !bookingsOn(g, d).length && !ownOn(g, d).length;
  const range = (v: { a: string; b: string }) => { const [x, y] = [v.a, v.b].sort(); return days.filter((d) => d >= x! && d <= y! && empty(d)); };
  const move = (v: typeof drag) => { live.current = v; setDrag(v); };
  const down = (e: Pt) => {
    const d = (e.target as Element).closest<HTMLElement>("[data-day]")?.dataset.day;
    moved.current = false;
    if (!d || !empty(d) || e.button) return;
    const id = e.pointerId;
    hold.current = window.setTimeout(() => { moved.current = true; setOpen(undefined); try { box.current?.setPointerCapture(id); } catch { /* the finger is already up */ } move({ a: d, b: d }); }, 350);
  };
  const over = (e: Pt) => {
    if (!live.current) { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(hold.current); return; }
    const d = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-day]")?.dataset.day;
    if (d && d !== live.current.b) move({ ...live.current, b: d });
  };
  const up = async () => {
    clearTimeout(hold.current);
    const v = live.current;
    if (!v) return;
    move(null);
    const off = !isOff(g, v.a), list = range(v).filter((d) => isOff(g, d) !== off);
    if (!list.length) return;
    if (!(await setOff(list, off))) { toast.error(say("failed")); return; }
    const text = say(off ? "closed" : "opened");
    toast(list.length > 1 ? `${text}: ${count(list.length, "day", lang)}` : text, { action: { label: say("undo"), onClick: () => void setOff(list, !off) } });
  };
  // While days are being painted the page itself must stay still under the finger.
  useEffect(() => { const el = box.current; if (!el) return; const f = (e: TouchEvent) => { if (live.current) e.preventDefault(); }; el.addEventListener("touchmove", f, { passive: false }); return () => el.removeEventListener("touchmove", f); }, []);
  const press = (d: string) => { if (moved.current) { moved.current = false; return; } setOpen(open === d ? undefined : d); };

  return (
    <div className="scr"><div className="in c1">
      <h2>{say("cal")}</h2>
      <div className="cw_">
        <div className="lc-mt" role="group" aria-label={say("month")}>
          {months.map((k, i) => {
            const wait = g.bookings.some((b) => b.status === "pending" && b.date.startsWith(k) && b.date >= today);
            return <button key={k} type="button" aria-pressed={m === i} aria-label={wait ? `${month(i)}, ${say("hasReq")}` : undefined} onClick={() => { setM(i); if (big) show(all.find((d) => d.startsWith(k))!); else setOpen(undefined); }}>{month(i)}{wait ? <i /> : null}</button>;
          })}
        </div>
        <GoLink className="nB" to={{ view: "free" }}><Icon n="shr" />{say("myFree")}</GoLink>
        <button type="button" className="cwa l" aria-label={say("earlier")} onClick={() => box.current?.scrollBy({ left: -box.current.clientWidth * 0.8, behavior: smooth() })}><Icon n="go" /></button>
        <button type="button" className="cwa" aria-label={say("later")} onClick={() => box.current?.scrollBy({ left: box.current.clientWidth * 0.8, behavior: smooth() })}><Icon n="go" /></button>
      </div>
      <div className="lc-sp" aria-hidden="true" onClick={(e) => { const d = (e.target as HTMLElement).dataset.d; if (d) { setOpen(d); show(d); } }}>
        {strip.map((d) => { const n = Number(d.slice(8)); return <span key={d} data-d={d < today ? undefined : d} className={`${d < today ? "l-past" : ""} ${tone(g, d)}`}>{(big ? [1, 10, 20] : [1, 5, 10, 15, 20, 25, 30]).includes(n) ? n : ""}</span>; })}
      </div>
      <div className="lc-rv" ref={box} onScroll={follow} onPointerDown={down} onPointerMove={over} onPointerUp={() => void up()} onPointerCancel={() => void up()} onContextMenu={(e) => { if (live.current) e.preventDefault(); }}>
        {days.map((d) => (
          <section key={d}>
            <DayFace day={d} on={open === d} picked={!!drag && range(drag).includes(d)} press={() => press(d)} />
            {!big && open === d ? <DayCard day={d} /> : null}
          </section>
        ))}
      </div>
      {big && open ? <DayCard key={open} day={open} /> : null}
    </div></div>
  );
}
