import { Fragment, lazy, Suspense, useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { MyTrip } from "@/lib/my-bookings.functions";
import { Icon, Obj, useWords } from "./base";
import { CabLink, type Cab, type CabPage, type OpenCab } from "./cab";
import { useCabWords } from "./cab-words";
import type { Open } from "./Cards";
import { Over, userName } from "./Header";
import type { HomeData } from "./Home";
import { useLayer } from "./layers";
import type { Word } from "./words";
import { BookingPage, CancelPage, MapPage } from "./BookingWindow";
import { SavedPage, TripsPage } from "./MyTrips";

const DiaryPage = lazy(() => import("./Diary").then((m) => ({ default: m.DiaryPage })));
const WalletPage = lazy(() => import("./Wallet").then((m) => ({ default: m.WalletPage })));
const BellsPage = lazy(() => import("./Bells").then((m) => ({ default: m.BellsPage })));
const ProfilePage = lazy(() => import("./Profile").then((m) => ({ default: m.ProfilePage })));
const DeletePage = lazy(() => import("./Profile").then((m) => ({ default: m.DeletePage })));
const HelpPage = lazy(() => import("./Help").then((m) => ({ default: m.HelpPage })));
const SupportPage = lazy(() => import("./Help").then((m) => ({ default: m.SupportPage })));

/** What every page of the cabinet gets. */
export type Room = { cab: Cab; data: HomeData; uid: string; open: Open; go: OpenCab; back: () => void };

const NAV: { page: CabPage; word: Word; art: string }[] = [
  { page: "trip", word: "myBookings", art: "klyuch" }, { page: "fav", word: "saved", art: "granat" }, { page: "diary", word: "diary", art: "dnevnik" }, { page: "wallet", word: "wallet", art: "koshelek" },
  { page: "bell", word: "notifications", art: "kolokol" }, { page: "help", word: "help", art: "fonar" },
];

function Nav({ page, data }: { page: CabPage; data: HomeData }) {
  const { w } = useWords();
  const { c } = useCabWords();
  const { user, mine } = data;
  const unread = mine.all.reduce((n, b) => n + mine.unread(b.id), 0), name = user ? userName(user) : "";
  const at = page === "sup" ? "help" : page;
  return (
    <nav className="cnv" aria-label={c("cabinet")}>
      <CabLink to={{ page: "me" }} current={at === "me"} replace><i className="av_">{(name || user?.email || "H")[0]!.toUpperCase()}</i>{name || w("profile")}</CabLink>
      {NAV.map((x, i) => (
        <Fragment key={x.page}>{i === 4 ? <Link to="/how-it-works"><i><Obj n="sunduk" /></i>{w("useful")}</Link> : null}<CabLink to={{ page: x.page }} current={at === x.page} replace><i><Obj n={x.art} /></i>{w(x.word)}{x.page === "trip" && unread ? <em className="ub" role="img" aria-label={w("newMessage")}>{unread}</em> : null}</CabLink></Fragment>
      ))}
    </nav>
  );
}

/** The cabinet: a full screen on a phone, a window with its own menu on a computer. */
export function Cabinet({ cab, data, open, go, back, close, deep }: { cab: Cab; data: HomeData; open: Open; go: OpenCab; back: () => void; close: () => void; deep: boolean }) {
  const { w } = useWords();
  const { c } = useCabWords();
  const box = useRef<HTMLElement>(null);
  useLayer(true, close, box, true);
  const { user, mine } = data, uid = user?.id ?? "";
  const room: Room = { cab, data, uid, open, go, back };
  const b: MyTrip | undefined = cab.b ? mine.all.find((x) => x.id === cab.b) : undefined;
  const small = cab.w === "cancel" || cab.w === "map" || cab.w === "delete";
  const card = (cab.page === "trip" && !!cab.b) || cab.w === "delete";
  const inner = !!cab.b || !!cab.w || cab.page === "sup";

  let body: ReactNode = null;
  if (!uid && cab.page !== "fav" && cab.page !== "help") body = null;
  else if (cab.w === "delete") body = <DeletePage {...room} />;
  else if (cab.page === "trip" && cab.b) body = !b ? (mine.loading ? null : <div className="tr0 hm-gone"><Obj n="klyuch" /><p>{mine.failed ? w("loadError") : c("bookingGone")}</p>{mine.failed ? <button type="button" className="nB" onClick={mine.retry}>{w("retry")}</button> : <CabLink className="nB" to={{ page: "trip" }} replace>{w("myBookings")}</CabLink>}</div>)
    : cab.w === "cancel" ? <CancelPage {...room} b={b} /> : cab.w === "map" && b.tour?.meeting_point ? <MapPage b={b} /> : <BookingPage key={b.id} {...room} b={b} />;
  else if (cab.page === "trip") body = <TripsPage {...room} />;
  else if (cab.page === "fav") body = <SavedPage {...room} />;
  else if (cab.page === "diary") body = <DiaryPage {...room} />;
  else if (cab.page === "wallet") body = <WalletPage {...room} />;
  else if (cab.page === "bell") body = <BellsPage {...room} />;
  else if (cab.page === "me") body = <ProfilePage {...room} />;
  else body = cab.page === "sup" ? <SupportPage {...room} /> : <HelpPage {...room} />;

  const tabs = cab.page === "trip" || cab.page === "fav";
  const title = w(cab.page === "me" ? "profile" : cab.page === "sup" ? "support" : NAV.find((x) => x.page === cab.page)!.word);
  const arrow = inner && deep ? <button type="button" className="hm-back" aria-label={w("back")} onClick={back}><Icon n="go" /></button> : null;
  return (
    <Over>
      <div id="lay" className={user ? "cab" : undefined} data-hm-modal onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <section className={`sheet ${card ? `tv tc_ ${small ? "" : "tb_"}` : tabs ? "tr_" : "uW"}`} role="dialog" aria-modal="true" aria-label={title} aria-busy={!body} ref={box}>
          {user ? <Nav page={cab.page} data={data} /> : null}
          {card ? (
            <>
              <div className="tvh"><div className="tv1">{arrow}<b /><button type="button" className="tvz" aria-label={w("closeHome")} onClick={close}><Icon n="x" /></button></div></div>
              <div className="tcw"><Suspense fallback={null}>{body}</Suspense></div>
            </>
          ) : (
            <>
              <Suspense fallback={null}>{body}</Suspense>
              <div className="bar">{arrow ?? <i />}<button type="button" aria-label={w("closeHome")} onClick={close}><Icon n="x" /></button></div>
            </>
          )}
        </section>
      </div>
    </Over>
  );
}
