import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

const URL = "https://hamrohim.com/delete-account";
const TITLE = "Delete your account — Hamroh";
const DESCRIPTION =
  "How to delete your Hamroh: Guides & Tours account, what data is removed, what is kept by law, and how to request deletion by email.";

export const Route = createFileRoute("/delete-account")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: () => <Stage cab={{ page: "erase" }} />,
});
