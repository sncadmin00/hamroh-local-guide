import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/places")({
  head: () => ({
    meta: [
      { title: "Places — Hamroh" },
      { name: "description", content: "Places in Tashkent, Samarkand and Bukhara." },
      { property: "og:title", content: "Places — Hamroh" },
      { property: "og:description", content: "Places in Tashkent, Samarkand and Bukhara." },
      { property: "og:url", content: "https://hamrohim.com/places" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/places" }],
  }),
  component: () => <Stage cab={{ page: "book", b: "places" }} />,
});
