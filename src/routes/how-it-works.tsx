import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "Good to know — Hamroh" },
      { name: "description", content: "Weather, money, transport and emergency numbers for a trip to Uzbekistan." },
      { property: "og:title", content: "Good to know — Hamroh" },
      { property: "og:description", content: "Weather, money, transport and emergency numbers for a trip to Uzbekistan." },
      { property: "og:url", content: "https://hamrohim.com/how-it-works" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/how-it-works" }],
  }),
  component: () => <Stage cab={{ page: "use" }} />,
});
