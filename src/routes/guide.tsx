import { createFileRoute } from "@tanstack/react-router";
import { GuideCab } from "@/components/hm/GuideCab";
import { VIEWS, type At, type View } from "@/components/hm/GuideParts";

// Names of the older pages, still used in letters and notices.
const OLD: Record<string, View | undefined> = { requests: undefined, more: undefined, about: "profile", cities: "profile", languages: "profile" };
const text = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 64) : undefined);

export const Route = createFileRoute("/guide")({
  head: () => ({ meta: [{ title: "Hamroh" }, { name: "robots", content: "noindex" }] }),
  // `gcal` is added by the Google Calendar callback; the page that reads it is «Events».
  validateSearch: (s: Record<string, unknown>): At & { gcal?: string } => ({
    view: s.gcal ? "events" : VIEWS.find((v) => v === s.view) ?? OLD[String(s.view)], id: text(s.id), w: text(s.w), gcal: text(s.gcal),
  }),
  component: function Guide() { const { gcal: _, ...at } = Route.useSearch(); return <GuideCab at={at} />; },
});
