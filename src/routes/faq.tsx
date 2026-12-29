import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "FAQ — Hamroh" },
      { name: "description", content: "Frequently asked questions about booking local guides with Hamroh." },
      { property: "og:title", content: "FAQ — Hamroh" },
      { property: "og:description", content: "Frequently asked questions about booking local guides with Hamroh." },
      { property: "og:url", content: "https://hamrohim.com/faq" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/faq" }],
  }),
  component: () => <Stage cab={{ page: "faq" }} />,
});
