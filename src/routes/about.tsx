import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/about")({
  head: pageHead("about"),
  component: () => <Stage cab={{ page: "about" }} />,
});
