import { NotFound } from "@/components/NotFound";
import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/tours")({
  validateSearch: (search: Record<string, unknown>): { city?: string; category?: string; lang?: string } => ({
    city: typeof search.city === "string" ? search.city : undefined,
    category: typeof search.category === "string" ? search.category : undefined,
    lang: typeof search.lang === "string" ? search.lang : undefined,
  }),
  head: pageHead("tours"),
  component: ToursRoute,
  errorComponent: () => <NotFound failed />,
});

function ToursRoute() {
  return <Stage view={{ kind: "tour", list: true, filter: Route.useSearch() }} />;
}
