import { createFileRoute } from "@tanstack/react-router";
import { cabFrom, type CabSearch, cabSearch } from "@/components/hm/cab";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/notifications")({
  validateSearch: (s: Record<string, unknown>): CabSearch => cabSearch(s),
  head: () => ({ meta: [{ title: "Notifications — Hamroh" }, { name: "robots", content: "noindex" }] }),
  component: function Page() {
    return <Stage cab={cabFrom("bell", Route.useSearch())} />;
  },
});
