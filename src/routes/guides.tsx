import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/guides")({
  validateSearch: (search: Record<string, unknown>): { city?: string; category?: string; lang?: string } => ({
    city: typeof search.city === "string" ? search.city : undefined,
    category: typeof search.category === "string" ? search.category : undefined,
    lang: typeof search.lang === "string" ? search.lang : undefined,
  }),
  head: () => ({
    meta: [
      { title: "All guides — Hamroh" },
      { name: "description", content: "Browse verified local guides in Uzbekistan." },
      { property: "og:url", content: "https://hamrohim.com/guides" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/guides" }],
  }),
  component: GuidesRoute,
  errorComponent: ({ error }) => <div className="p-8 text-sm text-destructive">{error instanceof Error ? error.message : String(error)}</div>,
});

function GuidesRoute() {
  return <Stage view={{ kind: "guide", list: true, filter: Route.useSearch() }} />;
}
