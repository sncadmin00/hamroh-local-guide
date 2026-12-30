import { createContext, useContext, useEffect, type MouseEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";

export type CabPage = "trip" | "fav" | "diary" | "wallet" | "bell" | "me" | "help" | "sup" | "book" | "ai" | InfoPage;
/** Open to everybody: signing in, becoming a guide and the information. */
export type InfoPage = "login" | "reset" | "be" | "about" | "faq" | "tools" | "terms" | "privacy" | "refund" | "offer" | "ask" | "erase";
/** One page of the cabinet: `b` is the booking opened in "My bookings" or what is open in the guidebook (`city.samarkand`, `art.` with an article, or `places`: the list of places), or a conversation with the assistant, `w` a smaller window inside the page, `f` an open folder of favourites (`none`: cards without a folder) or a question for the assistant. */
export type Cab = { page: CabPage; b?: string; w?: "cancel" | "map" | "share" | "delete" | "memory"; f?: string };

const PATH: Record<CabPage, string> = { trip: "/my-bookings", fav: "/wishlist", diary: "/diary", wallet: "/wallet", bell: "/notifications", me: "/settings", help: "/help", sup: "/help", book: "/explore", ai: "/ai",
  login: "/login", reset: "/reset-password", be: "/become-a-guide", about: "/about", faq: "/faq", tools: "/tools", terms: "/terms", privacy: "/privacy", refund: "/refund-policy", offer: "/offer", ask: "/contact", erase: "/delete-account" };
export const PAGES = Object.keys(PATH) as CabPage[];
export const WINDOWS = ["cancel", "map", "share", "delete", "memory"] as const;
/** Pages a guest can see without signing in. */
export const OPEN_PAGES: CabPage[] = ["fav", "help", "book", "login", "reset", "be", "about", "faq", "tools", "terms", "privacy", "refund", "offer", "ask", "erase"];
/** The application itself needs an account, the page about it does not. */
export const needsUser = (c: Cab) => !OPEN_PAGES.includes(c.page) || (c.page === "be" && !!c.b);
/** What can be opened inside the guidebook. */
export const BOOK_KINDS = ["city", "story", "fact", "place"] as const;

/** The page's own link, shown in the address bar and working when opened directly. */
export const cabPath = (c: Cab) => {
  if (c.page === "book" && c.b === "places") return "/places";
  if (c.page === "book" && c.b?.startsWith("art.")) return `/explore/${encodeURIComponent(c.b.slice(4))}`;
  if (c.page === "ai") return c.b ? `/ai/${c.b}` : c.f ? `/ai?q=${encodeURIComponent(c.f)}` : "/ai";
  const q = new URLSearchParams();
  if (c.page === "login" || c.page === "be") { if (c.b) q.set(c.page === "login" ? "redirect" : c.b === "form" || c.b === "edit" ? c.b : "certificate", c.page === "login" ? c.b : "1"); return PATH[c.page] + (c.b ? `?${q}` : ""); }
  if (c.b && c.page === "book") { const i = c.b.indexOf("."); q.set(c.b.slice(0, i), c.b.slice(i + 1)); }
  else if (c.b) q.set("b", c.b);
  if (c.w) q.set("w", c.w);
  if (c.f) q.set("f", c.f);
  if (c.page === "sup") q.set("chat", "1");
  const s = q.toString();
  return PATH[c.page] + (s ? `?${s}` : "");
};
export type CabSearch = { b?: string; w?: Cab["w"]; f?: string; chat?: number };
export const cabSearch = (s: Record<string, unknown>): CabSearch => ({ b: typeof s.b === "string" && s.b ? s.b.slice(0, 64) : undefined, w: WINDOWS.find((x) => x === s.w), f: typeof s.f === "string" && s.f ? s.f.slice(0, 64) : undefined, chat: s.chat ? 1 : undefined });
/** Reads the same link back. */
export const cabFrom = (page: CabPage, s: CabSearch): Cab => ({ page: page === "help" && s.chat ? "sup" : page, b: s.b, w: s.w, f: s.f });

export type OpenCab = (c: Cab, replace?: boolean) => void;
/** Set by the home page: there the cabinet opens over it. On other pages the link simply leads to the cabinet. */
export const CabContext = createContext<{ user: User | null | undefined; open: OpenCab } | null>(null);

export function CabLink({ to, className, children, onClick, label, current, replace }: { to: Cab; className?: string; children: ReactNode; onClick?: () => void; label?: string; current?: boolean; replace?: boolean }) {
  const home = useContext(CabContext);
  const guest = home?.user === null && needsUser(to);
  const go = (e: MouseEvent) => {
    onClick?.();
    if (!home || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    home.open(guest ? { page: "login", b: cabPath(to) } : to, replace);
  };
  // Without the home page around, the cabinet page itself asks a guest to sign in.
  return <a className={className} href={guest ? loginFor(cabPath(to)) : cabPath(to)} aria-label={label} aria-current={current ? "page" : undefined} onClick={go}>{children}</a>;
}
export const loginFor = (path: string) => `/login?redirect=${encodeURIComponent(path)}`;

/** A guest on a page of their own goes to sign in and comes back. A stored session may still be restoring: then not at once. */
export function useSignIn(path: string | null, user: User | null | undefined) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!path || user !== null) return;
    const t = setTimeout(() => void navigate({ to: "/login", search: { redirect: path } as never, replace: true }), Object.keys(localStorage).some((k) => /^sb-.*-auth-token/.test(k)) ? 1500 : 0);
    return () => clearTimeout(t);
  }, [path, user, navigate]);
}
