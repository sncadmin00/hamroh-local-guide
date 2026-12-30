import { createFileRoute } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/become-a-guide")({
  // `form=1`: the application itself, `edit=1`: corrections to the one already sent. `certificate=1` comes from the letter that asks for a certificate.
  validateSearch: (s: Record<string, unknown>): { form?: 1; edit?: 1; certificate?: 1 } => (String(s.certificate) === "1" ? { certificate: 1 } : String(s.edit) === "1" ? { edit: 1 } : String(s.form) === "1" ? { form: 1 } : {}),
  head: () => ({
    meta: [
      { title: "Become a Guide — Hamroh" },
      { name: "description", content: "Join Hamroh as a local guide and share your city with travelers." },
      { property: "og:url", content: "https://hamrohim.com/become-a-guide" },
    ],
    links: [{ rel: "canonical", href: "https://hamrohim.com/become-a-guide" }],
  }),
  component: function Page() { const s = Route.useSearch(); return <Stage cab={{ page: "be", b: s.certificate ? "paper" : s.edit ? "edit" : s.form ? "form" : undefined }} />; },
});
