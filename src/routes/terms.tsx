import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/terms")({
  head: pageHead("terms"),
  component: () => <Stage cab={{ page: "terms" }} />,
});
