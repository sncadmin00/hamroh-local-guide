import { FolderHost } from "./Folders";
import { lazy, Suspense, useEffect, useState } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { pageTitle } from "@/lib/head";
import { useWords } from "./base";
import { useBaseTitle } from "./title";
import { YesWin } from "./BookWin";
import { CabContext, cabPath, needsUser, useSignIn, type Cab, type OpenCab } from "./cab";
import type { Open } from "./Cards";
import { CityArches, Home, toggleCity, useHome } from "./Home";
import { Search } from "./Search";
import { set, useStore } from "./store";
import { Viewer, type View } from "./Viewer";

const Guidebook = lazy(() => import("./Guidebook").then((m) => ({ default: m.Guidebook })));
const Cabinet = lazy(() => import("./Cabinet").then((m) => ({ default: m.Cabinet })));

declare module "@tanstack/history" {
  /** `hm`: how many windows are open over the home page; `direct`: the first one was opened by its own link, with no home page behind it. `day` and `time`: what was pressed on the card. */
  interface HistoryState { hm?: number; direct?: boolean; day?: string; time?: string; pick?: boolean }
}

/**
 * The home page and the window over it. Opening a card keeps the page and its scroll where they were;
 * the address bar shows the card's own link, and a link opened directly shows the same picture.
 */
export function Stage({ view = null, cab, q }: { view?: View | null; cab?: Cab; q?: string }) {
  const data = useHome();
  const { lang } = useWords();
  // A card opened by its own link keeps the title it came with until its name is known.
  useBaseTitle(view && !view.list ? "" : pageTitle(view ? (view.kind === "tour" ? "tours" : "guides") : "home", lang));
  const router = useRouter();
  const state = useRouterState({ select: (s) => s.location.state });
  const depth = state.hm ?? 0;
  const direct = !!state.direct || (!depth && !!(view || cab));
  const [search, setSearch] = useState(q !== undefined);
  useEffect(() => { if (q !== undefined) setSearch(true); }, [q]);

  // The cabinet belongs to a signed-in visitor; saved tours and help are open to everybody.
  const slug = view?.ask ? router.state.location.href : null;
  useSignIn(cab && needsUser(cab) ? cabPath(cab) : slug, data.user);

  const home = (s: { tour?: string; guide?: string; list?: "tours" | "guides" }) => ({ to: "/" as const, search: s, resetScroll: false });
  const mask = (v: { tour?: string; guide?: string; list?: "tours" | "guides" }) =>
    v.tour ? { to: "/tours/$slug" as const, params: { slug: v.tour }, unmaskOnReload: true }
      : v.guide ? { to: "/guides/$guideId" as const, params: { guideId: v.guide }, unmaskOnReload: true }
        : { to: v.list === "guides" ? ("/guides" as const) : ("/tours" as const), unmaskOnReload: true };
  const go = (v: { tour?: string; guide?: string; list?: "tours" | "guides" }, more: { day?: string; time?: string; pick?: boolean } = {}, replace = false) =>
    void router.navigate({ ...home(v), mask: mask(v), replace, state: (p) => ({ ...p, day: undefined, time: undefined, pick: undefined, ...more, direct, hm: replace ? depth : depth + 1 }) });

  const open: Open = ({ tour, guide, day, time, pick }) => { setSearch(false); go(tour ? { tour: tour.slug } : { guide: guide!.slug }, { day, time, pick }); };
  /** From a window opened here: step back over all of them. From a direct link: the home page takes its place. */
  const close = () => { if (depth && !direct) router.history.go(-depth); else void router.navigate({ to: "/", search: {}, replace: true, resetScroll: false }); };

  const openCab: OpenCab = (c, replace = false) => {
    setSearch(false);
    const [to, query] = cabPath(c).split("?");
    void router.navigate({
      to: "/", search: { cab: c.page, b: c.b, w: c.w, f: c.f }, resetScroll: false, replace,
      mask: { to, search: Object.fromEntries(new URLSearchParams(query)), unmaskOnReload: true } as never,
      state: (p) => ({ ...p, day: undefined, time: undefined, pick: undefined, direct, hm: replace ? depth : depth + 1 }),
    });
  };
  const deep = depth > (direct ? 0 : 1);
  const back = () => { if (deep) router.history.back(); else if (cab) openCab(cab.w && cab.b ? { page: cab.page, b: cab.b } : { page: cab.page === "sup" ? "help" : cab.page }, true); };
  const { user } = data;
  const room = { user, open: openCab };

  const { sent } = useStore();
  const yes = data.mine.all.find((b) => sent.includes(b.id) && b.status === "confirmed" && !b.over);
  const greeted = sent.length && data.mine.all.length ? data.mine.all.filter((b) => sent.includes(b.id) && b.status !== "pending" && b !== yes).map((b) => b.id).join() : "";
  useEffect(() => { if (greeted) set({ sent: sent.filter((id) => !greeted.split(",").includes(id)) }); }, [greeted, sent]);

  return (
    <CabContext.Provider value={room}>
      <Home data={data} open={open} search={() => setSearch(true)} />
      {view ? (
        <Viewer key={`${view.kind}${depth}`} data={data} view={{ ...view, day: state.day ?? view.day, time: state.time ?? view.time, pick: state.pick }} open={open} close={close} back={deep ? () => router.history.back() : null}
          swap={(slug) => go(view.kind === "tour" ? { tour: slug } : { guide: slug }, {}, true)} showList={() => go({ list: view.kind === "tour" ? "tours" : "guides" }, {}, true)} />
      ) : null}
      {search ? (
        <Search catalog={data.catalog} start={q} open={open} close={() => { setSearch(false); if (q !== undefined) void router.navigate({ to: "/", search: {}, replace: true, resetScroll: false }); }}
          cities={(done) => <CityArches data={data} picked={[]} toggle={(id) => { set({ all: true, cities: [], category: "", when: {}, near: false }); toggleCity(id, data.catalog.tours); done(id); document.getElementById("tt")?.scrollIntoView({ block: "start" }); }} />} />
      ) : null}
      {cab?.page === "book" ? <Suspense fallback={null}><Guidebook at={cab.b} data={data} open={open} go={openCab} back={back} close={close} deep={deep} /></Suspense> : cab ? <Suspense fallback={null}><Cabinet cab={cab} data={data} open={open} go={openCab} back={back} close={close} deep={deep} /></Suspense> : null}
      <FolderHost catalog={data.catalog} />
      {yes ? <YesWin b={yes} close={() => set({ sent: sent.filter((id) => id !== yes.id) })} /> : null}
    </CabContext.Provider>
  );
}
