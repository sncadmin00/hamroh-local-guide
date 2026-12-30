import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/delete-account")({
  head: pageHead("erase"),
  component: () => <Stage cab={{ page: "erase" }} />,
});
