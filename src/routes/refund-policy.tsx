import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

const URL = "https://hamrohim.com/refund-policy";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    meta: [
      { title: "Refund Policy — Hamroh" },
      { name: "description", content: "Hamroh's refund and cancellation rules." },
      { property: "og:title", content: "Refund Policy — Hamroh" },
      { property: "og:description", content: "Hamroh's refund and cancellation rules." },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: () => <Stage cab={{ page: "refund" }} />,
});
