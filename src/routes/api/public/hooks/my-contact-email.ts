/**
 * A real address for an account that has none (Telegram, "Hide my email"). Used by the site and the app.
 *
 * POST { email, locale } -> { id }            sends a code to the address
 * POST { email, id, code } -> { ok, email }   makes it the address of the account
 * Errors: ALREADY, TOO_SOON, NOT_SENT, BAD_CODE, TAKEN
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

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

const Input = z.object({
  email: z.string().trim().toLowerCase().email().max(200), locale: z.enum(["ru", "uz", "en"]).default("ru"),
  id: z.string().uuid().optional(), code: z.string().trim().regex(/^\d{6}$/).optional(),
});
const KNOWN = ["ALREADY", "TOO_SOON", "NOT_SENT", "BAD_CODE", "TAKEN"];
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...corsHeaders(), "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/public/hooks/my-contact-email")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: corsHeaders() }),
      POST: async ({ request }) => {
        const auth = await resolveUser(request);
        if ("error" in auth) return reply({ error: "Unauthorized", message: auth.error }, auth.status);
        const x = Input.safeParse(await request.json().catch(() => null));
        const { realEmail } = await import("@/lib/real-email");
        if (!x.success || !realEmail(x.data.email) || !!x.data.id !== !!x.data.code) return reply({ error: "InvalidInput" }, 400);
        const { confirmContactEmail, sendContactCode } = await import("@/lib/contact-email.server");
        const { email, id, code, locale } = x.data;
        try { return reply(id && code ? await confirmContactEmail(auth.userId, email, id, code) : await sendContactCode(auth.userId, email, locale)); } catch (e) {
          const why = e instanceof Error && KNOWN.includes(e.message) ? e.message : "Failed";
          if (why === "Failed") console.error("[my-contact-email]", e);
          return reply({ error: why }, why === "Failed" ? 500 : 409);
        }
      },
    },
  },
});
