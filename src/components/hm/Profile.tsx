import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TelegramLoginButton } from "@/components/TelegramLoginButton";
import { supabase } from "@/integrations/supabase/client";
import { signOutAndRedirect } from "@/lib/auth";
import { getMyTelegramAccount, updateMyTelegramEmail } from "@/lib/telegram.functions";
import { cap, count, Icon, Obj, useWords, type IconName } from "./base";
import { CabLink, type CabPage } from "./cab";
import { useCabWords } from "./cab-words";
import type { Room } from "./Cabinet";
import { useDiaries } from "./Diary";
import { LANGS, Languages, userName } from "./Header";
import { set } from "./store";
import type { Word } from "./words";

// Accounts created through Telegram get a technical address nobody should see.
const real = (email?: string | null) => (email && !email.endsWith("@telegram.hamrohim.com") ? email : "");
const ROWS: { page: CabPage; art: string; word: Word }[] = [{ page: "trip", art: "klyuch", word: "myBookings" }, { page: "fav", art: "granat", word: "saved" }, { page: "diary", art: "dnevnik", word: "diary" }, { page: "wallet", art: "koshelek", word: "wallet" }];
type Edit = "" | "name" | "mail" | "pass" | "tg";

export function ProfilePage({ uid, data: { user } }: Room) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const client = useQueryClient();
  const [langs, setLangs] = useState(false), [edit, setEdit] = useState<Edit>(""), [value, setValue] = useState(""), [old, setOld] = useState(""), [busy, setBusy] = useState(false);
  const telegram = useServerFn(getMyTelegramAccount), telegramMail = useServerFn(updateMyTelegramEmail);
  const tg = useQuery({ queryKey: ["my-telegram", uid], queryFn: () => telegram() });
  const ids = useQuery({ queryKey: ["my-identities", uid], queryFn: async () => (await supabase.auth.getUserIdentities()).data?.identities ?? [] });
  const push = useQuery({
    queryKey: ["push-on", uid],
    queryFn: async () => { const { data } = await supabase.from("notification_preferences").select("bookings_push,messages_push").eq("user_id", uid).maybeSingle(); return data ? data.bookings_push || data.messages_push : true; },
  });
  if (!user) return null;
  const account = tg.data?.account, login = real(user.email), mail = login || account?.email || "", name = (user.user_metadata?.full_name ?? user.user_metadata?.name ?? "") as string;
  const hasPassword = !!login && !!ids.data?.some((i) => i.provider === "email");
  const tgName = account ? (account.telegram_username ? `@${account.telegram_username}` : [account.first_name, account.last_name].filter(Boolean).join(" ") || c("tgOn")) : "";

  const toggle = async () => {
    const on = !push.data;
    client.setQueryData(["push-on", uid], on);
    const { error } = await supabase.from("notification_preferences").upsert({ user_id: uid, bookings_push: on, messages_push: on, system_push: on }, { onConflict: "user_id" });
    if (error) { client.setQueryData(["push-on", uid], !on); toast.error(c("failed")); }
  };
  const start = (e: Edit, v = "") => { setEdit(edit === e ? "" : e); setValue(v); setOld(""); };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const v = value.trim();
    try {
      let said = c("saved");
      if (edit === "name") { const { error } = await supabase.auth.updateUser({ data: { full_name: v } }); if (error) throw error; }
      else if (edit === "mail" && v !== mail) {
        // A Telegram-only account keeps signing in with Telegram; the address is for letters.
        if (!login && account) { await telegramMail({ data: { email: v } }); void tg.refetch(); }
        else { const { error } = await supabase.auth.updateUser({ email: v }); if (error) throw error; said = c("mailSent"); }
      } else if (edit === "pass") {
        if (hasPassword) { const { error } = await supabase.auth.signInWithPassword({ email: login, password: old }); if (error) throw error; }
        const { error } = await supabase.auth.updateUser({ password: value }); if (error) throw error;
        void ids.refetch(); said = c("passwordDone");
      }
      toast.success(said); setEdit("");
    } catch { toast.error(c(edit === "pass" ? "passwordBad" : "failed")); }
    finally { setBusy(false); }
  };
  const row = (icon: IconName, title: string, text: string, e: Edit, v = "", form?: ReactNode) => (
    <div className="hm-ed">
      <button type="button" className="uR" aria-expanded={edit === e} onClick={() => start(e, v)}><i><Icon n={icon} /></i><span><b>{title}</b>{text ? <small>{text}</small> : null}</span><Icon n="go" /></button>
      {edit === e ? form : null}
    </div>
  );
  const form = (field: ReactNode) => <form className="fm uF" onSubmit={save}>{field}<button className="bt" disabled={busy}>{c("save")}</button></form>;
  return (
    <div className="scr"><div className="in">
      <h2>{userName(user) || w("profile")}</h2>
      {ROWS.map((x) => <CabLink key={x.page} className="uR hm-phone" to={{ page: x.page }}><i className="o_"><Obj n={x.art} /></i><span><b>{w(x.word)}</b></span><Icon n="go" /></CabLink>)}
      <Link className="uR hm-phone" to="/how-it-works"><i className="o_"><Obj n="sunduk" /></i><span><b>{w("useful")}</b></span><Icon n="go" /></Link>
      <button type="button" className="uR" aria-haspopup="dialog" onClick={() => setLangs(true)}><i><Icon n="glb" /></i><span><b>{w("language")}</b><small>{LANGS.find((l) => l[0] === lang)![2]}</small></span><Icon n="go" /></button>
      <button type="button" className="uR uN" role="switch" aria-checked={!!push.data} disabled={push.isPending} onClick={() => void toggle()}><i><Icon n="bell" /></i><span><b>{w("notifications")}</b></span><u /></button>
      {row("usr", c("name"), name, "name", name, form(<input required maxLength={80} autoComplete="name" autoFocus value={value} onChange={(e) => setValue(e.target.value)} aria-label={c("name")} />))}
      {row("mail", c("email"), mail, "mail", mail, form(<input type="email" required autoComplete="email" autoFocus value={value} onChange={(e) => setValue(e.target.value)} aria-label={c("email")} />))}
      {row("chat", "Telegram", tgName, "tg", "", account ? <p className="nt hm-c">{c("tgOn")}</p> : <div className="uF hm-tg"><TelegramLoginButton mode="link" onLinked={() => void tg.refetch()} /></div>)}
      {login ? row("key", c("password"), "", "pass", "", form(<>{hasPassword ? <input type="password" required autoComplete="current-password" autoFocus value={old} onChange={(e) => setOld(e.target.value)} placeholder={c("oldPassword")} aria-label={c("oldPassword")} /> : null}<input type="password" required minLength={8} autoComplete="new-password" value={value} onChange={(e) => setValue(e.target.value)} placeholder={c("newPassword")} aria-label={c("newPassword")} /></>)) : null}
      <button type="button" className="nB" onClick={() => signOutAndRedirect("/")}>{w("signOut")}</button>
      <CabLink className="trl r" to={{ page: "me", w: "delete" }}>{w("deleteAccount")}</CabLink>
      {langs ? <Languages close={() => setLangs(false)} /> : null}
    </div></div>
  );
}

/** Says what exactly goes away; the counts are the visitor's own. */
export function DeletePage({ uid, data: { mine }, go }: Room) {
  const { lang } = useWords();
  const { c } = useCabWords();
  const [busy, setBusy] = useState(false);
  const diaries = useDiaries(uid), notes = diaries.data?.reduce((n, d) => n + d.days.length, 0) ?? 0;
  const wipe = async () => {
    setBusy(true);
    try {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      const r = await fetch("/api/public/hooks/delete-account", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(String(r.status));
      set({ plan: {}, seen: [], asked: [], hidden: [], here: [], sent: [] });
      toast(c("deleted"));
      signOutAndRedirect("/");
    } catch { toast.error(c("failed")); setBusy(false); }
  };
  const lines = [mine.next.length ? c("delBookings", mine.next.length) : "", mine.all.length ? c("delChats") : "", notes ? `${c("delDiary")}: ${count(notes, "note", lang)}` : "", c("delWallet")].filter(Boolean);
  return (
    <div className="scr"><div className="tci">
      <h2>{c("deleteQ")}</h2>
      <ul className="inc_ dl_" aria-busy={diaries.isPending}>{lines.map((x) => <li key={x}><Icon n="x" />{cap(x)}</li>)}</ul>
      <button type="button" className="bt cn_x" disabled={busy} onClick={() => void wipe()}>{c("forever")}</button>
      <button type="button" className="bt s" onClick={() => go({ page: "me" }, true)}>{c("keep")}</button>
    </div></div>
  );
}
