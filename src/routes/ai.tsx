import { createFileRoute, useParams } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

// The assistant opens over the home page. `q`: the question it starts with.
export const Route = createFileRoute("/ai")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({ q: typeof s.q === "string" && s.q.trim() ? s.q.trim().slice(0, 300) : undefined }),
  head: () => ({ meta: [{ title: "Hamroh" }, { name: "robots", content: "noindex" }] }),
  component: function Page() {
    const { threadId } = useParams({ strict: false }) as { threadId?: string };
    return <Stage cab={{ page: "ai", b: threadId, f: Route.useSearch().q }} />;
  },
});
