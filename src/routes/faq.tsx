import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/faq")({
  head: pageHead("faq"),
  component: () => <Stage cab={{ page: "faq" }} />,
});
