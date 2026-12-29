import { useI18n, type Lang } from "@/lib/i18n";

/* Russian and Uzbek for the older panels, keyed by their English text. */
const D: Record<string, [ru: string, uz: string]> = {
  "Name": ["Название", "Nomi"],
  "pending": ["ждёт", "kutmoqda"],
  "Guide": ["Гид", "Gid"],
  "Label": ["Название", "Nomi"],
  "Pop-ups are blocked": ["Браузер не открыл окно", "Brauzer oynani oçmadi"],
  "Revenue (bookings total)": ["Оборот", "Aylanma"],
  "bookings · avg": ["туров, в среднем", "tur, örtaça"],
  "Paid to guides (online)": ["Выплачено гидам", "Gidlarga tölangan"],
  "online bookings": ["туров картой", "tur karta orqali"],
  "Hamroh net profit": ["Доход Hamroh", "Hamroh daromadi"],
  "online": ["картой", "karta"],
  "· cash": ["· наличными", "· naqd"],
  "Service fee": ["Сервисный сбор", "Servis yiğimi"],
  "Online bookings": ["Туры картой", "Karta orqali turlar"],
  "Revenue": ["Оборот", "Aylanma"],
  "Payout to guides": ["Гидам", "Gidlarga"],
  "Commission (profit)": ["Комиссия", "Komissiya"],
  "Bookings": ["Туров", "Turlar"],
  "Cash bookings": ["Туры наличными", "Naqd turlar"],
  "Revenue (guide collects)": ["Получили гиды", "Gidlar oldi"],
  "Our commission": ["Комиссия", "Komissiya"],
  "Statement settlement": ["Расчёты", "Hisob-kitoblar"],
  "Settled:": ["Оплачено:", "Tölangan:"],
  "Pending:": ["Ждём:", "Kutilmoqda:"],
  "Total:": ["Всего:", "Jami:"],
  "Last 12 months": ["Последние 12 месяцев", "Oxirgi 12 oy"],
  "Net profit": ["Доход", "Daromad"],
  "Hamroh revenue": ["Доход Hamroh", "Hamroh daromadi"],
  "Cash, revenue (guide collects)": ["Наличными, получили гиды", "Naqd, gidlar oldi"],
  "Paid to guides": ["Выплачено гидам", "Gidlarga tölangan"],
  "Online, payout to guides": ["Картой, гидам", "Karta, gidlarga"],
  "Cash": ["Наличными", "Naqd"],
  "Cash, commission (profit)": ["Наличными, комиссия", "Naqd, komissiya"],
  "Online, revenue": ["Картой, оборот", "Karta, aylanma"],
  "Avg check": ["Средний чек", "Örtaça çek"],
  "Period": ["Период", "Davr"],
  "Online": ["Картой", "Karta"],
  "Metric": ["Показатель", "Körsatkiç"],
  "Section": ["Раздел", "Bölim"],
  "Statements": ["Расчёты", "Hisob-kitoblar"],
  "Pending": ["Ждём", "Kutilmoqda"],
  "Commission": ["Комиссия", "Komissiya"],
  "Total bookings": ["Всего туров", "Jami turlar"],
  "Average check": ["Средний чек", "Örtaça çek"],
  "Settled": ["Оплачено", "Tölangan"],
  "Value (UZS)": ["Значение, сум", "Qiymat, söm"],
  "Breakdown": ["Подробно", "Batafsil"],
  "Payouts": ["Выплаты", "Tölovlar"],
  "Totals": ["Итого", "Jami"],
  "Total": ["Всего", "Jami"],
  "Online, commission (profit)": ["Картой, комиссия", "Karta, komissiya"],
};
const find = (en: string, lang: Lang) => (lang === "en" ? en.replace(/_/g, " ") : D[en]?.[lang === "ru" ? 0 : 1] ?? en);

export function W({ children }: { children: string }) {
  const { lang } = useI18n();
  return <>{find(children, lang)}</>;
}
export const useW = () => {
  const { lang } = useI18n();
  return (en: string) => find(en, lang);
};
