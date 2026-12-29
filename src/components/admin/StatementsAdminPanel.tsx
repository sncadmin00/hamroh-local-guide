import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n, type Lang } from "@/lib/i18n";
import { sum } from "@/lib/money";
import {
  adminGenerateStatements, adminGetCommissionRate, adminGetServiceFeeRate, adminListStatements, adminSetCommissionRate, adminSetServiceFeeRate, adminSettleStatement,
} from "@/lib/earnings.functions";
import { dayName, monthOf, today } from "@/components/home/cabinet-parts";
import type { L } from "@/components/home/shared";
import { A, count, errorText, R, Row, Tabs, useOpen, useReload, useRun } from "./admin-parts";
import { HamrohRevenuePanel } from "./HamrohRevenuePanel";

/** Money of one guide for one month. net_amount below zero: the guide owes Hamroh. */
type Statement = {
  id: string; statement_number: string; guide_id: string;
  online_revenue: number; online_payout_to_guide: number; online_bookings_count: number;
  cash_revenue: number; cash_commission_to_us: number; cash_service_fee?: number | null; cash_bookings_count: number;
  net_amount: number; status: "pending" | "settled" | "rolled_over" | "cancelled";
  settled_at: string | null; due_date: string | null; payment_reference: string | null; notes: string | null; guides: { name: string } | null;
};

const T = {
  allPaid: { ru: "Все рассчитались", uz: "Hamma hisob-kitob qildi", en: "Everyone has settled" },
  empty: { ru: "Туров за этот месяц нет", uz: "Bu oyda turlar yöq", en: "No tours this month" },
  paid: { ru: "Оплачено", uz: "Tölangan", en: "Paid" },
  closed: { ru: "Отменено", uz: "Bekor qilingan", en: "Cancelled" },
  moved: { ru: "Перенесено", uz: "Köçirilgan", en: "Carried over" },
  done: { ru: "Проведено туров", uz: "Ötkazilgan turlar", en: "Tours done" },
  cash: { ru: "Наличными гиду", uz: "Gidga naqd", en: "Cash to the guide" },
  card: { ru: "Картой на сайте", uz: "Saytda karta orqali", en: "By card on the site" },
  cardGuide: { ru: "Из них гиду", uz: "Şundan gidga", en: "Of that, to the guide" },
  free: { ru: "Комиссия, первые 3 месяца", uz: "Komissiya, dastlabki 3 oy", en: "Commission, first 3 months" },
  owes: { ru: "Гид должен", uz: "Hamroh tölaşi kerak", en: "The guide owes" },
  owed: { ru: "Гид заплатил", uz: "Hamroh töladi", en: "The guide paid" },
  weOwe: { ru: "Мы должны гиду", uz: "Gidga tölaşimiz kerak", en: "We owe the guide" },
  wePaid: { ru: "Мы заплатили", uz: "Biz töladik", en: "We paid" },
  got: { ru: "Деньги получены", uz: "Pul olindi", en: "Money received" },
  sent: { ru: "Деньги отправлены", uz: "Pul yuborildi", en: "Money sent" },
  marked: { ru: "Отмечено: оплачено", uz: "Belgilandi: tölangan", en: "Marked as paid" },
  due: { ru: "Срок", uz: "Muddat", en: "Due" },
  number: { ru: "Номер отчёта", uz: "Hisobot raqami", en: "Statement" },
  note: { ru: "Платёж", uz: "Tölov", en: "Payment" },
  settings: { ru: "Настройки", uz: "Sozlamalar", en: "Settings" },
  other: { ru: "Другой месяц", uz: "Boşqa oy", en: "Another month" },
  rate: { ru: "Комиссия Hamroh, %", uz: "Hamroh komissiyasi, %", en: "Hamroh commission, %" },
  fee: { ru: "Сервисный сбор, %", uz: "Servis yiğimi, %", en: "Service fee, %" },
  save: { ru: "Сохранить", uz: "Saqlaş", en: "Save" },
  saved: { ru: "Сохранено", uz: "Saqlandi", en: "Saved" },
  bad: { ru: "Введите число от 0 до 89", uz: "0 dan 89 gaça son kiriting", en: "Enter a number from 0 to 89" },
  newOnly: { ru: "Действует только для новых заявок.", uz: "Faqat yangi sörovlarga taalluqli.", en: "Applies to new requests only." },
  make: { ru: "Собрать отчёты", uz: "Hisobotlarni yiğiş", en: "Build statements" },
  makeTell: { ru: "Собрать и отправить гидам", uz: "Yiğiş va gidlarga yuboriş", en: "Build and send to guides" },
  auto: { ru: "Отчёты собираются сами 1 числа каждого месяца.", uz: "Hisobotlar har oyning 1-kunida özi yiğiladi.", en: "Statements are built automatically on the 1st of each month." },
  nothing: { ru: "За этот месяц нет проведённых туров", uz: "Bu oyda ötkazilgan turlar yöq", en: "No completed tours this month" },
  revenue: { ru: "Доход Hamroh", uz: "Hamroh daromadi", en: "Hamroh revenue" },
} satisfies Record<string, L>;

const num = (v: unknown) => Number(v) || 0;
const isOpen = (s: Statement) => s.status === "pending";
const owes = (s: Statement) => Math.max(0, -num(s.net_amount));
const owed = (s: Statement) => Math.max(0, num(s.net_amount));
const waits = (n: number, lang: Lang) => ({ ru: `Ждём ${sum(n, lang)}`, uz: `${sum(n, lang)} kutilmoqda`, en: `Waiting for ${sum(n, lang)}` })[lang];
const pays = (n: number, lang: Lang) => ({ ru: `Отдать ${sum(n, lang)}`, uz: `${sum(n, lang)} beriş kerak`, en: `Pay ${sum(n, lang)}` })[lang];
/** "15" or "12,5": the real share of this month, not today's setting. */
const share = (part: number, whole: number, lang: Lang) => String(Math.round((part / whole) * 1000) / 10).replace(".", lang === "en" ? "." : ",");
const shift = (period: string, n: number) => { const [y, m] = period.split("-").map(Number); return new Date(Date.UTC(y!, m! - 1 + n, 1)).toISOString().slice(0, 7); };

export function StatementsAdminPanel() {
  const { lang } = useI18n();
  const now = today().slice(0, 7);
  const [period, setPeriod] = useState(() => shift(now, -1));
  const listFn = useServerFn(adminListStatements);
  const [year, month] = period.split("-").map(Number) as [number, number];
  const q = useQuery({ queryKey: ["admin", "statements", period], queryFn: async () => (await listFn({ data: { year, month } })) as unknown as Statement[] });
  const o = useOpen();
  const recent = [1, 2, 3, 4].map((n) => shift(now, -n));
  const months = recent.includes(period) ? recent : [...recent, period];
  const label = (p: string) => monthOf(Number(p.slice(5)) - 1, lang) + (p.slice(0, 4) === now.slice(0, 4) ? "" : ` ${p.slice(0, 4)}`);
  const pick = (p: string) => { setPeriod(p); o.close(); };
  const rows = [...(q.data ?? [])].sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || owes(b) - owes(a));
  const total = rows.filter(isOpen).reduce((n, s) => n + owes(s), 0);
  const give = rows.filter(isOpen).reduce((n, s) => n + owed(s), 0);

  return (
    <>
      <Tabs items={months.map((p) => [p, label(p)] as const)} value={period} pick={pick} />
      {q.isError ? <p role="alert">{A.failed[lang]}</p> : !q.data ? null : (
        <>
          <h2>{total ? { ru: `Ждём от гидов ${sum(total, lang)}`, uz: `Gidlardan ${sum(total, lang)} kutilmoqda`, en: `Waiting for ${sum(total, lang)} from guides` }[lang] : give ? pays(give, lang) : rows.length ? T.allPaid[lang] : T.empty[lang]}</h2>
          {total && give ? <p className="ha-hint" style={{ marginBottom: 18 }}>{pays(give, lang)}</p> : null}
          {rows.map((s) => {
            const n = num(s.cash_bookings_count) + num(s.online_bookings_count);
            const em = s.status === "settled" || (isOpen(s) && !num(s.net_amount)) ? T.paid[lang] : s.status === "cancelled" ? T.closed[lang] : s.status === "rolled_over" ? T.moved[lang] : owes(s) ? waits(owes(s), lang) : pays(owed(s), lang);
            return (
              <Row key={s.id} plain open={o.open === s.id} toggle={() => o.toggle(s.id)} title={s.guides?.name ?? s.statement_number} sub={count(n, lang, ["тур", "тура", "туров"], "tur", ["tour", "tours"])} em={em} hot={isOpen(s) && !!num(s.net_amount)}>
                <Box s={s} n={n} lang={lang} />
              </Row>
            );
          })}
        </>
      )}
      <details className="hc-past"><summary>{T.settings[lang]}</summary><Settings period={period} pick={pick} max={now} label={label(period)} lang={lang} /></details>
    </>
  );
}

function Box({ s, n, lang }: { s: Statement; n: number; lang: Lang }) {
  const { busy, run } = useRun(lang, "statements");
  const settle = useServerFn(adminSettleStatement);
  const set = (status: "pending" | "settled") => settle({ data: { statementId: s.id, status, ...(status === "settled" ? { payment_method: "bank" } : { payment_method: "" }) } });
  const cash = num(s.cash_revenue), fee = num(s.cash_service_fee), com = num(s.cash_commission_to_us);
  const paid = s.status === "settled", mine = owes(s), yours = owed(s);
  return (
    <div className="ha-bx one"><div>
      <R k={T.done[lang]}>{n}</R>
      {num(s.cash_bookings_count) ? (
        <>
          <R k={T.cash[lang]}>{sum(cash + fee, lang)}</R>
          {com > 0 && cash > 0 ? <R k={{ ru: `Комиссия Hamroh, ${share(com, cash, lang)}%`, uz: `Hamroh komissiyasi, ${share(com, cash, lang)}%`, en: `Hamroh commission, ${share(com, cash, lang)}%` }[lang]}>{sum(com, lang)}</R> : <R k={T.free[lang]}>0%</R>}
          {fee > 0 && cash > 0 ? <R k={{ ru: `Сервисный сбор, ${share(fee, cash, lang)}%`, uz: `Servis yiğimi, ${share(fee, cash, lang)}%`, en: `Service fee, ${share(fee, cash, lang)}%` }[lang]}>{sum(fee, lang)}</R> : null}
        </>
      ) : null}
      {num(s.online_bookings_count) ? <><R k={T.card[lang]}>{sum(num(s.online_revenue), lang)}</R><R k={T.cardGuide[lang]}>{sum(num(s.online_payout_to_guide), lang)}</R></> : null}
      {mine ? <R k={(paid ? T.owed : T.owes)[lang]}>{sum(mine, lang)}</R> : yours ? <R k={(paid ? T.wePaid : T.weOwe)[lang]}>{sum(yours, lang)}</R> : null}
      {isOpen(s) && s.due_date ? <R k={T.due[lang]}>{dayName(s.due_date, lang)}</R> : null}
      {paid && s.settled_at ? <R k={T.paid[lang]}>{dayName(s.settled_at.slice(0, 10), lang)}</R> : null}
      {s.payment_reference ? <R k={T.note[lang]}>{s.payment_reference}</R> : null}
      {s.notes ? <p className="ha-hint">{s.notes}</p> : null}
      {isOpen(s) && (mine || yours) ? <div className="ha-two"><button type="button" className="hh-btn" disabled={busy} onClick={() => void run(() => set("settled"), T.marked[lang], () => set("pending"))}>{(mine ? T.got : T.sent)[lang]}</button></div> : null}
    </div></div>
  );
}

function Percent({ label, get, set, lang }: { label: string; get: () => Promise<{ rate: number }>; set: (rate: number) => Promise<unknown>; lang: Lang }) {
  const [v, setV] = useState(""), [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { get().then((r) => setV(String(Math.round(r.rate * 10000) / 100))).catch((e) => toast.error(errorText(e, lang))); }, []);
  const save = async () => {
    const n = Number(v.replace(",", "."));
    if (!v.trim() || !Number.isFinite(n) || n < 0 || n >= 90) return void toast.error(T.bad[lang]);
    setBusy(true);
    try { await set(n / 100); toast(T.saved[lang], { duration: 3000 }); } catch (e) { toast.error(errorText(e, lang)); } finally { setBusy(false); }
  };
  return (
    <form className="ha-f ha-pct" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label>{label}<input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} /></label>
      <button className="hc-ln" disabled={busy}>{T.save[lang]}</button>
    </form>
  );
}

function Settings({ period, pick, max, label, lang }: { period: string; pick: (p: string) => void; max: string; label: string; lang: Lang }) {
  const gen = useServerFn(adminGenerateStatements), getRate = useServerFn(adminGetCommissionRate), setRate = useServerFn(adminSetCommissionRate), getFee = useServerFn(adminGetServiceFeeRate), setFee = useServerFn(adminSetServiceFeeRate);
  const reload = useReload();
  const [busy, setBusy] = useState(false), [report, setReport] = useState(false);
  const make = async (notify: boolean) => {
    setBusy(true);
    try {
      const [year, month] = period.split("-").map(Number) as [number, number];
      const r = (await gen({ data: { year, month, notify } })) as { count: number; notified?: number };
      toast(!r.count ? T.nothing[lang] : { ru: `Отчётов: ${r.count}${notify ? `, отправлено: ${r.notified ?? 0}` : ""}`, uz: `Hisobotlar: ${r.count}${notify ? `, yuborildi: ${r.notified ?? 0}` : ""}`, en: `Statements: ${r.count}${notify ? `, sent: ${r.notified ?? 0}` : ""}` }[lang], { duration: 5000 });
      await reload("statements");
    } catch (e) { toast.error(errorText(e, lang)); } finally { setBusy(false); }
  };
  return (
    <div className="ha-in">
      <div className="ha-st">
        <Percent label={T.rate[lang]} get={() => getRate()} set={(rate) => setRate({ data: { rate } })} lang={lang} />
        <Percent label={T.fee[lang]} get={() => getFee()} set={(rate) => setFee({ data: { rate } })} lang={lang} />
      </div>
      <p className="ha-hint">{T.newOnly[lang]}</p>
      <div className="ha-f" style={{ maxWidth: 420 }}><label>{T.other[lang]}<input type="month" min="2024-01" max={max} value={period} onChange={(e) => { if (/^\d{4}-\d{2}$/.test(e.target.value) && e.target.value >= "2024-01") pick(e.target.value); }} /></label></div>
      <div className="ha-bar">
        <button type="button" className="hc-ln" disabled={busy} onClick={() => void make(false)}>{T.make[lang]}</button>
        <button type="button" className="hc-ln" disabled={busy} onClick={() => void make(true)}>{T.makeTell[lang]}</button>
      </div>
      <p className="ha-hint">{T.auto[lang]}</p>
      <details className="ha-q" onToggle={(e) => { if (e.currentTarget.open) setReport(true); }}><summary>{T.revenue[lang]}, {label}</summary>{report ? <div className="hc-old"><HamrohRevenuePanel period={period} /></div> : null}</details>
    </div>
  );
}
