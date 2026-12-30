import { createFileRoute, redirect } from "@tanstack/react-router";

/** The advice for a trip lives in the tools now. */
export const Route = createFileRoute("/how-it-works")({
  beforeLoad: () => { throw redirect({ to: "/tools", replace: true }); },
});
