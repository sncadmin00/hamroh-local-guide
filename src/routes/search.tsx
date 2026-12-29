import { createFileRoute, redirect } from "@tanstack/react-router";

const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);

/** The old search page: its links now open the search over the home page, or the filtered tours. */
export const Route = createFileRoute("/search")({
  validateSearch: (s: Record<string, unknown>): { q?: string; city?: string; category?: string; lang?: string } => ({
    q: text(s.q), city: text(s.city), category: text(s.category), lang: text(s.lang),
  }),
  beforeLoad: ({ search: { q, ...rest } }) => {
    if (Object.values(rest).some(Boolean)) throw redirect({ to: "/tours", search: rest, replace: true });
    throw redirect({ to: "/", search: { q: q ?? "" }, replace: true });
  },
});
