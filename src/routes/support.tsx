import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/support")({
  head: pageHead("support"),
  component: () => <Stage cab={{ page: "ask" }} />,
});
