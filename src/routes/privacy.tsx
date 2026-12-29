import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

const URL = "https://hamrohim.com/privacy";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Hamroh" },
      { name: "description", content: "How Hamroh collects and uses your personal data." },
      { property: "og:title", content: "Privacy Policy — Hamroh" },
      { property: "og:description", content: "How Hamroh collects and uses your personal data." },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: () => <Stage cab={{ page: "privacy" }} />,
});
