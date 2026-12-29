import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decideVoice, voicesToCheck } from "@/lib/guide-voice.server";

async function ensureAdmin(userId: string) {
  const { data, error } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

/** Recordings waiting for a check, with a private link to listen for an hour. */
export const adminListVoices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ensureAdmin(context.userId);
    return voicesToCheck();
  });

export const adminSetVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { guide_id: string; path: string; approved: boolean; reason?: string }) =>
    z.object({ guide_id: z.string().uuid(), path: z.string().min(10).max(200), approved: z.boolean(), reason: z.string().trim().max(500).optional() }).parse(input))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.userId);
    await decideVoice(data.guide_id, data.path, data.approved, data.reason);
    return { ok: true };
  });
