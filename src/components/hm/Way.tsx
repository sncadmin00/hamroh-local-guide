import type { Point } from "@/lib/guide-check";
import { useI18n } from "@/lib/i18n";
import type { InfoWord } from "./info-words";
import "./hm-guide.css";

export const POINT_NAMES: Record<Point, InfoWord> = { about: "Фото и о себе", phone: "Телефон и почта", places: "Города и темы", langs: "Языки", passport: "Паспорт", paper: "Сертификат гида" };
const STEPS = { ru: ["Заявка", "Проверка", "Проверен", "На сайте"], uz: ["Ariza", "Tekşiruv", "Tekşirilgan", "Saytda"], en: ["Application", "Review", "Verified", "On the site"] };

/** From the application to the site: the same line for the guide and the admin. */
export function Way({ at }: { at: 0 | 1 | 2 | 3 }) {
  const { lang } = useI18n();
  return <ol className="way_">{STEPS[lang].map((x, i) => <li key={x} className={i < at ? "ok" : i === at ? "on" : undefined} aria-current={i === at ? "step" : undefined}>{x}</li>)}</ol>;
}
