import { createHash } from "crypto";
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getOptionalUserId } from "@/lib/optional-auth.server";

const PER_USER = 60;
const PER_GUEST = 20;
const ALL_GUESTS = 400;

/** One paid AI request for a signed-in person, counted together with the chat. */
export async function spendUserAi(userId: string) {
  const { count, error } = await supabaseAdmin.from("ai_usage_log").select("id", { count: "exact", head: true })
    .eq("user_id", userId).gte("created_at", new Date(Date.now() - 86400000).toISOString());
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= PER_USER) throw new Error("AI_LIMIT");
  const { error: logError } = await supabaseAdmin.from("ai_usage_log").insert({ user_id: userId });
  if (logError) throw new Error(logError.message);
}

/** The guide application is filled in before there is an account, so guests are counted by address and all together. */
export async function spendAi() {
  const userId = await getOptionalUserId();
  if (userId) return spendUserAi(userId);
  const headers = getRequest().headers;
  const ip = headers.get("cf-connecting-ip") ?? headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const who = createHash("sha256").update(`${process.env.SUPABASE_SERVICE_ROLE_KEY}:${ip}`).digest("hex").slice(0, 32);
  const since = new Date(Date.now() - 86400000).toISOString();
  const [own, all] = await Promise.all([
    supabaseAdmin.from("ai_guest_usage").select("id", { count: "exact", head: true }).eq("who", who).gte("created_at", since),
    supabaseAdmin.from("ai_guest_usage").select("id", { count: "exact", head: true }).gte("created_at", since),
  ]);
  if (own.error || all.error) throw new Error((own.error ?? all.error)!.message);
  if ((own.count ?? 0) >= PER_GUEST || (all.count ?? 0) >= ALL_GUESTS) throw new Error("AI_LIMIT");
  const { error } = await supabaseAdmin.from("ai_guest_usage").insert({ who });
  if (error) throw new Error(error.message);
}
