import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { requestAccountDeletion } from "@/lib/account-deletion.functions";
import { submitFeedback } from "@/lib/feedback.functions";
import { LEGAL } from "@/lib/legal-content";
import { getCurrentOffer } from "@/lib/legal-offer.functions";
import { getRates } from "@/lib/usd-rate.functions";
import { ERASE } from "@/lib/delete-account-content";
import { Icon, money, Obj, useWords, type IconName } from "./base";
import { CabLink, type Cab } from "./cab";
import { newLetters, useInfoWords, type InfoWord } from "./info-words";

const Page = ({ title, children }: { title: string; children: ReactNode }) => <div className="scr"><div className="in"><h2>{title}</h2>{children}</div></div>;
const Ask = () => { const { t } = useInfoWords(); return <CabLink className="bt s" to={{ page: "ask" }}><Icon n="chat" />{t("Спросить поддержку")}</CabLink>; };

export function AboutPage() {
  const { t } = useInfoWords();
  const row = (art: string, title: InfoWord, to: Cab) => <CabLink className="uR" to={to}><i className="o_"><Obj n={art} /></i><span><b>{t(title)}</b></span><Icon n="go" /></CabLink>;
  return (
    <Page title={t("О Hamroh")}>
      <p className="hm-ld">{t("Hamroh по-узбекски значит «спутник». Сервис соединяет туристов с проверенными местными гидами.")}</p>
      {row("svitok", "Вопросы", { page: "faq" })}
      {row("monety", "Возвраты", { page: "refund" })}
      {row("zamok", "Конфиденциальность", { page: "privacy" })}
      <div className="uA two"><a className="nB" href="mailto:hello@hamrohim.com">Email</a><a className="nB" target="_blank" rel="noopener noreferrer" href="https://www.instagram.com/hamrohguides/">Instagram</a></div>
      <p className="uO">{t("Оператор: Ark Labs MChJ")}</p>
    </Page>
  );
}

const FAQ: [InfoWord, InfoWord][] = [
  ["Бронирование", "День и время выбираются на странице тура. Заявка уходит гиду, он подтверждает её или предлагает другое время."],
  ["Проверка гидов", "Hamroh проверяет сертификат гида и проводит собеседование. После проверки у гида появляется отметка Verified."],
  ["Цена", "Цену тура устанавливает гид. Она видна до бронирования."], ["Связь с гидом", "Чат с гидом открывается внутри брони."],
  ["Отмена", "Бесплатно за 48 часов до тура."], ["Языки", "Язык тура выбирается при брони, вместе с числом гостей."],
];
export function FaqPage() {
  const { t } = useInfoWords();
  return (
    <Page title={t("Вопросы")}>
      <div className="dc">{FAQ.map(([h, p]) => [<h3 key={h}>{t(h)}</h3>, <p key={p}>{t(p)}</p>, h === "Отмена" ? <CabLink key="r" className="ml" to={{ page: "refund" }}>{t("Политика возврата")}</CabLink> : null])}</div>
      <Ask />
    </Page>
  );
}

export function DocPage({ doc }: { doc: keyof typeof LEGAL }) {
  const { lang } = useWords();
  const d = LEGAL[doc][lang] ?? LEGAL[doc].en, x = (s: string) => (lang === "uz" ? newLetters(s) : s);
  return <div className="scr"><div className="in"><small className="kk">{x(d.updated)}</small><h2>{x(d.title)}</h2><div className="dc">{d.sections.map(([h, p]) => [<h3 key={h}>{x(h)}</h3>, <p key={p}>{x(p)}</p>])}</div></div></div>;
}

/** The offer is written by the team in plain text with # headings, - lists and **bold**. */
export function OfferPage() {
  const { lang, w, t } = useInfoWords();
  const load = useServerFn(getCurrentOffer);
  const q = useQuery({ queryKey: ["offer"], staleTime: 3600000, queryFn: () => load() });
  const o = q.data, raw = o ? (lang === "ru" ? o.content_ru : lang === "uz" ? newLetters(o.content_uz) : o.content_en) : "";
  const bold = (s: string) => s.split(/\*\*(.+?)\*\*/).map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p));
  const blocks = raw.split(/\n(?=#)|\n\s*\n/).flatMap((b) => { const s = b.trim(); if (!s) return []; const h = /^#+\s/.test(s); return h ? s.split(/\n(.*)/s).filter((p) => p.trim()) : [s]; });
  return (
    <div className="scr"><div className="in">
      {o ? <small className="kk">{`${o.version}, ${new Date(o.published_at).toLocaleDateString(lang === "en" ? "en-GB" : "ru-RU")}`}</small> : null}
      {/^#\s/.test(blocks[0] ?? "") ? null : <h2>{t("Публичная оферта")}</h2>}
      {q.isError ? <p className="nt" role="alert">{w("loadError")}</p> : null}
      <div className="dc">{blocks.map((b, i) => /^#\s/.test(b) ? <h2 key={i}>{b.slice(2)}</h2> : /^#+\s/.test(b) ? <h3 key={i}>{b.replace(/^#+\s/, "")}</h3>
        : /^-\s/m.test(b) ? <ul key={i}>{b.split("\n").filter((s) => s.trim()).map((s) => <li key={s}>{bold(s.replace(/^-\s/, ""))}</li>)}</ul> : <p key={i}>{bold(b.replace(/\n/g, " "))}</p>)}</div>
    </div></div>
  );
}

const MONTHS = [[7, -1], [10, 0], [15, 5], [21, 10], [27, 14], [32, 18], [34, 20], [33, 18], [28, 13], [21, 8], [14, 4], [9, 0]];
const deg = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}°`;
const MONEY = ["USD", "EUR", "GBP", "RUB"] as const;
const clock = () => new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" });
type Fact = [key: string, icon: IconName, title: InfoWord, small: InfoWord, text: InfoWord];
const BEFORE: Fact[] = [
  ["in", "ok", "Въезд", "виза по паспорту", "Паспорт действует ещё не менее 3 месяцев после въезда. Регистрация нужна в течение 3 дней: в отеле её делает персонал, в частном доме хозяин."],
  ["we", "sun", "Погода", "по месяцам", "Самарканд, обычно днём и ночью"],
  ["mo", "wal", "Деньги", "карта и наличные", "Карты принимают в крупных отелях и ресторанах, на базарах нужны сумы. Обменники не берут повреждённые купюры и доллары старше 2013 года."],
  ["me", "plus", "Лекарства", "рецепт с собой", "Рецептурные лекарства вносят в таможенную декларацию. Препараты с кодеином тоже."],
  ["si", "tel", "Связь", "eSIM или местная SIM", "eSIM работает сразу после прилёта. Местную SIM оформляют по паспорту в аэропорту или офисе оператора."],
  ["tr", "rail", "Транспорт", "поезд и такси", "Ташкент – Самарканд чуть больше 2 часов на скоростном поезде. По городу такси через Yandex Go, цена видна до поездки."],
  ["so", "plug", "Розетки", "типы C и F", "Для британских и американских вилок нужен переходник."],
  ["ti", "clk", "Время", "в Ташкенте", "UTC+5 круглый год."],
];
const THERE: Fact[] = [
  ["id", "ok", "Паспорт", "всегда с собой", "Это требование закона, полиция может проверить документы."],
  ["ob", "wal", "Обмен денег", "банк или официальный обменник", "Обмен с рук запрещён. Мелкие купюры нужны для базара и такси."],
  ["tr", "car", "Транспорт", "такси, метро, поезд", "Такси через Yandex Go, цена видна до поездки. Метро есть в Ташкенте."],
  ["od", "shd", "В мавзолеях и мечетях", "закрытые плечи и колени", "В дом и на ковёр входят без обуви."],
  ["rg", "pin", "Регистрация", "в течение 3 дней", "В отеле её делает персонал, в частном доме хозяин."],
  BEFORE[4]!, BEFORE[6]!,
];

function Rate({ title }: { title?: string }) {
  const { lang, t } = useInfoWords();
  const load = useServerFn(getRates);
  const rates = useQuery({ queryKey: ["rates"], staleTime: 3600000, queryFn: () => load() });
  const [sum, setSum] = useState("100"), [cur, setCur] = useState<(typeof MONEY)[number]>("USD");
  if (!rates.data) return null;
  return (
    <>
      {title ? <h3>{title}</h3> : null}
      <div className="cx">
        <div className="cx1"><input inputMode="decimal" maxLength={9} value={sum} onChange={(e) => setSum(e.target.value.replace(/[^\d.,]/g, ""))} aria-label={t("Сумма")} /><div className="chips">{MONEY.map((k) => <button key={k} type="button" aria-pressed={cur === k} onClick={() => setCur(k)}>{k}</button>)}</div></div>
        <output>{money(Math.round((Number(sum.replace(",", ".")) || 0) * rates.data[cur]), lang)}</output><small>{t("Курс ЦБ на ¤", rates.data.date)}</small>
      </div>
    </>
  );
}

/** Russian, English, Uzbek. */
const PHRASES = [["Здравствуйте", "Hello", "Assalomu alaykum"], ["Спасибо", "Thank you", "Rahmat"], ["Сколько стоит?", "How much is it?", "Qança turadi?"], ["Где туалет?", "Where is the toilet?", "Hojatxona qayerda?"], ["Воды, пожалуйста", "Water, please", "Suv bering, iltimos"], ["Без острого", "Not spicy, please", "Aççiq bölmasin"], ["Я потерялся", "I'm lost", "Men adaşib qoldim"], ["Помогите", "Help me, please", "Yordam bering"]] as const;
export function ToolsPage() {
  const { lang, t } = useInfoWords();
  const { w } = useWords();
  return (
    <Page title={w("tools")}>
      <div className="nD fD"><CabLink to={{ page: "diary" }}><Obj n="dnevnik" />{w("diary")}</CabLink><CabLink to={{ page: "wallet" }}><Obj n="koshelek" />{w("wallet")}</CabLink></div>
      <Rate title={t("Курс валют")} />
      {lang === "uz" ? null : <><h3>{t("Разговорник")}</h3><ul className="fP">{PHRASES.map((x) => <li key={x[2]}><small>{x[lang === "en" ? 1 : 0]}</small><b lang="uz">{x[2]}</b></li>)}</ul></>}
      <h3>{t("Экстренные номера")}</h3>
      <div className="fE">{([["112", "Все службы"], ["103", "Скорая"], ["1173", "Для туристов"]] as const).map(([n, x]) => <a key={n} href={`tel:${n}`}><b>{n}</b><small>{t(x)}</small></a>)}</div>
    </Page>
  );
}

export function UsefulPage() {
  const { lang, t } = useInfoWords();
  const [there, setThere] = useState(false), [open, setOpen] = useState(""), [now, setNow] = useState("");
  useEffect(() => { setThere(Intl.DateTimeFormat().resolvedOptions().timeZone === "Asia/Tashkent" || Intl.DateTimeFormat().resolvedOptions().timeZone === "Asia/Samarkand"); setNow(clock()); const i = setInterval(() => setNow(clock()), 20000); return () => clearInterval(i); }, []);
  const month = new Date().getMonth(), name = (i: number) => new Intl.DateTimeFormat(lang === "uz" ? "uz-Latn" : lang, { month: "long" }).format(new Date(2026, i, 1));
  return (
    <Page title={t("Полезное")}>
      <section className="us2">
        <div className="chips seg" role="group" aria-label={t("Когда")}>{([false, true] as const).map((x) => <button key={String(x)} type="button" aria-pressed={there === x} onClick={() => { setThere(x); setOpen(""); }}>{t(x ? "На месте" : "До поездки")}</button>)}</div>
        {there ? (
          <>
            <Rate />
            <div className="hm-em"><a href="tel:112"><b>112</b><small>{t("экстренный номер")}</small></a><a href="tel:1173"><b>1173</b><small>{t("для туристов, English")}</small></a></div>
          </>
        ) : null}
        {(there ? THERE : BEFORE).map(([k, icon, title, small, text]) => (
          <div className="ur" key={k}>
            <button type="button" aria-expanded={open === k} onClick={() => setOpen(open === k ? "" : k)}><Icon n={icon} /><span><b>{t(title)}</b><small>{k === "ti" ? `${now} ${t(small)}` : t(small)}</small></span><Icon n="dn" /></button>
            {open === k ? <div className="ux">{k === "we" ? <><p className="kk">{t(text)}</p><div className="yr" tabIndex={0} role="group" aria-label={t("Температура по месяцам")}>{MONTHS.map((_, i) => (month + i) % 12).map((i) => <div key={i}><small>{name(i)}</small><b>{deg(MONTHS[i]![0]!)}</b><small>{deg(MONTHS[i]![1]!)}</small></div>)}</div></> : <p>{t(text)}</p>}</div> : null}
          </div>
        ))}
      </section>
    </Page>
  );
}

/** A guest without an account writes by email; a signed-in visitor gets the support chat instead. */
export function WritePage() {
  const { t } = useInfoWords();
  const submit = useServerFn(submitFeedback);
  const [v, setV] = useState({ name: "", email: "", message: "" }), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await submit({ data: { ...v, page: window.location.pathname } }); setSent(true); } catch { toast.error(t("Не получилось. Попробуйте ещё раз.")); } finally { setBusy(false); }
  };
  const f = (k: keyof typeof v) => ({ required: true, value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  return (
    <Page title={t("Поддержка")}>
      {sent ? <p className="hm-ld" role="status">{t("Спасибо, ответим на почту.")}</p> : (
        <form className="fm uF" onSubmit={send}>
          <input {...f("name")} maxLength={120} autoComplete="name" aria-label={t("Ваше имя")} placeholder={t("Ваше имя")} />
          <input {...f("email")} type="email" maxLength={255} autoComplete="email" aria-label="Email" placeholder="Email" />
          <textarea {...f("message")} minLength={5} maxLength={2000} rows={5} aria-label={t("Сообщение")} placeholder={t("Сообщение")} />
          <button className="bt" disabled={busy}>{t("Отправить")}</button>
        </form>
      )}
      <CabLink className="uR" to={{ page: "faq" }}><i className="o_"><Obj n="svitok" /></i><span><b>{t("Вопросы")}</b></span><Icon n="go" /></CabLink>
      <a className="nB" href="mailto:hello@hamrohim.com">hello@hamrohim.com</a>
    </Page>
  );
}

/** Asked for by the app stores: how to delete an account, with a request for those who cannot sign in. */
export function ErasePage() {
  const { lang } = useWords();
  const submit = useServerFn(requestAccountDeletion);
  const [email, setEmail] = useState(""), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const d = ERASE[lang] ?? ERASE.en, x = (s: string) => (lang === "uz" ? newLetters(s) : s);
  const send = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { const r = reason.trim(); await submit({ data: { email, ...(r ? { reason: r } : {}) } }); setSent(true); } catch { toast.error(x(d.failed)); } finally { setBusy(false); }
  };
  return (
    <Page title={x(d.h)}>
      <div className="dc">
        <p>{x(d.intro)}</p>
        <h3>{x(d.appH)}</h3><ol>{d.appSteps.map((s) => <li key={s}>{x(s)}</li>)}</ol>
        <h3>{x(d.formH)}</h3><p>{x(d.formSub)}</p>
        {sent ? <p role="status"><b>{x(d.sent)}</b></p> : (
          <form className="fm uF" onSubmit={send}>
            <input required type="email" maxLength={255} autoComplete="email" aria-label={x(d.email)} placeholder={x(d.email)} value={email} onChange={(e) => setEmail(e.target.value)} />
            <textarea maxLength={1000} rows={3} aria-label={x(d.reason)} placeholder={x(d.reason)} value={reason} onChange={(e) => setReason(e.target.value)} />
            <button className="bt" disabled={busy}>{x(d.send)}</button>
          </form>
        )}
        <h3>{x(d.deletedH)}</h3><ul>{d.deleted.map((s) => <li key={s}>{x(s)}</li>)}</ul>
        <h3>{x(d.keptH)}</h3><p>{x(d.kept)}</p>
        <h3>{x(d.timeH)}</h3><p>{x(d.time)}</p>
      </div>
    </Page>
  );
}
