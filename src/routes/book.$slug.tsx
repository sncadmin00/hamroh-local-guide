import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/book/$slug")({
  head: () => ({ meta: [{ title: "Book a tour — Hamroh" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (s: Record<string, unknown>): { date?: string; guests?: number; time?: string; lang?: string } => {
    const guests = Number(s.guests);
    const today = new Date().toISOString().slice(0, 10);
    return {
      date: typeof s.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && s.date >= today ? s.date : undefined,
      guests: Number.isInteger(guests) && guests >= 1 && guests <= 50 ? guests : undefined,
      time: typeof s.time === "string" && /^\d{2}:\d{2}$/.test(s.time) ? s.time : undefined,
      lang: typeof s.lang === "string" ? s.lang : undefined,
    };
  },
  component: BookRoute,
});

function BookRoute() {
  const { slug } = Route.useParams(), { date, guests, time, lang } = Route.useSearch();
  return <Stage view={{ kind: "tour", slug, day: date, time, guests, tongue: lang, ask: true }} />;
}
