import { NotFound } from "@/components/NotFound";
import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/guides")({
  validateSearch: (search: Record<string, unknown>): { city?: string; category?: string; lang?: string } => ({
    city: typeof search.city === "string" ? search.city : undefined,
    category: typeof search.category === "string" ? search.category : undefined,
    lang: typeof search.lang === "string" ? search.lang : undefined,
  }),
  head: pageHead("guides"),
  component: GuidesRoute,
  errorComponent: () => <NotFound failed />,
});

function GuidesRoute() {
  return <Stage view={{ kind: "guide", list: true, filter: Route.useSearch() }} />;
}
