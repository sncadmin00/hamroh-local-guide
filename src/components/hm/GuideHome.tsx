import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { signOutAndRedirect } from "@/lib/auth";
import { maskContacts } from "@/lib/mask-contacts";
import { mapUrl, send, site } from "@/components/home/share";
import { addDays, count, daysLeft, digits, first, Icon, inDays, list, money, Obj, Pic, Skyline, todayIso, useWords } from "./base";
import { coming, earned, freeDays, guestName, hook, loadGuide, ownPrice, people, recent, requests, startsAt, markOf, stateOf, useWarm } from "./guide-data";
import { sunset } from "./guidebook";
import { LANGS, Languages, Over } from "./Header";
import { useLayer } from "./layers";
import { useMine } from "./Apply";
import { useInfoWords } from "./info-words";
import { Way } from "./Way";
import { POINTS, whyOf } from "@/lib/guide-check";
import { DayCard, DayFace } from "./GuideDays";
import { AnswerBox, BookingRow, cityOf, coverOf, GoLink, langIn, nameOf, NearLine, noteOf, tourName, useBusy, useDesk, useHere, whenOf, whoOf, type Any, type At } from "./GuideParts";

/** Time until the start, second by second only while the card is on the page. */
function Till({ b }: { b: Any }) {
  const { say } = useDesk();
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.floor((startsAt(b.date, b.start_time) - Date.now()) / 1000)), p = (n: number) => String(n).padStart(2, "0");
  return s ? <small className="lf_">{say("till", { t: `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` })}</small> : null;
}

const leftTo = (iso: string | null | undefined, h: string, m: string) => { const x = iso ? Date.parse(iso) - Date.now() : 0; return x > 0 ? (x >= 3600000 ? `${Math.floor(x / 3600000)} ${h}` : `${Math.max(1, Math.floor(x / 60000))} ${m}`) : ""; };

function RequestCard({ b }: { b: Any }) {
  const { lang, say } = useDesk();
  const left = leftTo(b.expires_at, say("h"), say("m")), note = noteOf(b), lg = langIn(b, lang);
  return (
    <article className="nK_ td gq_">
      <small className="lf_">{say("newReq")}{left && !b.proposed_date ? <i>{say("answerIn", { t: left })}</i> : null}</small>
      <h2>{whenOf(b, lang)}</h2><p>{nameOf(b, lang)}</p>
      <GoLink className="w" to={{ view: "bookings", id: b.id }}><i className="g_a" aria-hidden="true">{guestName(b)[0]}</i><span><b>{whoOf(b, lang)}</b><small>{[lg && `${lg[0]!.toUpperCase()}${lg.slice(1)}`, note && `«${note}»`].filter(Boolean).join(". ")}</small></span><Icon n="go" /></GoLink>
      <NearLine b={b} />
      <div className="gs9"><small>{say("sum")}</small><b>{money(Number(b.tour_price) || Number(b.total) || 0, lang)}</b></div>
      <AnswerBox b={b} />
    </article>
  );
}

/** The nearest confirmed tour. On its day it has «Я на месте» and the way. */
function NextCard({ b }: { b: Any }) {
  const { g, lang, say } = useDesk();
  const { w } = useWords();
  const here = useHere(b.id);
  const left = daysLeft(b.date), today = left === 0, unread = g.unread[b.id] ?? 0, map = mapUrl(b.tours);
  return (
    <article className={`nK_ ${today ? "td" : ""}`}>
      <GoLink className="hit" to={{ view: "bookings", id: b.id }} label={[whenOf(b, lang), nameOf(b, lang), whoOf(b, lang)].join(", ")} />
      {today && b.start_time ? <Till b={b} /> : left > 1 ? <small className="lf_">{inDays(left, lang)}</small> : null}
      <h2>{whenOf(b, lang)}</h2><p>{nameOf(b, lang)}</p>
      <div className="w"><i className="g_a" aria-hidden="true">{guestName(b)[0]}</i><span><b>{whoOf(b, lang)}</b><small>{(today && maskContacts(b.tours?.meeting_point || "")) || langIn(b, lang)}</small></span>{unread ? <em className="ub cu" role="img" aria-label={say("newN", { n: unread })}><Icon n="chat" />{unread}</em> : null}</div>
      {today ? <div className="a"><button type="button" disabled={here.here || here.busy} onClick={() => void here.press()}><Icon n={here.here ? "ok" : "pin"} />{say(here.here ? "guestsKnow" : "here")}</button>{map ? <a href={map} target="_blank" rel="noopener noreferrer">{w("route")}</a> : null}</div> : null}
    </article>
  );
}

function TourCard({ x }: { x: Any }) {
  const { g, lang, say, cities } = useDesk();
  const { w } = useWords();
  const s = stateOf(x), mark = markOf(x), name = tourName(x, lang, say), price = ownPrice(x), hours = Number(x.duration_hours) || 0, times = g.times[x.id] ?? [];
  return (
    <article className="nT"><div>
      <GoLink className="hit" to={{ view: "new", id: x.id }} label={`${say("editTour")}: ${name}${mark === "live" ? "" : `, ${say(mark)}`}`} />
      <Pic src={coverOf(x, cities)} name={name} className="im" lazy />
      {mark === "live" ? null : <em className="gst_">{say(mark)}</em>}
      <span className="ge_"><GoLink to={{ view: "new", id: x.id }} label={`${say("editTour")}: ${name}`}><Icon n="edit" /></GoLink>{s === "live" ? <button type="button" aria-label={`${w("share")}: ${name}`} onClick={() => void send(lang, { text: name, url: `${site()}/tours/${x.slug}` })}><Icon n="shr" /></button> : null}</span>
      <h3>{name}</h3>
      <div className="f"><p>{[cityOf(cities, x.city_id, lang), hours ? count(hours, "hour", lang) : ""].filter(Boolean).join(", ")}</p>{price ? <b>{money(price, lang)}</b> : null}</div>
      {times.length ? <p className="tms_">{list(times, lang)}</p> : s === "live" ? <p className="tms_ bwt">{say("noTime")}</p> : null}
    </div></article>
  );
}

const ITEMS = [["calendar", "kalendar", "cal"], ["tours", "verblyud", "myTours"], ["bookings", "klyuch", "bookings"], ["earnings", "koshelek", "earnings"], ["tips", "svitok", "tips"], ["reviews", "zvezda", "rev"]] as const;

function GuideMenu({ close }: { close: () => void }) {
  const { g, uid, say } = useDesk();
  const { w } = useWords();
  const box = useRef<HTMLDivElement>(null);
  useLayer(true, close, box, true);
  const admin = useQuery({ queryKey: ["my-admin", uid], staleTime: 5 * 60_000, queryFn: async () => ((await supabase.from("user_roles").select("role").eq("user_id", uid)).data ?? []).some((r) => r.role === "admin") });
  return (
    <Over guide>
      <div id="qm" data-hm-modal role="dialog" aria-modal="true" aria-label={w("allPages")} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="qp" ref={box}>
          <div className="qg">{ITEMS.map(([view, art, k]) => <GoLink key={view} to={{ view }} onClick={close}><i><Obj n={art} /></i>{say(k)}</GoLink>)}
            <GoLink to={{ view: "profile" }} onClick={close}><i><Obj n="zerkalo" /></i>{w("profile")}</GoLink>
            <Link to="/" onClick={close} aria-label={say("asTourist")}><i><Obj n="ryukzak" /></i>{say("touristView")}</Link>
            <GoLink to={{ view: "help" }} onClick={close}><i><Obj n="fonar" /></i>{w("help")}</GoLink>
            {admin.data ? <Link to="/admin" onClick={close}><i><Obj n="shchit" /></i>{w("admin")}</Link> : null}
          </div>
          <button type="button" className="hm-out" onClick={() => { close(); signOutAndRedirect("/"); }}>{w("signOut")}</button>
        </div>
      </div>
    </Over>
  );
}

function Head({ next }: { next?: Any }) {
  const { g, lang, say } = useDesk();
  const { w } = useWords();
  const [open, setOpen] = useState<"" | "menu" | "lang">(""), [down, setDown] = useState(false), [passed, setPassed] = useState(false);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const f = () => { setDown(window.scrollY > 10); setPassed(window.scrollY > (header.current?.offsetHeight ?? 72) + 40); };
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const code = LANGS.find((l) => l[0] === lang)!, name = first(g.guide?.name || ""), close = () => setOpen("");
  return (
    <>
      <header id="hd" ref={header} className={down ? "hm-down" : undefined}>
        <div className="n1">
          <Link to="/guide" search={{} as never} aria-label="Hamroh"><img src="/hm/logo-t.svg" alt="" />{name ? <span>{w("assalom", name)}</span> : null}</Link>
          <div>
            <button type="button" className="hm-lc" aria-label={w("langIs", code[2])} aria-haspopup="dialog" onClick={() => setOpen("lang")}>{code[1]}</button>
            <GoLink className="hm-lc gb_" to={{ view: "bells" }} label={[say("bell"), g.bell ? say("hasNew") : ""].filter(Boolean).join(", ")}><Icon n="bell" />{g.bell ? <i /> : null}</GoLink>
            <button type="button" className="mn gmn_" aria-haspopup="true" aria-expanded={open === "menu"} onClick={() => setOpen("menu")}><Pic src={g.guide?.photo_url} name={g.guide?.name || "•"} />{w("menu")}</button>
          </div>
        </div>
        <Facts next={next} />
      </header>
      {next ? (
        <div id="mini" className={passed ? "on" : undefined} inert={!passed}>
          <GoLink className="nQ gmq" to={{ view: "bookings", id: next.id }}><Icon n="cal" /><span>{whenOf(next, lang)}</span></GoLink>
          <button type="button" className="mm_" aria-label={w("menu")} aria-haspopup="true" onClick={() => setOpen("menu")}><Icon n="mnu" />{g.bell ? <i /> : null}</button>
        </div>
      ) : null}
      {open === "menu" ? <GuideMenu close={close} /> : open === "lang" ? <Languages close={close} /> : null}
    </>
  );
}

function Facts({ next }: { next?: Any }) {
  const { g, lang, say, cities } = useDesk();
  const today = todayIso();
  const week = coming(g).filter((b) => daysLeft(b.date) < 7), live = g.tours.filter((x) => stateOf(x) === "live");
  const home = cities.find((c) => c.id === (next?.date === today ? next.tours?.city_id : null)) ?? cities.find((c) => c.id === g.guide?.city_id);
  const warm = useWarm(home?.lat, home?.lng);
  const dusk = home?.lat != null && home.lng != null ? sunset(today, home.lat, home.lng) : null;
  const one = (n: Parameters<typeof Icon>[0]["n"], b: string, s: string) => <span><Icon n={n} /><b>{b}</b><small>{s}</small></span>;
  if (!g.ready) return <div className="gw_" />;
  return (
    <div className="gw_">
      {week.length ? one("tk", count(week.length, "tour", lang), say("in7")) : one("tk", count(live.length, "tour", lang), say("open"))}
      {week.length ? one("usr", count(week.reduce((a, b) => a + people(b), 0), "person", lang), say("in7")) : one("cal", count(freeDays(g, 7).length, "day", lang), say("freeN"))}
      {dusk !== null ? one("sun", `${Math.floor(dusk / 60)}:${String(dusk % 60).padStart(2, "0")}`, say("sunset")) : null}
      {warm !== null && home ? one("pin", `${warm > 0 ? "+" : warm < 0 ? "−" : ""}${Math.abs(warm)}°`, cityOf(cities, home.id, lang)) : null}
    </div>
  );
}

/** An old tip of the guide: is it still true? */
function TipCheck() {
  const { g, say } = useDesk();
  const { busy, run } = useBusy();
  const [id, setId] = useState<string | null>(null), [asked, setAsked] = useState(0);
  useEffect(() => { let on = true; hook("guide-tip-check", null, "GET").then((r) => { if (on && r.status === 200) setId(r.json?.tip?.id ?? null); }).catch(() => {}); return () => { on = false; }; }, [asked]);
  const x = id && g.tips.find((q) => q.id === id);
  if (!x) return null;
  const answer = (valid: boolean) => run("tip", async () => {
    const r = await hook("guide-tip-check", { id, valid });
    if (r.status !== 200) return false;
    setId(null);
    toast.success(say(valid ? "tipStays" : "tipGone"));
    if (!valid) await loadGuide();
    setAsked((n) => n + 1);
    return;
  });
  return <article className="gA"><Pic src={x.photo} name={x.name || "•"} /><span><b>{x.name}</b><small>{say("tipStill")}</small></span><div><button type="button" className="nB t" disabled={!!busy} onClick={() => void answer(true)}>{say("yes")}</button><button type="button" className="nB" disabled={!!busy} onClick={() => void answer(false)}>{say("notNow")}</button></div></article>;
}

/** The way to the site, until travellers see the guide. */
function Path() {
  const { g, uid, say } = useDesk();
  const { t } = useInfoWords();
  const ok = !!g.guide?.verified, mine = useMine(uid, !ok).data;
  const last = useQuery({ queryKey: ["support-last", uid], enabled: ok, queryFn: async () => (await supabase.from("support_messages").select("body").eq("user_id", uid).order("created_at", { ascending: false }).limit(1).maybeSingle()).data?.body ?? "" });
  if (!ok) {
    const a = mine?.missing ? mine : null, n = a ? POINTS.filter((p) => !a.missing[p].length && !whyOf(a.review, p)).length : 0;
    return <article className="pth_"><h2>{a?.stage === "check" ? t("На проверке") : t("Заявка: ¤ из 6", n)}</h2><Way at={a?.stage === "check" ? 1 : 0} /><Link className="nB t" to="/become-a-guide" search={{ form: 1 }}>{t(a?.stage === "check" ? "Изменить" : "Продолжить заявку")}</Link></article>;
  }
  const x = g.tours[0], s = x ? stateOf(x) : null, sent = s === "review" || s === "live" || s === "paused", days = !!x && !!g.times[x.id]?.length;
  const row = (n: number, done: boolean, name: string, sub: string, act?: [At, string]) => <section><div className="six_r"><i className={done ? "ok" : undefined}>{done ? <Icon n="ok" /> : n}</i><span><b>{name}</b>{sub ? <small>{sub}</small> : null}</span>{act ? <GoLink to={act[0]} label={`${act[1]}: ${name}`}>{act[1]}</GoLink> : null}</div></section>;
  return (
    <article className="pth_">
      <h2>{t("Вы проверены")}</h2><Way at={2} />
      <div className="six_">
        {row(0, true, t("Документы проверены"), "")}
        {row(1, sent, t("Первый тур"), s && s !== "live" ? say(s) : "", [{ view: "new", id: x?.id }, t(x ? "Открыть" : "Добавить")])}
        {row(2, days, t("Свободные дни"), days ? "" : t("Не отмечены"), [{ view: "calendar" }, t("Отметить")])}
        {row(3, s === "live", t("Проверка тура"), t("После неё вас увидят туристы"))}
      </div>
      <GoLink className="pth_c" to={{ view: "support" }}><small>{t("Чат с Hamroh")}</small>{last.data ? <span>{last.data}</span> : null}</GoLink>
      <GoLink className="nB t" to={{ view: "support" }}>{t("Написать")}</GoLink>
    </article>
  );
}

export function GuideHome() {
  const { g, lang, say } = useDesk();
  const { w } = useWords();
  const [day, setDay] = useState("");
  const today = todayIso();
  const ask = requests(g), next = coming(g), done = recent(g), onDay = next[0]?.date === today;
  const tours = [...g.tours].sort((a, b) => Number(stateOf(a) === "live") - Number(stateOf(b) === "live"));
  const pics = g.tips.map((x) => x.photo as string | null).filter(Boolean).slice(0, 2) as string[];
  const rows = ask.length ? next.slice(0, 3) : next.slice(1, 3);
  const title = (to: At | null, text: string, more?: string) => <div className="nH"><h2>{text}</h2>{to ? <GoLink to={to} label={`${text}, ${more}`}>{more}</GoLink> : null}</div>;

  const asked = ask.length ? ask.map((b) => <RequestCard key={b.id} b={b} />) : null;
  const near = next.length ? (
    <>
      {ask.length ? title(null, say("nearest")) : <NextCard b={next[0]} />}
      {rows.length ? <div className="nBs g0_">{rows.map((b) => <BookingRow key={b.id} b={b} />)}</div> : null}
    </>
  ) : null;
  const mine = (
    <>
      {tours.length ? <>{title(null, say("myTours"))}<div className="nTw"><div className="nTr" id="mt">{tours.map((x) => <TourCard key={x.id} x={x} />)}</div></div></> : null}
      <GoLink className="gnw_" to={{ view: "new" }}><i><Icon n="plus" /></i><b>{say("addTour")}</b></GoLink>
    </>
  );
  const calendar = (
    <>
      {title({ view: "calendar" }, say("cal"), say("whole"))}
      <div className="lc-rb gc_" role="group" aria-label={say("cal")}>{Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d) => <DayFace key={d} day={d} on={day === d} press={() => setDay(day === d ? "" : d)} />)}</div>
      {day ? <DayCard key={day} day={day} /> : null}
      <GoLink className="nB gsh" to={{ view: "free" }}><Icon n="shr" />{say("myFree")}</GoLink>
    </>
  );
  const duo = (
    <div className="nD gD">
      <GoLink to={{ view: "earnings" }}><Obj n="koshelek" /><b>{digits(earned(done), lang)}</b><small>{say("in30")}</small></GoLink>
      <GoLink to={{ view: "tips" }}>{pics.length ? <span className="gt_">{pics.map((p) => <img key={p} src={p} alt="" loading="lazy" />)}<i><Icon n="plus" /></i></span> : <Obj n="svitok" />}<b className="t">{say("tipAsk")}</b>{g.tips.length ? <small>{count(g.tips.length, "tip", lang)}</small> : null}</GoLink>
    </div>
  );
  const order: [string, ReactNode][] = ask.length && !onDay ? [["a", asked], ["n", near], ["t", mine], ["c", calendar], ["d", duo], ["q", <TipCheck />]] : onDay ? [["a", asked], ["n", near], ["c", calendar], ["t", mine], ["d", duo], ["q", <TipCheck />]] : [["n", near], ["t", mine], ["c", calendar], ["d", duo], ["q", <TipCheck />]];
  return (
    <main id="home">
      <Head next={next[0]} />
      <div id="g" className="g" aria-busy={!g.ready}>
        {g.ready && g.guide && !g.guide.published ? <Path /> : null}
        {g.ready ? order.map(([k, x]) => <GuidePart key={k}>{x}</GuidePart>) : null}
        <footer className="nF"><Skyline /><nav aria-label={w("aboutService")}><Link to="/faq">{w("faq")}</Link><Link to="/terms">{w("terms")}</Link><Link to="/privacy">{say("data")}</Link><GoLink to={{ view: "support" }}>{w("support")}</GoLink></nav></footer>
      </div>
    </main>
  );
}
const GuidePart = ({ children }: { children: ReactNode }) => <>{children}</>;
