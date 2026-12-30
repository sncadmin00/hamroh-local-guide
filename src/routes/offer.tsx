import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/offer")({
  head: pageHead("offer"),
  component: () => <Stage cab={{ page: "offer" }} />,
});
