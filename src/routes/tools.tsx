import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/tools")({
  head: pageHead("tools"),
  component: () => <Stage cab={{ page: "tools" }} />,
});
