import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/tools")({
  head: () => ({
    meta: [
      { title: "Tools — Hamroh" },
      { name: "description", content: "Exchange rate, weather, money, transport and a phrasebook for a trip to Uzbekistan." },
      { property: "og:title", content: "Tools — Hamroh" },
      { property: "og:description", content: "Exchange rate, weather, money, transport and a phrasebook for a trip to Uzbekistan." },
      { property: "og:url", content: "https://hamrohim.com/tools" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/tools" }],
  }),
  component: () => <Stage cab={{ page: "tools" }} />,
});
