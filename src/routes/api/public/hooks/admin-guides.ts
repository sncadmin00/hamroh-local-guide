/**
 * Public hook for the admin screen of the app. Same decisions and letters as in /admin.
 *
 * GET  -> { applications: [... with signed links] }
 * POST { action: "check" | "return" | "accept" | "decline", id, point?, reason? } -> { ok, linked? } | { error }
 */
import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { POINTS } from "@/lib/guide-check";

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

const Input = z.object({
  action: z.enum(["check", "return", "accept", "decline"]),
  id: z.string().uuid(),
  point: z.enum(POINTS).optional(),
  reason: z.string().trim().max(500).default(""),
});
const KNOWN = ["NOT_FOUND", "NOT_CHANGED", "NOT_CHECKED", "NO_CITY", "NO_ACCOUNT", "TOO_SOON"];
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { ...corsHeaders(), "Cache-Control": "no-store" } });

/** null when the caller is an admin, otherwise the answer to send. */
async function refuse(request: Request) {
  const auth = await resolveUser(request);
  if ("error" in auth) return reply({ error: "Unauthorized", message: auth.error }, auth.status);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.rpc("has_role", { _user_id: auth.userId, _role: "admin" });
  return data === true ? null : reply({ error: "Forbidden" }, 403);
}

export const Route = createFileRoute("/api/public/hooks/admin-guides")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: corsHeaders() }),

      GET: async ({ request }) => {
        const no = await refuse(request);
        if (no) return no;
        const { listForApp } = await import("@/lib/guide-decisions.server");
        try { return reply(await listForApp()); } catch (e) { console.error("[admin-guides]", e); return reply({ error: "Failed" }, 500); }
      },

      POST: async ({ request }) => {
        const no = await refuse(request);
        if (no) return no;
        const input = Input.safeParse(await request.json().catch(() => null));
        if (!input.success || (input.data.action === "decline" && input.data.reason.length < 3)) return reply({ error: "InvalidInput" }, 400);
        const { action, id, reason, point } = input.data;
        if (action === "check" && !point) return reply({ error: "InvalidInput" }, 400);
        const d = await import("@/lib/guide-decisions.server");
        try {
          if (action === "accept") {
            const { linked } = await d.acceptApplication(id);
            // Accepted already: a letter that fails must not look like a failed decision.
            await d.tellApplicant(id, "approved").catch((e: unknown) => console.error("approval email failed", e));
            return reply({ ok: true, linked });
          }
          if (action === "decline") await d.declineApplication(id, reason);
          else if (action === "return") await d.returnApplication(id);
          else await d.checkPoint(id, point!, reason.slice(0, 300));
          return reply({ ok: true });
        } catch (e) {
          const code = e instanceof Error && KNOWN.includes(e.message) ? e.message : "Failed";
          if (code === "Failed") console.error("[admin-guides]", e);
          return reply({ error: code }, code === "Failed" ? 500 : 409);
        }
      },
    },
  },
});
