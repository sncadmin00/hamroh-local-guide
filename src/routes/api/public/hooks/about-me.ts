/**
 * «О себе» for the app's guide application, the same text and the same check as the site form.
 *   GET  -> { ok: true }: the app shows its AI button only when this answers, so an older server hides it.
 *   POST { name, city, years, languages, specialization, ... } -> { bio }. Bearer JWT of any signed-in person
 *        (an applicant is not a guide yet), counted in the shared daily AI limit. Saves nothing.
 */
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { spendUserAi } from "@/lib/ai-limit.server";
import { BioInput } from "@/lib/guide-about";
import { writeAbout } from "@/lib/guide-about.server";
import { preflight, reply } from "@/lib/hook-auth.server";

export const Route = createFileRoute("/api/public/hooks/about-me")({
  server: {
    handlers: {
      OPTIONS: preflight,
      GET: async () => reply({ ok: true }),
      POST: async ({ request }) => {
        const token = /^bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim();
        const { data: who } = token ? await supabaseAdmin.auth.getUser(token) : { data: null };
        if (!who?.user) return reply({ error: "Unauthorized" }, 401);
        const parsed = BioInput.safeParse(await request.json().catch(() => null));
        if (!parsed.success || !(parsed.data.name || parsed.data.specialization || parsed.data.highlight)) return reply({ error: "ValidationError" }, 400);
        const key = process.env.LOVABLE_API_KEY;
        if (!key) return reply({ error: "NotConfigured" }, 503);
        try {
          await spendUserAi(who.user.id);
        } catch (e) {
          return e instanceof Error && e.message === "AI_LIMIT" ? reply({ error: "RateLimited" }, 429) : reply({ error: "ServerError" }, 500);
        }
        try {
          return reply({ bio: await writeAbout(key, parsed.data) });
        } catch (e) {
          console.error("[about-me]", e instanceof Error ? e.message : e);
          return reply({ error: "AIError" }, 502);
        }
      },
    },
  },
});
