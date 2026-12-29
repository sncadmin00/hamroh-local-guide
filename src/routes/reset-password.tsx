import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — Hamroh" },
      { name: "description", content: "Set a new password for your Hamroh account." },
      { property: "og:title", content: "Reset password — Hamroh" },
      { property: "og:description", content: "Set a new password for your Hamroh account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Stage cab={{ page: "reset" }} />,
});
