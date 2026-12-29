import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

const URL = "https://hamrohim.com/support";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Support — Hamroh" },
      { name: "description", content: "Get help with your Hamroh account, bookings, or the mobile app." },
      { property: "og:title", content: "Support — Hamroh" },
      { property: "og:description", content: "Get help with your Hamroh account, bookings, or the mobile app." },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: () => <Stage cab={{ page: "ask" }} />,
});
