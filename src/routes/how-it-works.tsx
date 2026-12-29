import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How it works — Hamroh" },
      { name: "description", content: "Choose a tour and a day, send a request and pay your guide in cash on the day." },
      { property: "og:title", content: "How it works — Hamroh" },
      { property: "og:description", content: "Choose a tour and a day, send a request and pay your guide in cash on the day." },
      { property: "og:url", content: "https://hamrohim.com/how-it-works" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/how-it-works" }],
  }),
  component: HowItWorksPage,
});

const STEPS = [
  { ru: ["Выберите тур и день", "Свободные дни и время видны в карточке тура."], uz: ["Tur va kunni tanlang", "Boş kunlar va vaqt tur kartasida körinadi."], en: ["Choose a tour and a day", "Free days and times are shown on the tour card."] },
  { ru: ["Отправьте запрос", "Гид подтвердит его или предложит другое время."], uz: ["Sörov yuboring", "Gid uni tasdiqlaydi yoki boşqa vaqt taklif qiladi."], en: ["Send a request", "The guide confirms it or suggests another time."] },
  { ru: ["Договоритесь в чате", "Чат с гидом открывается после запроса."], uz: ["Çatda kelişib oling", "Gid bilan çat sörovdan keyin oçiladi."], en: ["Arrange details in the chat", "The chat with your guide opens after the request."] },
  { ru: ["Оплатите в день тура", "Наличными гиду. Отмена бесплатная за 48 часов до начала."], uz: ["Tur kuni tölang", "Gidga naqd pulda. Boşlanişiga 48 soat qolguncha bekor qiliş bepul."], en: ["Pay on the day", "In cash to your guide. Free cancellation up to 48 hours before the start."] },
] as const;
const T = { title: { ru: "Как это работает", uz: "Bu qanday işlaydi", en: "How it works" }, all: { ru: "Все туры", uz: "Barça turlar", en: "All tours" } };

function HowItWorksPage() {
  const { lang } = useI18n();
  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 container mx-auto px-4 py-12 md:py-20">
        <h1 className="font-display text-4xl md:text-5xl font-semibold text-center">{T.title[lang]}</h1>
        <ol className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={i} className="rounded-2xl bg-card p-6 ring-1 ring-border/60">
              <h2 className="font-display text-xl font-semibold">{i + 1}. {s[lang][0]}</h2>
              <p className="mt-2 text-muted-foreground">{s[lang][1]}</p>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-center">
          <Link to="/tours" className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 font-semibold text-primary-foreground">{T.all[lang]} <ArrowRight className="h-4 w-4" /></Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
