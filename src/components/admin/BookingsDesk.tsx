import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, type Lang } from "@/lib/i18n";
import { sum } from "@/lib/money";
import { updateBookingStatus } from "@/lib/guide-portal.functions";
import { remindGuideAboutBooking, tellGuideBookingCancelled } from "@/lib/admin-desk.functions";
import { dayName, hm, today, type Booking as CabinetBooking } from "@/components/home/cabinet-parts";
import type { L } from "@/components/home/shared";
import { A, count, Empty, own, R, Row, stamp, Sure, Tabs, useOpen, useRun, Why } from "./admin-parts";

export type AdminBooking = CabinetBooking & {
  customer_email: string | null; cancelled_by: string | null; cancelled_free: boolean | null; proposed_note: string | null; created_at: string; source: string; cancellation_reason: string | null;
  guides: { name: string; slug: string } | null;
};

// Only the admin sees how to reach a traveller; guides write in the Hamroh chat.
const contactOf = (b: AdminBooking) => {
  if (b.customer_email && b.customer_email.includes("@") && !b.customer_email.endsWith("@telegram.hamrohim.com")) return b.customer_email;
  return null;
};

const T = {
  waiting: { ru: "Ждут ответа гида", uz: "Gid javobini kutmoqda", en: "Waiting for the guide" },
  next: { ru: "Скоро поедут", uz: "Yaqin safarlar", en: "Coming up" },
  all: { ru: "Все заявки", uz: "Barça sörovlar", en: "All requests" },
  none: { ru: "Заявок пока нет", uz: "Sörovlar hali yöq", en: "No requests yet" },
  tourist: { ru: "Турист", uz: "Sayyoh", en: "Traveller" },
  guide: { ru: "Гид", uz: "Gid", en: "Guide" },
  guests: { ru: "Гостей", uz: "Mehmonlar", en: "Guests" },
  total: { ru: "Сумма", uz: "Summa", en: "Total" },
  notes: { ru: "Пожелание", uz: "Istak", en: "Note" },
  mail: { ru: "Почта", uz: "Poçta", en: "Email" },
  offered: { ru: "Гид предложил", uz: "Gid taklif qildi", en: "The guide suggested" },
  who: { ru: "Кто отменил", uz: "Kim bekor qildi", en: "Cancelled by" },
  free: { ru: "вовремя, бесплатно", uz: "öz vaqtida, bepul", en: "in time, free" },
  paid: { ru: "позже 48 часов", uz: "48 soatdan kam qolganda", en: "less than 48 hours before" },
  chat: { ru: "Чат", uz: "Çat", en: "Chat" },
  silent: { ru: "Сообщений нет", uz: "Xabarlar yöq", en: "No messages" },
  reason: { ru: "Причина отмены", uz: "Bekor qiliş sababi", en: "Reason" },
  source: { ru: "Откуда", uz: "Qayerdan", en: "Source" },
  sources: { ru: "Все источники", uz: "Barça manbalar", en: "All sources" },
  month: { ru: "за 30 дней", uz: "30 kunda", en: "in 30 days" },
  created: { ru: "Создана", uz: "Yaratilgan", en: "Created" },
  status: { ru: "Статус", uz: "Holat", en: "Status" },
  remind: { ru: "Напомнить гиду", uz: "Gidga eslatiş", en: "Remind the guide" },
  reminded: { ru: "Напомнили", uz: "Eslatildi", en: "Reminded" },
  cancel: { ru: "Отменить", uz: "Bekor qiliş", en: "Cancel" },
  cancelIt: { ru: "Отменить заявку", uz: "Sörovni bekor qiliş", en: "Cancel request" },
  why: { ru: "Причина, её увидят турист и гид", uz: "Sabab, uni sayyoh va gid köradi", en: "Reason, the traveller and the guide will see it" },
  cancelled: { ru: "Заявка отменена", uz: "Sörov bekor qilindi", en: "Request cancelled" },
  updated: { ru: "Статус изменён", uz: "Holat özgardi", en: "Status changed" },
  del: { ru: "Удалить", uz: "Öçiriş", en: "Delete" },
  sure: { ru: "Удалить заявку навсегда?", uz: "Sörov butunlay öçirilsinmi?", en: "Delete this request forever?" },
  deleted: { ru: "Заявка удалена", uz: "Sörov öçirildi", en: "Request deleted" },
  late: { ru: "Срок ответа прошёл", uz: "Javob muddati ötdi", en: "Time to answer has passed" },
} satisfies Record<string, L>;

const STATUS: Record<string, L> = {
  all: { ru: "Все", uz: "Hammasi", en: "All" },
  pending: { ru: "Ждут", uz: "Kutmoqda", en: "Waiting" },
  confirmed: { ru: "Подтверждены", uz: "Tasdiqlangan", en: "Confirmed" },
  completed: { ru: "Прошли", uz: "Ötgan", en: "Completed" },
  cancelled: { ru: "Отменены", uz: "Bekor qilingan", en: "Cancelled" },
};
const ONE: Record<string, L> = {
  pending: { ru: "Ждёт ответа", uz: "Javob kutilmoqda", en: "Waiting" },
  confirmed: { ru: "Подтверждена", uz: "Tasdiqlangan", en: "Confirmed" },
  completed: { ru: "Прошла", uz: "Ötgan", en: "Completed" },
  cancelled: { ru: "Отменена", uz: "Bekor qilingan", en: "Cancelled" },
  declined: { ru: "Гид отказал", uz: "Gid rad etdi", en: "Declined" },
  expired: { ru: "Гид не ответил", uz: "Gid javob bermadi", en: "No answer" },
};
const WHO: Record<string, L> = { client: T.tourist, guide: T.guide, admin: { ru: "Hamroh", uz: "Hamroh", en: "Hamroh" } };
type Filter = "all" | "pending" | "confirmed" | "completed" | "cancelled";
const OFF = ["cancelled", "declined", "expired"];

const titleOf = (b: AdminBooking, lang: Lang) => (b.tours && own(b.tours, "title", lang)) || b.experience;
const when = (b: AdminBooking, lang: Lang) => [dayName(b.date, lang), hm(b.start_time)].filter(Boolean).join(", ");
const subOf = (b: AdminBooking, lang: Lang) => {
  const g = b.guides?.name;
  const who = !g ? b.customer_name : lang === "ru" ? `${b.customer_name} и гид ${g}` : lang === "uz" ? `${b.customer_name} va gid ${g}` : `${b.customer_name} with guide ${g}`;
  return `${when(b, lang)}. ${who}`;
};
const left = (b: AdminBooking, lang: Lang): { em?: string; hot?: boolean } => {
  if (!b.expires_at) return {};
  const ms = Date.parse(b.expires_at) - Date.now();
  if (ms <= 0) return { em: T.late[lang], hot: true };
  const h = Math.floor(ms / 3600000), m = Math.max(1, Math.floor(ms / 60000));
  const t = h ? count(h, lang, ["час", "часа", "часов"], "soat", ["hour", "hours"]) : count(m, lang, ["минута", "минуты", "минут"], "daqiqa", ["minute", "minutes"]);
  const one = /^\d*1 (час|минута)$/.test(t);
  return { em: lang === "ru" ? `${one ? "остался" : "осталось"} ${t}`.replace("остался 1 минута", "осталась 1 минута") : lang === "uz" ? `${t} qoldi` : `${t} left`, hot: ms < 3 * 3600000 };
};
export const isWaiting = (b: AdminBooking) => b.status === "pending" && b.date >= today();
const isNext = (b: AdminBooking) => b.status === "confirmed" && (b.start_time ? Date.parse(`${b.date}T${hm(b.start_time)}:00+05:00`) >= Date.now() : b.date >= today());

export function BookingsDesk({ bookings, reminded, start }: { bookings: AdminBooking[]; reminded: string[]; start?: string }) {
  const { lang } = useI18n();
  // Opened from a chat: the booking of that person is already unfolded.
  const from = bookings.find((b) => b.id === start), deep = !!from && !isWaiting(from) && !isNext(from);
  const o = useOpen(from ? (deep ? `all-${from.id}` : from.id) : null);
  const [filter, setFilter] = useState<Filter>("all");
  const [source, setSource] = useState("");
  const [shown, setShown] = useState(deep ? Math.max(30, bookings.indexOf(from!) + 1) : 30);

  const byDate = (a: AdminBooking, b: AdminBooking) => `${a.date}${a.start_time ?? ""}`.localeCompare(`${b.date}${b.start_time ?? ""}`);
  const waiting = bookings.filter(isWaiting).sort((a, b) => (a.expires_at ?? "9").localeCompare(b.expires_at ?? "9"));
  const next = bookings.filter(isNext).sort(byDate);
  const month = Date.now() - 30 * 86400000;
  const sources = [...new Set(bookings.map((b) => b.source).filter(Boolean))].map((s) => [s, bookings.filter((b) => b.source === s && Date.parse(b.created_at) >= month).length] as const);
  const all = bookings.filter((b) => (!source || b.source === source) && (filter === "all" || (filter === "cancelled" ? OFF.includes(b.status) : b.status === filter)));

  const row = (b: AdminBooking, key: string, full = false) => {
    const e = full ? { em: ONE[b.status]?.[lang] ?? b.status } : b.status === "pending" ? left(b, lang) : {};
    return (
      <Row key={key} open={o.open === key} toggle={() => o.toggle(key)} title={titleOf(b, lang)} sub={subOf(b, lang)} {...e} img={b.tours?.cover_url}>
        <Box b={b} lang={lang} full={full} asked={reminded.includes(b.id)} form={o.form} setForm={o.setForm} close={o.close} />
      </Row>
    );
  };

  return (
    <>
      {waiting.length ? <><h2>{T.waiting[lang]}</h2>{waiting.map((b) => row(b, b.id))}</> : null}
      {next.length ? <><h2>{T.next[lang]}</h2>{next.map((b) => row(b, b.id))}</> : null}
      {!waiting.length && !next.length ? <Empty text={T.none[lang]} /> : null}
      {bookings.length ? (
        <details className="hc-past" open={deep || undefined}>
          <summary>{T.all[lang]}</summary>
          <div className="ha-in">
            <div className="ha-tl">
              <Tabs items={(["all", "pending", "confirmed", "completed", "cancelled"] as const).map((k) => [k, STATUS[k]![lang]] as const)} value={filter} pick={(k) => { setFilter(k); o.close(); }} />
              {sources.length > 1 ? (
                <select className="ha-sl" aria-label={T.source[lang]} value={source} onChange={(e) => { setSource(e.target.value); o.close(); }}>
                  <option value="">{T.sources[lang]}</option>
                  {sources.map(([s, n]) => <option key={s} value={s}>{`${s}, ${n} ${T.month[lang]}`}</option>)}
                </select>
              ) : null}
            </div>
            {all.slice(0, shown).map((b) => row(b, `all-${b.id}`, true))}
            {all.length > shown ? <div className="ha-bar"><button type="button" className="hc-ln" onClick={() => setShown((n) => n + 30)}>{{ ru: "Показать ещё", uz: "Yana körsatiş", en: "Show more" }[lang]}</button></div> : null}
          </div>
        </details>
      ) : null}
    </>
  );
}

function Box({ b, lang, full, asked, form, setForm, close }: { b: AdminBooking; lang: Lang; full: boolean; asked: boolean; form: boolean; setForm: (v: boolean) => void; close: () => void }) {
  const { busy, run } = useRun(lang, "bookings", "recent");
  const statusFn = useServerFn(updateBookingStatus), remindFn = useServerFn(remindGuideAboutBooking), tellFn = useServerFn(tellGuideBookingCancelled);
  const [sure, setSure] = useState(false), [chat, setChat] = useState(false);
  const contact = contactOf(b);
  const live = b.status === "pending" || b.status === "confirmed";

  const cancel = async (reason: string) => {
    const ok = await run(async () => {
      await statusFn({ data: { id: b.id, status: "cancelled", reason } });
      // The booking is cancelled already, a failed message to the guide must not look like a failed cancellation.
      await tellFn({ data: { id: b.id } }).catch((e: unknown) => console.error("guide not told", e));
    }, T.cancelled[lang]);
    if (ok) close();
  };
  const change = (status: string) => {
    if (status === "cancelled") return setForm(true);
    void run(async () => {
      if (status === "confirmed") return statusFn({ data: { id: b.id, status } });
      const { error } = await supabase.from("bookings").update({ status }).eq("id", b.id);
      if (error) throw error;
    }, T.updated[lang]);
  };
  const remove = () => run(async () => {
    const { error } = await supabase.from("bookings").delete().eq("id", b.id);
    if (error) throw error;
  }, T.deleted[lang]).then((ok) => { if (ok) close(); });

  return (
    <div className="ha-bx one">
      <div>
        <R k={T.tourist[lang]}>{b.customer_name}</R>
        {contact ? <R k={T.mail[lang]}><a href={`mailto:${contact}`}>{contact}</a></R> : null}
        {b.guides ? <R k={T.guide[lang]}><a href={`/guides/${b.guides.slug}`} target="_blank" rel="noreferrer">{b.guides.name}</a></R> : null}
        <R k={T.guests[lang]}>{b.guests}</R>
        <R k={T.total[lang]}>{sum(b.total, lang)}</R>
        {b.notes?.trim() ? <R k={T.notes[lang]}><span className="v">{b.notes}</span></R> : null}
        {b.proposed_date && live ? <R k={T.offered[lang]}><span className="v">{[dayName(b.proposed_date, lang), hm(b.proposed_time)].filter(Boolean).join(", ")}{b.proposed_note ? `\n${b.proposed_note}` : ""}</span></R> : null}
        {b.status === "cancelled" && b.cancelled_by && WHO[b.cancelled_by] ? <R k={T.who[lang]}>{[WHO[b.cancelled_by]![lang], b.cancelled_by === "client" && b.cancelled_free != null ? (b.cancelled_free ? T.free : T.paid)[lang] : ""].filter(Boolean).join(", ")}</R> : null}
        {b.cancellation_reason ? <R k={T.reason[lang]}><span className="v">{b.cancellation_reason}</span></R> : null}
        {full ? (
          <>
            <R k={T.created[lang]}>{dayName(b.created_at.slice(0, 10), lang)}</R>
            {b.source ? <R k={T.source[lang]}>{b.source}</R> : null}
            <R k={T.status[lang]}>
              <select className="ha-sl" aria-label={T.status[lang]} value={b.status} disabled={busy} onChange={(e) => change(e.target.value)}>
                {[...new Set([b.status, "pending", "confirmed", "cancelled"])].map((s) => (
                  <option key={s} value={s} disabled={(s === "confirmed" && b.status !== "pending") || (s === "cancelled" && !live)}>{ONE[s]?.[lang] ?? s}</option>
                ))}
              </select>
            </R>
          </>
        ) : null}
        {form ? <Why label={T.why[lang]} button={T.cancelIt[lang]} busy={busy} send={cancel} back={() => setForm(false)} lang={lang} />
          : sure ? <Sure text={T.sure[lang]} busy={busy} yes={remove} back={() => setSure(false)} lang={lang} />
          : (
            <div className="ha-two">
              {isWaiting(b) ? (
                <button type="button" className="hh-btn" disabled={asked || busy} onClick={() => void run(() => remindFn({ data: { id: b.id } }), {
                  ru: `${b.guides?.name ?? "Гид"}: напоминание отправлено`, uz: `${b.guides?.name ?? "Hamroh"}: eslatma yuborildi`, en: `${b.guides?.name ?? "Guide"}: reminder sent`,
                }[lang])}>{asked ? T.reminded[lang] : T.remind[lang]}</button>
              ) : null}
              <button type="button" className="hc-ln" aria-expanded={chat} onClick={() => setChat(!chat)}>{T.chat[lang]}</button>
              {live ? <button type="button" className="hc-ln" onClick={() => setForm(true)}>{T.cancel[lang]}</button> : null}
              {full ? <button type="button" className="hc-ln" onClick={() => setSure(true)}>{T.del[lang]}</button> : null}
            </div>
          )}
        {chat ? <Talk b={b} lang={lang} /> : null}
      </div>
    </div>
  );
}

/** The chat of the guide and the traveller. The team only reads it. */
function Talk({ b, lang }: { b: AdminBooking; lang: Lang }) {
  const q = useQuery({
    queryKey: ["admin", "talk", b.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("booking_messages").select("id,sender_role,body,created_at").eq("booking_id", b.id).order("created_at").limit(1000);
      if (error) throw error;
      return data;
    },
  });
  if (!q.data) return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;
  if (!q.data.length) return <p className="ha-hint">{T.silent[lang]}</p>;
  return <div className="sup-log bk-log" role="log" tabIndex={0} aria-label={T.chat[lang]}>{q.data.map((m) => <p key={m.id} className={m.sender_role === "guide" ? "me" : undefined}>{m.body}<small>{`${(m.sender_role === "guide" ? b.guides?.name : b.customer_name) ?? ""}, ${stamp(m.created_at, lang)}`}</small></p>)}</div>;
}
