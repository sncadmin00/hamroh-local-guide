/**
 * Public hook: the app sends a voice sample of a future guide and gets the language level.
 *
 * POST /api/public/hooks/language-test { language, audio_base64, mime_type }
 * -> { heard, language, level, transcript, feedback, proof }. heard: false means there was no speech, record again.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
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

export const Route = createFileRoute("/api/public/hooks/language-test")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: corsHeaders() }),

      POST: async ({ request }) => {
        const auth = await resolveUser(request);
        if ("error" in auth) return Response.json({ error: "Unauthorized", message: auth.error }, { status: auth.status, headers: corsHeaders() });
        const { LanguageInput, assessLanguage } = await import("@/lib/language-test.server");
        const input = LanguageInput.safeParse(await request.json().catch(() => null));
        if (!input.success) return Response.json({ error: "InvalidInput" }, { status: 400, headers: corsHeaders() });
        try {
          const { spendUserAi } = await import("@/lib/ai-limit.server");
          await spendUserAi(auth.userId);
          return Response.json(await assessLanguage(input.data), { headers: corsHeaders() });
        } catch (e) {
          console.error("[language-test]", e);
          const limit = e instanceof Error && e.message === "AI_LIMIT";
          return Response.json({ error: limit ? "AI_LIMIT" : "Failed" }, { status: limit ? 429 : 502, headers: corsHeaders() });
        }
      },
    },
  },
});
