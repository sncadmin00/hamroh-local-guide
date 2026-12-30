import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/refund-policy")({
  head: pageHead("refund"),
  component: () => <Stage cab={{ page: "refund" }} />,
});
