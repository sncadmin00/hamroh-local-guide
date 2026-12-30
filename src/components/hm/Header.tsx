import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { signOutAndRedirect } from "@/lib/auth";
import { useI18n, type Lang } from "@/lib/i18n";
import { first, Icon, Obj, useWords } from "./base";
import { CabLink, type CabPage } from "./cab";
import { useLayer } from "./layers";
import type { Word } from "./words";
import "./hm.css";
import "./hm-cab.css";
import "./hm-book.css";
import "./hm-site.css";
import "./hm-feed.css";

/** `undefined` until the browser has answered, so nothing flashes for a signed-in visitor. */
export function useUser() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => setUser((u) => (e !== "USER_UPDATED" && u?.id === s?.user.id && u !== undefined ? u : s?.user ?? null)));
    return () => sub.subscription.unsubscribe();
  }, []);
  return user;
}
export const userName = (u: User) => {
  const n = (u.user_metadata?.full_name ?? u.user_metadata?.name) as string | undefined;
  return n ? first(n) : "";
};

export const LANGS: [Lang, string, string][] = [["ru", "RU", "Русский"], ["uz", "UZ", "Özbekça"], ["en", "EN", "English"]];
/** `to`: another page; `cab`: a page of the cabinet, opened over the home page. */
type Item = { to?: "/guides"; cab?: CabPage; b?: string; word: Word; art: string };
const ITEMS: Item[] = [
  { cab: "book", word: "guidebook", art: "aist" }, { to: "/guides", word: "guides", art: "doppi" }, { cab: "book", b: "places", word: "places", art: "astrolyabiya" },
  { cab: "trip", word: "myBookings", art: "klyuch" }, { cab: "fav", word: "saved", art: "granat" }, { cab: "diary", word: "diary", art: "dnevnik" },
  { cab: "wallet", word: "wallet", art: "koshelek" }, { cab: "use", word: "useful", art: "sunduk" }, { cab: "bell", word: "notifications", art: "kolokol" },
];

export function Header({ greet, mini }: { greet?: boolean; mini?: { text: string; open: () => void } }) {
  const { lang, w } = useWords();
  const user = useUser();
  const [open, setOpen] = useState<"" | "menu" | "lang">("");
  const [down, setDown] = useState(false);
  const [passed, setPassed] = useState(false);
  const header = useRef<HTMLElement>(null);
  const unread = useQuery({
    queryKey: ["unread-notifications", user?.id], enabled: !!user, staleTime: 60_000,
    queryFn: async () => (await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user!.id).eq("read", false)).count ?? 0,
  });
  useEffect(() => {
    const f = () => { setDown(window.scrollY > 10); setPassed(window.scrollY > (header.current?.offsetHeight ?? 72) + 40); };
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const close = () => setOpen("");
  const dot = unread.data ? <i /> : null;
  const code = LANGS.find((l) => l[0] === lang)!;
  const name = greet && user ? userName(user) : "";
  return (
    <>
      <header id="hd" ref={header} className={down ? "hm-down" : undefined}>
        <div className="n1">
          <Link to="/" aria-label={w("home")}><img src="/hm/logo-t.svg" alt="" />{name ? <span>{w("assalom", name)}</span> : null}</Link>
          <div>
            <button type="button" className="hm-lc" aria-label={w("langIs", code[2])} aria-haspopup="dialog" onClick={() => setOpen("lang")}>{code[1]}</button>
            <button type="button" className="mn" aria-haspopup="true" aria-expanded={open === "menu"} onClick={() => setOpen(open === "menu" ? "" : "menu")}><Icon n="mnu" />{w("menu")}{dot}</button>
          </div>
        </div>
      </header>
      {mini ? (
        <div id="mini" className={passed ? "on" : undefined} inert={!passed}>
          <button type="button" className="nQ" onClick={mini.open}><Icon n="find" />{mini.text}</button>
          <button type="button" className="mm_" aria-label={w("menu")} aria-haspopup="true" onClick={() => setOpen("menu")}><Icon n="mnu" />{dot}</button>
        </div>
      ) : null}
      {open === "menu" ? <Menu user={user ?? null} unread={!!unread.data} close={close} /> : open === "lang" ? <Languages close={close} /> : null}
    </>
  );
}

/** A layer above the page. Not a portal: a tour or guide link is drawn by the server too. */
export const Over = ({ children, guide }: { children: React.ReactNode; guide?: boolean }) => <div className={`hm hm-over ${guide ? "gv_" : ""}`}>{children}</div>;

function Menu({ user, unread, close }: { user: User | null; unread: boolean; close: () => void }) {
  const { w } = useWords();
  const box = useRef<HTMLDivElement>(null);
  useLayer(true, close, box, true);
  const roles = useQuery({
    queryKey: ["my-roles", user?.id], enabled: !!user, staleTime: 5 * 60_000,
    queryFn: async () => {
      const [r, g] = await Promise.all([supabase.from("user_roles").select("role").eq("user_id", user!.id), supabase.from("guides").select("id").eq("user_id", user!.id).maybeSingle()]);
      return { admin: (r.data ?? []).some((x) => x.role === "admin"), guide: !!g.data };
    },
  });
  const go = <Icon n="go" />;
  return (
    <Over>
      <div id="qm" data-hm-modal role="dialog" aria-modal="true" aria-label={w("allPages")} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="qp" ref={box}>
          <div className="qg">
            {ITEMS.map((x) => {
              const inside = <><i><Obj n={x.art} />{x.cab === "bell" && unread ? <em className="hm-dot" /> : null}</i>{w(x.word)}</>;
              return x.cab ? <CabLink key={x.word} to={{ page: x.cab, b: x.b }} onClick={close}>{inside}</CabLink> : <Link key={x.word} to={x.to ?? "/"} onClick={close}>{inside}</Link>;
            })}
          </div>
          {user ? (
            <>
              <CabLink className="qme" to={{ page: "me" }} onClick={close}><i className="av_">{(userName(user) || user.email || "H")[0]!.toUpperCase()}</i><span>{userName(user) || w("profile")}</span>{go}</CabLink>
              {roles.data?.guide ? <Link className="qme" to="/guide" search={{ view: "bookings" } as never} onClick={close}><i className="hm-qi"><Icon n="chat" /></i><span>{w("messages")}</span>{go}</Link> : null}
              {roles.data?.guide ? <Link className="qme" to="/guide" onClick={close}><i className="hm-qi"><Icon n="cal" /></i><span>{w("guideCabinet")}</span>{go}</Link> : null}
              {roles.data?.admin ? <Link className="qme" to="/admin" onClick={close}><i className="hm-qi"><Icon n="shd" /></i><span>{w("admin")}</span>{go}</Link> : null}
            </>
          ) : <Link className="qme" to="/login" onClick={close}><Obj n="dver" /><span>{w("signIn")}</span>{go}</Link>}
          <CabLink className="qme" to={{ page: "tools" }} onClick={close}><i className="hm-qi"><Icon n="tls" /></i><span>{w("tools")}</span>{go}</CabLink>
          <CabLink className="qme" to={{ page: "help" }} onClick={close}><Obj n="fonar" /><span>{w("help")}</span>{go}</CabLink>
          {user ? <button type="button" className="hm-out" onClick={() => { close(); signOutAndRedirect("/"); }}>{w("signOut")}</button> : null}
        </div>
      </div>
    </Over>
  );
}

export function Languages({ close }: { close: () => void }) {
  const { w } = useWords();
  const { lang, setLang } = useI18n();
  const box = useRef<HTMLElement>(null);
  useLayer(true, close, box, true);
  return (
    <Over>
      <div id="lay" data-hm-modal onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <section className="sheet hm-lang" role="dialog" aria-modal="true" aria-label={w("language")} ref={box}>
          <div className="scr"><div className="in">
            <h2>{w("language")}</h2>
            <div className="lng_">
              {LANGS.map(([k, code, name]) => <button key={k} type="button" lang={k} aria-pressed={k === lang} onClick={() => { setLang(k); close(); }}><i aria-hidden="true">{code}</i><b>{name}</b></button>)}
            </div>
          </div></div>
          <div className="bar"><i /><button type="button" aria-label={w("close")} onClick={close}><Icon n="x" /></button></div>
        </section>
      </div>
    </Over>
  );
}
