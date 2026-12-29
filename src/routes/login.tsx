import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Apple } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useI18n } from "@/lib/i18n";
import { subscribeToNewsletter } from "@/lib/newsletter.functions";
import { sendWelcomeEmail } from "@/lib/lifecycle-emails.functions";
import { trackEvent } from "@/lib/analytics";
import { rememberReturn, safePath, takeReturn } from "@/lib/auth-return";
import { TelegramLoginButton } from "@/components/TelegramLoginButton";
import { Shell } from "@/components/home/detail-shared";
import { CITY, type L } from "@/components/home/shared";
import "@/components/home/booking.css";
import "@/components/home/login.css";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in — Hamroh" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (search): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  component: LoginPage,
});

const T = {
  in: { en: "Sign in", ru: "Вход", uz: "Kirish" },
  up: { en: "New account", ru: "Регистрация", uz: "Ro'yxatdan o'tish" },
  book: { en: "Your guide will reply in the Hamroh chat. Your choice is saved.", ru: "Гид ответит вам в чате Hamroh. Ваш выбор сохранён.", uz: "Hamrohingiz sizga chatda javob beradi. Tanlovingiz saqlandi." },
  google: { en: "Continue with Google", ru: "Войти через Google", uz: "Google orqali kirish" },
  apple: { en: "Continue with Apple", ru: "Войти через Apple", uz: "Apple orqali kirish" },
  or: { en: "or by email", ru: "или по почте", uz: "yoki email orqali" },
  email: { en: "Email", ru: "Почта", uz: "Email" },
  pw: { en: "Password", ru: "Пароль", uz: "Parol" },
  news: { en: "Send me new tours and travel tips", ru: "Присылать новые туры и советы", uz: "Yangi turlar va maslahatlarni yuborib turing" },
  goIn: { en: "Sign in", ru: "Войти", uz: "Kirish" },
  goUp: { en: "Create account", ru: "Создать аккаунт", uz: "Hisob yaratish" },
  wait: { en: "Please wait…", ru: "Подождите…", uz: "Kuting…" },
  noAcc: { en: "I have no account yet", ru: "У меня ещё нет аккаунта", uz: "Menda hali hisob yo'q" },
  hasAcc: { en: "I already have an account", ru: "У меня уже есть аккаунт", uz: "Menda hisob bor" },
  forgot: { en: "Forgot password?", ru: "Забыли пароль?", uz: "Parolni unutdingizmi?" },
  needEmail: { en: "Enter your email first.", ru: "Сначала введите почту.", uz: "Avval emailingizni kiriting." },
  reset: { en: "We sent you a link to set a new password.", ru: "Мы отправили ссылку для нового пароля.", uz: "Yangi parol uchun havola yubordik." },
  confirm: { en: "Open the link we sent to your email, then you will be signed in.", ru: "Откройте ссылку из письма, которое мы отправили, и вы войдёте.", uz: "Emailingizga yuborgan havolamizni oching va siz kirasiz." },
  eBad: { en: "Wrong email or password.", ru: "Неверная почта или пароль.", uz: "Email yoki parol noto'g'ri." },
  eTaken: { en: "This email already has an account. Sign in instead.", ru: "Эта почта уже зарегистрирована. Войдите.", uz: "Bu email allaqachon ro'yxatdan o'tgan. Kiring." },
  eConfirm: { en: "Confirm your email first: open the link we sent.", ru: "Сначала подтвердите почту: откройте ссылку из письма.", uz: "Avval emailni tasdiqlang: xatdagi havolani oching." },
  eShort: { en: "The password needs at least 6 characters, better a longer one.", ru: "Пароль слишком простой. Нужно не меньше 6 символов.", uz: "Parol juda oddiy. Kamida 6 ta belgi kerak." },
  eMany: { en: "Too many attempts. Try again in a few minutes.", ru: "Слишком много попыток. Попробуйте через несколько минут.", uz: "Urinishlar juda ko'p. Bir necha daqiqadan keyin urinib ko'ring." },
  eAny: { en: "Could not sign in. Please try again.", ru: "Не получилось войти. Попробуйте ещё раз.", uz: "Kirib bo'lmadi. Qayta urinib ko'ring." },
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

function LoginPage() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const { lang } = useI18n();
  const subscribe = useServerFn(subscribeToNewsletter);
  const sendWelcome = useServerFn(sendWelcomeEmail);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up">("in");
  const [news, setNews] = useState(false);
  const [error, setError] = useState<L | null>(null);
  const [info, setInfo] = useState<L | null>(null);
  const [busy, setBusy] = useState(false);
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/login`, data: { locale: lang } },
      });
      if (error) throw error;
      // Supabase hides an existing address behind an empty identity list.
      if (data.user && !data.user.identities?.length) return setError(T.eTaken);
      if (!data.session) setInfo(T.confirm);
      trackEvent("signup", { locale: lang });
      await Promise.allSettled([
        data.user ? sendWelcome({ data: { user_id: data.user.id, locale: lang } }) : null,
        news ? subscribe({ data: { email, locale: lang, source: "signup" } }) : null,
      ]);
    } catch (err) {
      setError(reason(err));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) return setError(T.needEmail);
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) setError(reason(error));
    else setInfo(T.reset);
  };

  const provider = async (name: "google" | "apple") => {
    setError(null);
    const result = await lovable.auth.signInWithOAuth(name, { redirect_uri: `${window.location.origin}/login` });
    if (result.error) setError(T.eAny);
  };

  return (
    <Shell>
      <div className="lg">
        <div className="lg-ph"><img src={CITY.samarkand!.img} alt="" /></div>
        <div className="lg-f">
          <h1>{mode === "in" ? T.in[lang] : T.up[lang]}</h1>
          {redirect?.startsWith("/book/") ? <p className="lg-why">{T.book[lang]}</p> : null}
          <div className="lg-by">
            <TelegramLoginButton mode="signin" />
            <button type="button" onClick={() => void provider("google")}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              {T.google[lang]}
            </button>
            <button type="button" onClick={() => void provider("apple")}><Apple aria-hidden="true" />{T.apple[lang]}</button>
          </div>
          <p className="lg-or">{T.or[lang]}</p>
          <form onSubmit={submit}>
            <label><span>{T.email[lang]}</span><input type="email" name="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label><span>{T.pw[lang]}</span><input type="password" name="password" required minLength={6} autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {mode === "up" ? <label className="hb-ok"><input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} /><span>{T.news[lang]}</span></label> : null}
            {info ? <p className="lg-i" role="status">{info[lang]}</p> : null}
            {error ? <p className="hd-err" role="alert">{error[lang]}</p> : null}
            <button type="submit" className="hh-btn" disabled={busy}>{busy ? T.wait[lang] : mode === "in" ? T.goIn[lang] : T.goUp[lang]}</button>
          </form>
          <div className="lg-x">
            <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); setInfo(null); }}>{mode === "in" ? T.noAcc[lang] : T.hasAcc[lang]}</button>
            {mode === "in" ? <button type="button" onClick={() => void forgot()}>{T.forgot[lang]}</button> : null}
          </div>
        </div>
      </div>
    </Shell>
  );
}
