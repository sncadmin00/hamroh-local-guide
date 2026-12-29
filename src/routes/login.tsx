import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "Sign in — Hamroh" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (search): { redirect?: string } => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  component: function Page() { return <Stage cab={{ page: "login", b: Route.useSearch().redirect }} />; },
});
