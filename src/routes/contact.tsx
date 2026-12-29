import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

const URL = "https://hamrohim.com/contact";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — Hamroh" },
      { name: "description", content: "Send us a message — questions, feedback, partnership." },
      { property: "og:title", content: "Contact — Hamroh" },
      { property: "og:description", content: "Send us a message — questions, feedback, partnership." },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: () => <Stage cab={{ page: "ask" }} />,
});
