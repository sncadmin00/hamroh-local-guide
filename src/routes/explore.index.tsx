import { createFileRoute } from "@tanstack/react-router";
import { BOOK_KINDS } from "@/components/hm/cab";
import { Stage } from "@/components/hm/Stage";

type BookSearch = Partial<Record<(typeof BOOK_KINDS)[number], string>>;

export const Route = createFileRoute("/explore/")({
  validateSearch: (s: Record<string, unknown>): BookSearch => {
    const kind = BOOK_KINDS.find((k) => typeof s[k] === "string" && s[k]);
    return kind ? { [kind]: String(s[kind]).slice(0, 80) } : {};
  },
  head: () => ({
    meta: [
      { title: "Explore — Hamroh" },
      { name: "description", content: "Map, cities, places and facts about Uzbekistan." },
      { property: "og:title", content: "Explore — Hamroh" },
      { property: "og:description", content: "Map, cities, places and facts about Uzbekistan." },
      { property: "og:url", content: "https://hamrohim.com/explore" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/explore" }],
  }),
  component: function Page() {
    const s = Route.useSearch(), kind = BOOK_KINDS.find((k) => s[k]);
    return <Stage cab={{ page: "book", b: kind && `${kind}.${s[kind]}` }} />;
  },
});
