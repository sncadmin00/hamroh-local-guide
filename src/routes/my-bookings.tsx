import { createFileRoute } from "@tanstack/react-router";
import { cabFrom, type CabSearch, cabSearch } from "@/components/hm/cab";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/my-bookings")({
  validateSearch: (s: Record<string, unknown>): CabSearch => cabSearch(s),
  head: () => ({ meta: [{ title: "My bookings — Hamroh" }, { name: "robots", content: "noindex" }] }),
  component: function Page() {
    return <Stage cab={cabFrom("trip", Route.useSearch())} />;
  },
});
