import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Shared by the app's guide endpoints: CORS, the signed-in person and the guide behind the account. */
export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};
export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
export const preflight = async () => new Response(null, { status: 204, headers: cors });

export type HookGuide = { id: string; name: string; user_id: string };

/** The caller's own guide row, or the refusal to send back. */
export async function callerGuide(request: Request): Promise<HookGuide | Response> {
  const token = /^bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim();
  if (!token) return reply({ error: "Unauthorized" }, 401);
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return reply({ error: "Unauthorized" }, 401);
  const g = await supabaseAdmin.from("guides").select("id, name, user_id").eq("user_id", data.user.id).maybeSingle();
  if (g.error) return reply({ error: "ServerError" }, 500);
  if (!g.data) return reply({ error: "NotGuide" }, 403);
  return g.data as HookGuide;
}
