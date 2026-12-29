import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n, type Lang } from "@/lib/i18n";
import { proposeBookingTime, updateBookingStatus } from "@/lib/guide-portal.functions";
import { UZ_MONTH } from "./detail-shared";
import type { L } from "./shared";

/* Texts, dates and forms shared by the guide cabinet and its calendar. */
export const T = {
  nav: { en: "Guide cabinet", ru: "Кабинет гида", uz: "Gid kabineti" },
  back: { en: "Back", ru: "Назад", uz: "Orqaga" },
  out: { en: "Sign out", ru: "Выйти", uz: "Chiqish" },
  home: { en: "Home", ru: "На главную", uz: "Bosh sahifa" },
  failed: { en: "Could not load. Please refresh the page.", ru: "Не удалось загрузить. Обновите страницу.", uz: "Yuklab bo'lmadi. Sahifani yangilang." },
  noGuide: { en: "No guide profile yet", ru: "Профиля гида пока нет", uz: "Gid profili hali yo'q" },
  noGuideText: { en: "This account is not linked to a guide profile. If you have applied, please wait for our reply.", ru: "Этот аккаунт не связан с профилем гида. Если вы подали заявку, дождитесь ответа.", uz: "Bu akkaunt gid profiliga ulanmagan. Ariza topshirgan bo'lsangiz, javobimizni kuting." },
  waiting: { en: "Waiting for your answer", ru: "Ждут ответа", uz: "Javobingiz kutilmoqda" },
  noWaiting: { en: "No new requests.", ru: "Новых заявок нет.", uz: "Yangi so'rovlar yo'q." },
  next: { en: "Upcoming tours", ru: "Ближайшие туры", uz: "Yaqin turlar" },
  past: { en: "Past", ru: "Прошлые", uz: "O'tganlar" },
  late: { en: "Time to answer has passed", ru: "Срок ответа прошёл", uz: "Javob muddati o'tdi" },
  language: { en: "Language", ru: "Язык", uz: "Til" },
  collect: { en: "To collect from the tourist", ru: "К получению от туриста", uz: "Turistdan olinadi" },
  sum: { en: "Total", ru: "Сумма", uz: "Summa" },
  contact: { en: "Contact", ru: "Связь", uz: "Aloqa" },
  confirm: { en: "Confirm", ru: "Подтвердить", uz: "Tasdiqlash" },
  other: { en: "Another time", ru: "Другое время", uz: "Boshqa vaqt" },
  decline: { en: "Decline", ru: "Отказать", uz: "Rad etish" },
  cancel: { en: "Cancel tour", ru: "Отменить тур", uz: "Turni bekor qilish" },
  write: { en: "Message", ru: "Написать", uz: "Yozish" },
  date: { en: "Date", ru: "Дата", uz: "Sana" },
  time: { en: "Time", ru: "Время", uz: "Vaqt" },
  note: { en: "Message to the traveller, optional", ru: "Сообщение туристу, необязательно", uz: "Sayyohga xabar, ixtiyoriy" },
  reason: { en: "Reason, the traveller will see it", ru: "Причина, турист её увидит", uz: "Sabab, sayyoh uni ko'radi" },
  offer: { en: "Suggest", ru: "Предложить", uz: "Taklif qilish" },
  offered: { en: "New time sent", ru: "Новое время отправлено", uz: "Yangi vaqt yuborildi" },
  confirmed: { en: "Tour confirmed", ru: "Тур подтверждён", uz: "Tur tasdiqlandi" },
  declined: { en: "Request declined", ru: "Заявка отклонена", uz: "So'rov rad etildi" },
  cancelled: { en: "Tour cancelled", ru: "Тур отменён", uz: "Tur bekor qilindi" },
  prev: { en: "Previous month", ru: "Прошлый месяц", uz: "Oldingi oy" },
  nextM: { en: "Next month", ru: "Следующий месяц", uz: "Keyingi oy" },
  tour: { en: "Tour", ru: "Тур", uz: "Tur" },
  off: { en: "Day off", ru: "Выходной", uz: "Dam olish kuni" },
  free: { en: "Free.", ru: "Свободно.", uz: "Bo'sh." },
  offText: { en: "Day off, no requests will come.", ru: "Выходной, заявок не будет.", uz: "Dam olish kuni, so'rov kelmaydi." },
  busy: { en: "busy", ru: "занято", uz: "band" },
  makeOff: { en: "Make it a day off", ru: "Сделать выходным", uz: "Dam olish kuni qilish" },
  open: { en: "Open", ru: "Открыть", uz: "Ochish" },
  openDay: { en: "Open the day", ru: "Открыть день", uz: "Kunni ochish" },
  waits: { en: "waiting for your answer", ru: "ждёт ответа", uz: "javob kutmoqda" },
  conflict: { en: "There is a booking on this day. Cancel or move it first.", ru: "На этот день есть бронь. Сначала отмените или перенесите её.", uz: "Bu kunda bron bor. Avval uni bekor qiling yoki ko'chiring." },
  saved: { en: "Saved", ru: "Сохранено", uz: "Saqlandi" },
  asSeen: { en: "What travellers see", ru: "Как видят туристы", uz: "Sayyohlar nimani ko'radi" },
  checked: { en: "Checked", ru: "Проверены", uz: "Tekshirilgan" },
  checking: { en: "In review", ru: "На проверке", uz: "Tekshiruvda" },
  fix: { en: "Needs changes", ru: "Нужны правки", uz: "Tuzatish kerak" },
  add: { en: "Add", ru: "Добавить", uz: "Qo'shish" },
} satisfies Record<string, L>;

export type Booking = {
  id: string; customer_name: string; user_id: string | null; experience: string; language?: string | null;
  date: string; start_time: string | null; duration_minutes: number | null; guests: number; total: number; payment_method?: string | null; status: string; notes: string | null;
  expires_at?: string | null; proposed_date?: string | null; proposed_time?: string | null;
  tour_id?: string | null; tour_price?: number | string | null; tours?: { slug: string; title: string; title_ru: string | null; title_uz: string | null; title_en: string | null; cover_url: string | null; meeting_point: string | null; meeting_lat: number | null; meeting_lng: number | null } | null;
};
/** What the tourist hands over in cash: the guide's price and the service fee together. Empty for online and cancelled bookings. */
export const toCollect = (b: Booking) => (b.payment_method !== "online" && ["pending", "confirmed", "completed"].includes(b.status) ? Number(b.total) : 0);
/* ---- dates: tours run on Tashkent time, UTC+5 all year ---- */
export const MONTH: Record<"en" | "ru", string[]> = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  ru: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
};
const RU_OF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const WEEK: Record<Lang, string[]> = {
  en: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], ru: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"], uz: ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"],
};
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const local = (ms: number) => new Date(ms + 5 * 3600000).toISOString();
export const today = () => local(Date.now()).slice(0, 10);
export const plus = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const at = (day: string) => Date.parse(`${day}T00:00:00+05:00`);
export const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");
export const monthOf = (i: number, lang: Lang) => (lang === "uz" ? cap(UZ_MONTH[i]!) : MONTH[lang][i]!);
export const dayName = (day: string, lang: Lang, short = false) => {
  const i = Number(day.slice(5, 7)) - 1, d = Number(day.slice(8, 10));
  const m = lang === "ru" ? RU_OF[i]! : lang === "uz" ? UZ_MONTH[i]! : MONTH.en[i]!;
  return `${d} ${short ? m.slice(0, 3) : m}`;
};
export const people = (n: number, lang: Lang) => {
  if (lang === "en") return `${n} ${n === 1 ? "guest" : "guests"}`;
  if (lang === "uz") return `${n} mehmon`;
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? "гость" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "гостя" : "гостей"}`;
};
export const leftText = (ms: number, lang: Lang) => {
  const h = Math.floor(ms / 3600000), m = Math.max(1, Math.floor((ms % 3600000) / 60000));
  const u = { en: ["h", "min"], ru: ["ч", "мин"], uz: ["soat", "daqiqa"] }[lang];
  const v = h >= 6 ? `${h} ${u[0]}` : h > 0 ? `${h} ${u[0]} ${m} ${u[1]}` : `${m} ${u[1]}`;
  return lang === "ru" ? `Ответить за ${v}` : lang === "uz" ? `${v} ichida javob bering` : `Answer within ${v}`;
};
export const offeredText = (b: Booking, lang: Lang) => `${{ en: "You suggested", ru: "Вы предложили", uz: "Siz taklif qildingiz" }[lang]} ${dayName(b.proposed_date!, lang)}${b.proposed_time ? `, ${hm(b.proposed_time)}` : ""}`;
export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["cabinet"] });
}

export function useAct(b: Booking) {
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const refresh = useRefresh();
  const statusFn = useServerFn(updateBookingStatus), proposeFn = useServerFn(proposeBookingTime);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    if (busy) return false;
    setBusy(true);
    try { await fn(); toast.success(ok); await refresh(); return true; }
    catch (e) {
      const m = message(e);
      if (m.includes("NOT_CHANGED")) void refresh();
      toast.error(m.includes("NOT_CHANGED") ? { en: "This booking has already changed", ru: "Эта заявка уже изменилась", uz: "Bu buyurtma allaqachon o'zgargan" }[lang]
        : /TIME_(CONFLICT|BLOCKED)/.test(m) ? { en: "This time is taken", ru: "Это время занято", uz: "Bu vaqt band" }[lang]
        : m.includes("PAST_TIME") ? { en: "This time has already passed", ru: "Это время уже прошло", uz: "Bu vaqt o'tib ketgan" }[lang] : m);
      return false;
    }
    finally { setBusy(false); }
  };
  return {
    busy,
    set: (status: "confirmed" | "declined" | "cancelled", reason?: string) => run(() => statusFn({ data: { id: b.id, status, reason: reason?.trim() || undefined } }), T[status][lang]),
    propose: (date: string, time: string, note: string) => run(() => proposeFn({ data: { id: b.id, date, time, note: note.trim() || undefined } }), T.offered[lang]),
  };
}

export function TimeForm({ b, busy, send }: { b: Booking; busy: boolean; send: (date: string, time: string, note: string) => void }) {
  const { lang } = useI18n();
  const [date, setDate] = useState(b.date), [time, setTime] = useState(hm(b.start_time)), [note, setNote] = useState("");
  const same = date === b.date && time === hm(b.start_time);
  return (
    <form className="hc-f" onSubmit={(e) => { e.preventDefault(); if (!same) send(date, time, note); }}>
      <label><span>{T.date[lang]}</span><input type="date" required min={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label><span>{T.time[lang]}</span><input type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <label className="w"><span>{T.note[lang]}</span><textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button className="hh-btn" disabled={busy || same || !date || !time}>{T.offer[lang]}</button>
    </form>
  );
}

/** Refusals always take a second tap, so nothing is declined by accident. */
export function NoForm({ label, busy, send }: { label: string; busy: boolean; send: (reason: string) => void }) {
  const { lang } = useI18n();
  const [reason, setReason] = useState("");
  return (
    <form className="hc-f" onSubmit={(e) => { e.preventDefault(); send(reason); }}>
      <label className="w"><span>{T.reason[lang]}</span><textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <button className="hc-no" disabled={busy}>{label}</button>
    </form>
  );
}
