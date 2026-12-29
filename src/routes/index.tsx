import { NotFound } from "@/components/NotFound";
import { createFileRoute } from "@tanstack/react-router";
import { PAGES, WINDOWS, type Cab } from "@/components/hm/cab";
import { Stage } from "@/components/hm/Stage";

type HomeSearch = { tour?: string; guide?: string; list?: "tours" | "guides"; q?: string; cab?: Cab["page"]; b?: string; w?: Cab["w"]; f?: string };
const text = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 200) : undefined);

export const Route = createFileRoute("/")({
  // A card opened over the home page lives here, while the address bar shows its own link.
  validateSearch: (s: Record<string, unknown>): HomeSearch => ({
    tour: text(s.tour), guide: text(s.guide), list: s.list === "tours" || s.list === "guides" ? s.list : undefined, q: text(s.q),
    cab: PAGES.find((x) => x === s.cab), b: text(s.b), w: WINDOWS.find((x) => x === s.w), f: text(s.f),
  }),
  head: () => ({
    meta: [
      { title: "Hamroh — Verified local guides & tours across Uzbekistan" },
      { name: "description", content: "Book verified local guides and curated tours in Samarkand, Bukhara and Tashkent. Transparent pricing, direct chat with your guide." },
      { property: "og:title", content: "Hamroh — Verified local guides & tours across Uzbekistan" },
      { property: "og:description", content: "Book verified local guides and curated tours in Samarkand, Bukhara and Tashkent." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://hamrohim.com/" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Hamroh — Verified local guides & tours across Uzbekistan" },
      { name: "twitter:description", content: "Local guides and tours in Uzbekistan." },
      { property: "og:image", content: "https://hamrohim.com/__l5e/assets-v1/631a49f9-a9c3-4c97-92a1-d5de188ec08a/og-home-screen.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:image", content: "https://hamrohim.com/__l5e/assets-v1/631a49f9-a9c3-4c97-92a1-d5de188ec08a/og-home-screen.jpg" },
    ],
    links: [
      { rel: "canonical", href: "https://hamrohim.com/" },
    ],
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
        }).replace(/</g, "\\u003c"),
      },
    ],
  }),
  component: HomeRoute,
  errorComponent: ({ error }) => <div className="p-8 text-sm text-destructive">{error instanceof Error ? error.message : String(error)}</div>,
  notFoundComponent: NotFound,
});

function HomeRoute() {
  const { tour, guide, list, q, cab, b, w, f } = Route.useSearch();
  const view = tour ? { kind: "tour" as const, slug: tour } : guide ? { kind: "guide" as const, slug: guide } : list ? { kind: list === "tours" ? ("tour" as const) : ("guide" as const), list: true } : null;
  return <Stage view={view} q={q} cab={cab && { page: cab, b, w, f }} />;
}
