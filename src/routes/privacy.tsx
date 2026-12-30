import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/privacy")({
  head: pageHead("privacy"),
  component: () => <Stage cab={{ page: "privacy" }} />,
});
