import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useCanGoBack, useNavigate, useRouter, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { signOutAndRedirect } from "@/lib/auth";
import { useCities } from "@/lib/content-queries";
import { useI18n } from "@/lib/i18n";
import { acceptOfferAsGuide, getCurrentOffer, getMyGuideOfferStatus } from "@/lib/legal-offer.functions";
import { blockTime, listGuideBlocks, unblockTime } from "@/lib/guide-blocks.functions";
import { Icon, Obj, Pic, useWords } from "./base";
import { useCabWords } from "./cab-words";
import { isStarted, loadGuide, requests, tashkentToday, useGuide } from "./guide-data";
import { useSay, type GuideWord } from "./guide-words";
import { CalendarPage } from "./GuideDays";
import { BookingsPage, CantPage, GuideBooking } from "./GuideBookings";
import { GuideHome } from "./GuideHome";
import { DeskContext, GoLink, useBusy, useDesk, type At, type View } from "./GuideParts";
import { Over } from "./Header";
import { useLayer } from "./layers";
import "./hm-guide.css";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const page = <T extends string>(load: () => Promise<Record<T, unknown>>, name: T) => lazy(async () => ({ default: (await load())[name] as React.ComponentType<any> })) as React.ComponentType<any>;
const Tours = page(() => import("./GuideTours"), "ToursPage"), TourForm = page(() => import("./GuideTours"), "TourForm");
const Earnings = page(() => import("./GuideMoney"), "EarningsPage"), Tips = page(() => import("./GuideMoney"), "TipsPage"), Reviews = page(() => import("./GuideMoney"), "ReviewsPage");
const Me = page(() => import("./GuideMe"), "MePage"), DeleteMe = page(() => import("./GuideMe"), "DeleteMe"), Docs = page(() => import("./GuideMe"), "DocsPage");
const Share = page(() => import("./GuideShare"), "SharePage");
const Help = page(() => import("./GuideHelp"), "GuideHelp"), Support = page(() => import("./GuideHelp"), "GuideSupport"), Bells = page(() => import("./GuideHelp"), "GuideBells");
// Older tools that the mockup does not draw; they stay, in the light window.
const Events = page(() => import("@/components/guide/CalendarPanel"), "CalendarPanel"), Ai = page(() => import("@/components/guide/GuideAIPanel"), "GuideAIPanel"), Places = page(() => import("@/components/guide/GuidePlacesPanel"), "GuidePlacesPanel");
const Referral = page(() => import("@/components/guide/portal-panels"), "ReferralPanel"), TimeOff = page(() => import("@/components/guide/portal-panels"), "TimeOffPanel");

const NAV: { view: View; word?: GuideWord; art: string }[] = [
  { view: "calendar", word: "cal", art: "kalendar" }, { view: "tours", word: "myTours", art: "verblyud" }, { view: "bookings", word: "bookings", art: "klyuch" }, { view: "earnings", word: "earnings", art: "koshelek" },
  { view: "tips", word: "tips", art: "svitok" }, { view: "reviews", word: "rev", art: "zvezda" }, { view: "help", art: "fonar" },
];
/** Which line of the menu a page belongs to. */
const UNDER: Partial<Record<View, View>> = { new: "tours", payouts: "earnings", documents: "profile", card: "profile", events: "profile", timeoff: "profile", ai: "profile", places: "profile", referral: "profile", free: "calendar", share: "bookings", support: "help" };
const TITLE: Partial<Record<View, GuideWord>> = { new: "newTour", payouts: "payouts", profile: "meTitle", documents: "docs", free: "myFree", card: "card", share: "invite", events: "events", timeoff: "timeoff", ai: "ai", places: "places", referral: "referral" };

function Nav({ view }: { view: View }) {
  const { g, say } = useDesk();
  const { w } = useWords();
  const { c } = useCabWords();
  const at = UNDER[view] ?? view, fresh = requests(g).length + Object.values(g.unread).reduce((a, n) => a + n, 0);
  return (
    <nav className="cnv" aria-label={c("cabinet")}>
      <GoLink to={{ view: "profile" }} current={at === "profile"} replace><i className="av_"><Pic src={g.guide!.photo_url} name={g.guide!.name || "•"} /></i>{g.guide!.name}</GoLink>
      {NAV.map((x) => <GoLink key={x.view} to={{ view: x.view }} current={at === x.view} replace><i><Obj n={x.art} /></i>{x.word ? say(x.word) : w("help")}{x.view === "bookings" && fresh ? <em className="ub" role="img" aria-label={say("newN", { n: fresh })}>{fresh}</em> : null}</GoLink>)}
    </nav>
  );
}

function OldPage({ title, children }: { title: string; children: ReactNode }) {
  return <div className="scr"><div className="in c1"><h2>{title}</h2><div className="gold_">{children}</div></div></div>;
}
function Breaks() {
  const { say } = useDesk();
  const { run } = useBusy();
  const list = useServerFn(listGuideBlocks), add = useServerFn(blockTime), drop = useServerFn(unblockTime);
  const q = useQuery({ queryKey: ["guide-blocks"], queryFn: () => list({ data: { from: `${tashkentToday(-1)}T00:00:00+05:00` } }) });
  const act = (f: () => Promise<unknown>) => void run("off", async () => { await f(); await Promise.all([q.refetch(), loadGuide()]); toast.success(say("saved")); });
  return <TimeOff blocks={q.data ?? []} onAdd={(p: { starts_at: string; ends_at: string; reason: string | null }) => act(() => add({ data: p }))} onDelete={(id: string) => act(() => drop({ data: { id } }))} />;
}

function Window({ at }: { at: At & { view: View } }) {
  const { g, say } = useDesk();
  const { w } = useWords();
  const { c } = useCabWords();
  const navigate = useNavigate(), router = useRouter(), can = useCanGoBack();
  const box = useRef<HTMLElement>(null);
  const go = (to: At, replace?: boolean) => { void navigate({ to: "/guide", search: to as never, replace, resetScroll: false }); };
  const close = () => go({});
  useLayer(true, close, box, true);
  const { view, id } = at, b = view === "bookings" && id ? g.bookings.find((x) => x.id === id) : undefined;
  // The page a smaller one belongs to, when there is nothing to go back to.
  const parent: At = at.w ? { view, id } : id && view === "bookings" ? { view } : { view: UNDER[view] === view ? undefined : UNDER[view] };
  const back = () => (can ? router.history.back() : go(parent, true));
  const card = view === "bookings" && !!id, small = !!at.w || (card && !b);
  const inner = card || !!UNDER[view] || !!at.w;

  let body: ReactNode;
  if (card) body = !b ? <div className="tr0 hm-gone"><Obj n="klyuch" /><p>{c("bookingGone")}</p><GoLink className="nB" to={{ view: "bookings" }} replace>{say("bookings")}</GoLink></div> : at.w === "cancel" && b.status === "confirmed" && !isStarted(b) ? <CantPage b={b} back={back} /> : <GuideBooking key={b.id} b={b} />;
  else if (view === "calendar") body = <CalendarPage day={id} />;
  else if (view === "tours") body = <Tours />;
  else if (view === "new") body = <TourForm key={id ?? "new"} id={id} go={go} />;
  else if (view === "bookings") body = <BookingsPage />;
  else if (view === "earnings" || view === "payouts") body = <Earnings />;
  else if (view === "tips") body = <Tips />;
  else if (view === "reviews") body = <Reviews />;
  else if (view === "profile") body = at.w === "delete" ? <DeleteMe back={back} /> : <Me />;
  else if (view === "documents") body = <Docs />;
  else if (view === "free" || view === "card" || view === "share") body = <Share key={`${view}${id}`} kind={view} id={id} />;
  else if (view === "help") body = <Help />;
  else if (view === "support") body = <Support />;
  else if (view === "bells") body = <Bells go={go} />;
  else body = <OldPage title={say(TITLE[view]!)}>{view === "events" ? <Events /> : view === "timeoff" ? <Breaks /> : view === "ai" ? <Ai /> : view === "places" ? <Places guideId={g.guide!.id} /> : <Referral code={g.guide!.referral_code ?? null} clicks={g.guide!.referral_clicks ?? 0} />}</OldPage>;

  const word = TITLE[view] ?? NAV.find((x) => x.view === view)?.word, title = word ? say(word) : w(view === "bells" ? "notifications" : view === "support" ? "support" : "help");
  const arrow = inner ? <button type="button" className="hm-back" aria-label={w("back")} onClick={back}><Icon n="go" /></button> : null;
  return (
    <Over guide>
      <div id="lay" className="cab" data-hm-modal onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <section className={`sheet ${card ? `tv tc_ ${small ? "" : "tb_"}` : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={box}>
          <Nav view={view} />
          {card ? (
            <>
              <div className="tvh"><div className="tv1">{arrow}<b /><button type="button" className="tvz" aria-label={w("closeHome")} onClick={close}><Icon n="x" /></button></div></div>
              <div className="tcw"><Suspense fallback={null}>{body}</Suspense></div>
            </>
          ) : (
            <>
              <Suspense fallback={<div className="scr" aria-busy="true" />}>{body}</Suspense>
              <div className="bar">{arrow ?? <i />}<button type="button" aria-label={w("closeHome")} onClick={close}><Icon n="x" /></button></div>
            </>
          )}
        </section>
      </div>
    </Over>
  );
}

/** The guide's pages open after the current public offer is accepted. */
function Offer({ uid }: { uid: string }) {
  const { lang, say } = useDesk();
  const { w } = useWords();
  const status = useServerFn(getMyGuideOfferStatus), read = useServerFn(getCurrentOffer), accept = useServerFn(acceptOfferAsGuide);
  const { busy, run } = useBusy();
  const q = useQuery({ queryKey: ["guide-offer", uid], staleTime: 3600000, queryFn: async () => { const s = await status(); return s.isGuide && !s.accepted && s.version ? await read() : null; } });
  const box = useRef<HTMLElement>(null), o = q.data;
  useLayer(!!o, () => {}, box, true);
  if (!o) return null;
  return (
    <Over guide><div id="lay" data-hm-modal><section className="sheet gof_" role="dialog" aria-modal="true" aria-label={say("offerT")} ref={box}>
      <div className="scr"><div className="in c1"><h2>{say("offerT")}</h2><small className="kk">{say("offerV", { v: o.version })}</small>
        {(o[`content_${lang}`] || o.content_ru).split(/\n{2,}/).map((p, i) => (/^#+\s/.test(p) ? <h3 key={i}>{p.replace(/^#+\s*/, "")}</h3> : <p key={i}>{p.replace(/\*\*/g, "")}</p>))}
      </div></div>
      <div className="gof_e"><button type="button" className="bt" disabled={!!busy} onClick={() => void run("offer", async () => { await accept({ data: { version: o.version, user_agent: navigator.userAgent.slice(0, 300) } as never }); await q.refetch(); })}>{say("offerOk")}</button><button type="button" className="nB" onClick={() => signOutAndRedirect("/")}>{w("signOut")}</button></div>
    </section></div></Over>
  );
}

export function GuideCab({ at }: { at: At }) {
  const { lang } = useI18n();
  const { w } = useWords();
  const say = useSay(), navigate = useNavigate();
  const [uid, setUid] = useState("");
  const cities = useCities();
  useEffect(() => {
    let on = true, stop = () => {};
    const enter = (id: string) => { if (on) setUid(id); };
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) return enter(data.session.user.id);
      const again = await supabase.auth.getUser().catch(() => null);
      if (again?.data.user) return enter(again.data.user.id);
      if (!on) return;
      // The session may still be restoring right after sign-in.
      const wait = window.setTimeout(() => { stop(); if (on) void navigate({ to: "/login", search: { redirect: window.location.pathname + window.location.search } as never, replace: true }); }, 3000);
      const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { if (s?.user) { stop(); enter(s.user.id); } });
      stop = () => { window.clearTimeout(wait); sub.subscription.unsubscribe(); };
    })();
    return () => { on = false; stop(); };
  }, [navigate]);
  const g = useGuide(uid || undefined);
  useEffect(() => {
    if (!uid) return;
    const again = () => { if (document.visibilityState === "visible") void loadGuide(); };
    const t = window.setInterval(again, 60000);
    document.addEventListener("visibilitychange", again);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", again); };
  }, [uid]);

  if (uid && g.ready && !g.guide) return (
    <div className="hm gv_"><main className="gno_">
      <Link to="/" aria-label={w("home")}><img src="/hm/logo-t.svg" alt="" /></Link>
      <h1>{g.none ? say("noGuide") : w("loadError")}</h1>{g.none ? <p>{say("noGuideText")}</p> : null}
      {g.none ? <Link to="/" className="bt">{w("home")}</Link> : <button type="button" className="bt" onClick={() => void loadGuide()}>{w("retry")}</button>}
      <button type="button" className="nB" onClick={() => signOutAndRedirect("/login")}>{w("signOut")}</button>
    </main></div>
  );
  if (!uid || !g.guide) return <div className="hm gv_" aria-busy="true" />;
  return (
    <DeskContext.Provider value={{ g, uid, lang, say, cities: cities.data ?? [], reload: () => loadGuide() }}>
      <div className="hm gv_"><GuideHome /></div>
      {at.view ? <Window at={at as At & { view: View }} /> : null}
      <Offer uid={uid} />
    </DeskContext.Provider>
  );
}
