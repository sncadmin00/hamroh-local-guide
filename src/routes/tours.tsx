import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/tours")({
  validateSearch: (search: Record<string, unknown>): { city?: string; category?: string; lang?: string } => ({
    city: typeof search.city === "string" ? search.city : undefined,
    category: typeof search.category === "string" ? search.category : undefined,
    lang: typeof search.lang === "string" ? search.lang : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Tours — Hamroh" },
      { name: "description", content: "Curated tour routes across Uzbekistan, led by verified local guides." },
      { property: "og:title", content: "Tours — Hamroh" },
      { property: "og:description", content: "Curated tour routes across Uzbekistan, led by verified local guides." },
      { property: "og:url", content: "https://hamrohim.com/tours" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/tours" }],
  }),
  component: ToursRoute,
  errorComponent: ({ error }) => <div className="p-8 text-sm text-destructive">{error instanceof Error ? error.message : String(error)}</div>,
});

function ToursRoute() {
  return <Stage view={{ kind: "tour", list: true, filter: Route.useSearch() }} />;
}
