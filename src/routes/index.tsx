import { pageHead } from "@/lib/head";
import { NotFound } from "@/components/NotFound";
import { createFileRoute } from "@tanstack/react-router";
import { PAGES, WINDOWS, type Cab } from "@/components/hm/cab";
import { Stage } from "@/components/hm/Stage";

type HomeSearch = { tour?: string; guide?: string; list?: "tours" | "guides"; q?: string; cab?: Cab["page"]; b?: string; w?: Cab["w"]; f?: string };
const text = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 300) : undefined);

export const Route = createFileRoute("/")({
  // A card opened over the home page lives here, while the address bar shows its own link.
  validateSearch: (s: Record<string, unknown>): HomeSearch => ({
    tour: text(s.tour), guide: text(s.guide), list: s.list === "tours" || s.list === "guides" ? s.list : undefined, q: text(s.q),
    cab: PAGES.find((x) => x === s.cab), b: text(s.b), w: WINDOWS.find((x) => x === s.w), f: text(s.f),
  }),
  head: (ctx) => ({
    ...pageHead("home")(ctx),
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Hamroh",
          url: "https://hamrohim.com/",
          potentialAction: {
            "@type": "SearchAction",
            target: "https://hamrohim.com/?q={query}",
            "query-input": "required name=query",
          },
        }),
      },
    ],
  }),
  component: HomeRoute,
  errorComponent: () => <NotFound failed />,
  notFoundComponent: () => <NotFound />,
});

function HomeRoute() {
  const { tour, guide, list, q, cab, b, w, f } = Route.useSearch();
  const view = tour ? { kind: "tour" as const, slug: tour } : guide ? { kind: "guide" as const, slug: guide } : list ? { kind: list === "tours" ? ("tour" as const) : ("guide" as const), list: true } : null;
  return <Stage view={view} q={q} cab={cab && { page: cab, b, w, f }} />;
}
