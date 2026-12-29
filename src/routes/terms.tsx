import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

const URL = "https://hamrohim.com/terms";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Hamroh" },
      { name: "description", content: "Read the Terms of Service for using Hamroh." },
      { property: "og:title", content: "Terms of Service — Hamroh" },
      { property: "og:description", content: "Read the Terms of Service for using Hamroh." },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: () => <Stage cab={{ page: "terms" }} />,
});
