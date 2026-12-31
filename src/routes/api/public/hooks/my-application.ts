/**
 * Public hook for the guide's application in the app. Same rules as on /become-a-guide.
 *
 * GET  -> { application: null | { id, stage, ... } }
 * POST { name, phone, about, years, cities, topics, langs, tests, portrait?, id?, paper?, send } -> { ok } | { error }
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { MyChangeInput } from "@/lib/guide-application-input";

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Max-Age": "86400",
  };
}

async function resolveUser(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return { error: "Missing bearer token", status: 401 as const };
  const url = process.env.SUPABASE_URL;
  const pk = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !pk) return { error: "Supabase env missing", status: 500 as const };
  const auth = createClient(url, pk, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data?.user) return { error: "Invalid or expired token", status: 401 as const };
  return { userId: data.user.id };
}

const KNOWN = ["NOT_FOUND", "NOT_CHANGED", "NOT_FULL"];
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...corsHeaders(), "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/public/hooks/my-application")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: corsHeaders() }),

      GET: async ({ request }) => {
        const auth = await resolveUser(request);
        if ("error" in auth) return reply({ error: "Unauthorized", message: auth.error }, auth.status);
        const { getMine } = await import("@/lib/guide-decisions.server");
        try { return reply({ application: await getMine(auth.userId) }); } catch (e) { console.error("[my-application]", e); return reply({ error: "Failed" }, 500); }
      },

      POST: async ({ request }) => {
        const auth = await resolveUser(request);
        if ("error" in auth) return reply({ error: "Unauthorized", message: auth.error }, auth.status);
        const input = MyChangeInput.safeParse(await request.json().catch(() => null));
        if (!input.success) return reply({ error: "InvalidInput" }, 400);
        const { saveMine } = await import("@/lib/guide-decisions.server");
        try { return reply(await saveMine(auth.userId, input.data)); } catch (e) {
          const code = e instanceof Error && KNOWN.includes(e.message) ? e.message : "Failed";
          if (code === "Failed") console.error("[my-application]", e);
          return reply({ error: code }, code === "Failed" ? 500 : 409);
        }
      },
    },
  },
});
