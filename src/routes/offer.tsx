import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/offer")({
  head: () => ({
    meta: [
      { title: "Public Offer · Hamroh" },
      { name: "description", content: "Hamroh public offer governing relations between guides, clients and the platform." },
      { property: "og:url", content: "https://hamrohim.com/offer" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/offer" }],
  }),
  component: () => <Stage cab={{ page: "offer" }} />,
});
