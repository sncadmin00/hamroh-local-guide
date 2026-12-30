import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/places")({
  head: pageHead("places"),
  component: () => <Stage cab={{ page: "book", b: "places" }} />,
});
