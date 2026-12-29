import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

const URL = "https://hamrohim.com/about";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Hamroh — Verified local guides" },
      { name: "description", content: "Hamroh connects travellers with verified local guides." },
      { property: "og:title", content: "About Hamroh" },
      { property: "og:description", content: "We help travellers discover places through the eyes of locals." },
      { property: "og:url", content: URL },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: () => <Stage cab={{ page: "about" }} />,
});
