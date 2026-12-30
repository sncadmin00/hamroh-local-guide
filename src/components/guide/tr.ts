import { useI18n } from "@/lib/i18n";
import { newLetters } from "@/lib/uz-letters";

/** Inline translation for guide panels: tr(english, russian, uzbek). */
export function useTr() {
  const { lang } = useI18n();
  return (en: string, ru: string, uz: string) => (lang === "ru" ? ru : lang === "uz" ? newLetters(uz) : en);
}
