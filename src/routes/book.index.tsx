import { createFileRoute, redirect } from "@tanstack/react-router";

/** The old catalogue. Its links now open the current lists of tours and guides. */
export const Route = createFileRoute("/book/")({
  validateSearch: (s: Record<string, unknown>): { city?: string; category?: string; tab?: string } => ({
    city: typeof s.city === "string" ? s.city : undefined,
    category: typeof s.category === "string" ? s.category : undefined,
    tab: typeof s.tab === "string" ? s.tab : undefined,
  }),
  beforeLoad: ({ search: { city, category, tab } }) => {
    throw redirect({ to: tab === "guides" ? "/guides" : "/tours", search: { city, category } });
  },
});
