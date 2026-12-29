import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";

const T = {
  ru: ["Страница не найдена", "На главную"],
  uz: ["Sahifa topilmadi", "Bosh sahifaga"],
  en: ["Page not found", "Back home"],
} as const;

export function NotFound() {
  const { lang } = useI18n();
  const [title, home] = T[lang];
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <p className="font-display text-7xl font-bold text-foreground">404</p>
        <h1 className="mt-4 font-display text-2xl">{title}</h1>
        <Link to="/" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">{home}</Link>
      </div>
    </div>
  );
}
