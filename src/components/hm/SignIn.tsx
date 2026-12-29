import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { TelegramLoginButton } from "@/components/TelegramLoginButton";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/analytics";
import { rememberReturn, safePath, takeReturn } from "@/lib/auth-return";
import { sendWelcomeEmail } from "@/lib/lifecycle-emails.functions";
import { subscribeToNewsletter } from "@/lib/newsletter.functions";
import { Obj } from "./base";
import { CabLink } from "./cab";
import { useInfoWords } from "./info-words";

type L = { ru: string; uz: string; en: string };
const T = {
  needEmail: { en: "Enter your email first.", ru: "Сначала введите почту.", uz: "Avval emailingizni kiriting." },
  reset: { en: "We sent you a link to set a new password.", ru: "Мы отправили ссылку для нового пароля.", uz: "Yangi parol uçun havola yubordik." },
  confirm: { en: "Open the link we sent to your email, then you will be signed in.", ru: "Откройте ссылку из письма, которое мы отправили, и вы войдёте.", uz: "Emailingizga yuborgan havolamizni oçing va siz kirasiz." },
  eBad: { en: "Wrong email or password.", ru: "Неверная почта или пароль.", uz: "Email yoki parol notöğri." },
  eTaken: { en: "This email already has an account. Sign in instead.", ru: "Эта почта уже зарегистрирована. Войдите.", uz: "Bu email allaqaçon röyxatdan ötgan. Kiring." },
  eConfirm: { en: "Confirm your email first: open the link we sent.", ru: "Сначала подтвердите почту: откройте ссылку из письма.", uz: "Avval emailni tasdiqlang: xatdagi havolani oçing." },
  eShort: { en: "The password needs at least 6 characters, better a longer one.", ru: "Пароль слишком простой. Нужно не меньше 6 символов.", uz: "Parol juda oddiy. Kamida 6 ta belgi kerak." },
  eMany: { en: "Too many attempts. Try again in a few minutes.", ru: "Слишком много попыток. Попробуйте через несколько минут.", uz: "Urinişlar juda köp. Bir neça daqiqadan keyin urinib köring." },
  eAny: { en: "Could not sign in. Please try again.", ru: "Не получилось войти. Попробуйте ещё раз.", uz: "Kirib bölmadi. Qayta urinib köring." },
  eSame: { en: "Passwords do not match.", ru: "Пароли не совпадают.", uz: "Parollar mos emas." },
  eLink: { en: "This link is invalid or has expired.", ru: "Ссылка недействительна или устарела.", uz: "Havola yaroqsiz yoki muddati ötgan." },
  done: { en: "Password updated.", ru: "Пароль изменён.", uz: "Parol yangilandi." },
} satisfies Record<string, L>;

const reason = (e: unknown): L => {
  const m = e instanceof Error ? e.message : "";
  if ((e as { status?: number } | null)?.status === 429) return T.eMany;
  if (/invalid login/i.test(m)) return T.eBad;
  if (/already/i.test(m)) return T.eTaken;
  if (/not confirmed/i.test(m)) return T.eConfirm;
  if (/password/i.test(m)) return T.eShort;
  return T.eAny;
};

/** Sign in: a drawn door and three buttons. The email fields appear when Email is pressed. */
export function SignInPage({ redirect }: { redirect?: string }) {
  const { lang, t } = useInfoWords();
  const navigate = useNavigate();
  const subscribe = useServerFn(subscribeToNewsletter), sendWelcome = useServerFn(sendWelcomeEmail);
  const [form, setForm] = useState(false), [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [news, setNews] = useState(false);
  const [error, setError] = useState<L | null>(null), [info, setInfo] = useState<L | null>(null), [busy, setBusy] = useState(false);
  const left = useRef(false);

  useEffect(() => {
    // Every way of signing in may leave this page, so the return path is stored up front.
    if (safePath(redirect)) rememberReturn(redirect);
    let live = true;
    const go = async (userId: string) => {
      if (left.current) return;
      left.current = true;
      let target = safePath(redirect) ?? takeReturn();
      rememberReturn(undefined);
      if (!target) {
        const [{ data: guide }, { data: roles }] = await Promise.all([
          supabase.from("guides").select("id").eq("user_id", userId).maybeSingle(),
          supabase.from("user_roles").select("role").eq("user_id", userId),
        ]);
        target = guide ? "/guide" : roles?.some((r) => r.role === "admin") ? "/admin" : "/";
      }
      if (!live) return;
      void navigate({ href: target, replace: true });
      // The router can miss a navigation right after an OAuth return.
      window.setTimeout(() => { if (window.location.pathname.startsWith("/login")) window.location.replace(target); }, 600);
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session?.user) window.setTimeout(() => { if (live) void go(session.user.id); }, 0);
    });
    void supabase.auth.getSession().then(({ data }) => { if (live && data.session?.user) void go(data.session.user.id); });
    return () => { live = false; left.current = false; sub.subscription.unsubscribe(); };
  }, [navigate, redirect]);

  const clear = () => { setError(null); setInfo(null); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    clear(); setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return;
      }
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/login`, data: { locale: lang } } });
      if (error) throw error;
      // Supabase hides an existing address behind an empty identity list.
      if (data.user && !data.user.identities?.length) return setError(T.eTaken);
      if (!data.session) setInfo(T.confirm);
      trackEvent("signup", { locale: lang });
      await Promise.allSettled([
        data.user ? sendWelcome({ data: { user_id: data.user.id, locale: lang } }) : null,
        news ? subscribe({ data: { email, locale: lang, source: "signup" } }) : null,
      ]);
    } catch (err) { setError(reason(err)); } finally { setBusy(false); }
  };
  const forgot = async () => {
    clear();
    if (!email.trim()) return setError(T.needEmail);
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) setError(reason(error)); else setInfo(T.reset);
  };
  const provider = async (name: "google" | "apple") => {
    clear();
    const result = await lovable.auth.signInWithOAuth(name, { redirect_uri: `${window.location.origin}/login` });
    if (result.error) setError(T.eAny);
  };

  return (
    <div className="scr"><div className="in">
      <h2>{t(form && mode === "up" ? "Новый аккаунт" : "Вход")}</h2>
      <div className="uV"><Obj n="dver" /></div>
      {redirect?.startsWith("/book/") ? <p className="nt">{t("Гид ответит вам в чате Hamroh. Ваш выбор сохранён.")}</p> : null}
      {form ? (
        <form className="fm uF" onSubmit={submit}>
          <input type="email" name="email" required autoFocus autoComplete="email" aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input type="password" name="password" required minLength={6} autoComplete={mode === "in" ? "current-password" : "new-password"} aria-label={t("Пароль")} placeholder={t("Пароль")} value={password} onChange={(e) => setPassword(e.target.value)} />
          {mode === "up" ? <label className="hm-ck"><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} /><span>{t("Присылать новые туры и советы")}</span></label> : null}
          {info ? <p className="nt" role="status">{info[lang]}</p> : null}
          {error ? <p className="g_w" role="alert">{error[lang]}</p> : null}
          <button className="bt" disabled={busy}>{t(mode === "in" ? "Войти" : "Создать аккаунт")}</button>
          <div className="hm-lx">
            <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); clear(); }}>{t(mode === "in" ? "Новый аккаунт" : "Уже есть аккаунт")}</button>
            {mode === "in" ? <button type="button" onClick={() => void forgot()}>{t("Забыли пароль?")}</button> : null}
          </div>
        </form>
      ) : (
        <>
          {error ? <p className="g_w" role="alert">{error[lang]}</p> : null}
          <button type="button" className="bt" onClick={() => void provider("google")}>Google</button>
          <button type="button" className="nB" onClick={() => void provider("apple")}>Apple</button>
          <button type="button" className="nB" onClick={() => { clear(); setForm(true); }}>Email</button>
          <TelegramLoginButton mode="signin" />
        </>
      )}
    </div></div>
  );
}

/** The page behind the link in the letter: a new password. */
export function NewPasswordPage() {
  const { lang, t } = useInfoWords();
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null), [pw, setPw] = useState(""), [pw2, setPw2] = useState("");
  const [error, setError] = useState<L | null>(null), [done, setDone] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => { if (event === "PASSWORD_RECOVERY" || session) setReady(true); });
    void supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); });
    const timer = window.setTimeout(() => setReady((r) => r ?? false), 4000);
    return () => { sub.subscription.unsubscribe(); window.clearTimeout(timer); };
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw !== pw2) return setError(T.eSame);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setError(reason(error));
    setDone(true);
    window.setTimeout(() => void navigate({ to: "/" }), 1500);
  };
  return (
    <div className="scr"><div className="in">
      <h2>{t("Новый пароль")}</h2>
      <div className="uV"><Obj n="dver" /></div>
      {ready === false ? <><p className="nt" role="alert">{T.eLink[lang]}</p><CabLink className="bt" to={{ page: "login" }} replace>{t("Вход")}</CabLink></>
        : done ? <p className="nt" role="status">{T.done[lang]}</p> : (
          <form className="fm uF" onSubmit={submit}>
            <input type="password" required minLength={6} autoComplete="new-password" aria-label={t("Новый пароль")} placeholder={t("Новый пароль")} value={pw} onChange={(e) => setPw(e.target.value)} />
            <input type="password" required minLength={6} autoComplete="new-password" aria-label={t("Повторите пароль")} placeholder={t("Повторите пароль")} value={pw2} onChange={(e) => setPw2(e.target.value)} />
            {error ? <p className="g_w" role="alert">{error[lang]}</p> : null}
            <button className="bt" disabled={busy || !ready}>{t("Сохранить")}</button>
          </form>
        )}
    </div></div>
  );
}
