import { supabaseAdmin } from "@/integrations/supabase/client.server";

/**
 * Background jobs call /api/public/hooks/* from the database. They prove who they are with a
 * random token the database keeps in its vault (set up on release). The service key also works.
 */
export async function isCron(request: Request): Promise<boolean> {
  const auth = request.headers.get("authorization") ?? request.headers.get("apikey") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : auth.trim();
  if (!token) return false;
  if (token === process.env.SUPABASE_SERVICE_ROLE_KEY) return true;
  if (!/^[0-9a-f]{64}$/.test(token)) return false;
  // The function is newer than the generated types.
  const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (fn: string, args: object) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc("is_job_token", { _token: token });
  if (error) console.error("is_job_token failed", error.message);
  return data === true;
}
