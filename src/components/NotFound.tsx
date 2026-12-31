import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { loadAgain } from "@/lib/fresh-page";
import { useI18n } from "@/lib/i18n";
import "@/components/hm/hm.css";
import "@/components/hm/hm-site.css";
import "@/components/hm/hm-info.css";

const T = {
  ru: ["Страница не найдена", "Не получилось открыть", "На главную"],
  uz: ["Sahifa topilmadi", "Oçib bölmadi", "Boş sahifaga"],
  en: ["Page not found", "This page could not open", "Back home"],
} as const;

/** `failed`: the page exists but could not be shown. */
export function NotFound({ failed }: { failed?: boolean; data?: unknown }) {
  const { lang } = useI18n();
  const [title, broken, home] = T[lang];
  useEffect(() => {
    if (failed) loadAgain();
  }, [failed]);
  return (
    <div className="hm hm-lost">
      <img src="/hm/o-astrolyabiya.webp" alt="" />
      <h1>{failed ? broken : title}</h1>
      <Link to="/" className="bt">{home}</Link>
    </div>
  );
}
