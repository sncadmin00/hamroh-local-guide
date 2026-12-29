/**
 * «Is your tip still right?» Bearer JWT, the guide's own tips only.
 *   GET   { tip: { id } | null }      the approved tip that has waited longest for an answer
 *   POST  { id, valid }               true: asked again in 90 days; false: hidden, with the place made from it
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { callerGuide, preflight, reply } from "@/lib/hook-auth.server";
import { tellAdmins } from "@/lib/guide-voice.server";

const AGAIN_DAYS = 90;
const Input = z.object({ id: z.string().uuid(), valid: z.boolean() });

export const Route = createFileRoute("/api/public/hooks/guide-tip-check")({
  server: {
    handlers: {
      OPTIONS: preflight,
      GET: async ({ request }) => {
        const g = await callerGuide(request);
        if (g instanceof Response) return g;
        const { data, error } = await supabaseAdmin.from("place_suggestions").select("id, created_at, checked_at" as "id, created_at")
          .eq("submitted_by", g.user_id).eq("source", "guide").eq("status", "approved");
        if (error) return reply({ error: "ServerError" }, 500);
        const since = (r: { created_at: string; checked_at?: string | null }) => Date.parse(r.checked_at ?? r.created_at);
        const old = (data as { id: string; created_at: string; checked_at?: string | null }[]).sort((a, b) => since(a) - since(b))[0];
        return reply({ tip: old && since(old) < Date.now() - AGAIN_DAYS * 86400000 ? { id: old.id } : null });
      },
      POST: async ({ request }) => {
        const g = await callerGuide(request);
        if (g instanceof Response) return g;
        const parsed = Input.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return reply({ error: "ValidationError" }, 400);
        const { id, valid } = parsed.data;
        const { data, error } = await supabaseAdmin.from("place_suggestions")
          .update({ checked_at: new Date().toISOString(), ...(!valid && { status: "outdated" }) } as never)
          .eq("id", id).eq("submitted_by", g.user_id).eq("source", "guide").eq("status", "approved").select("name, place_id" as "name");
        if (error) return reply({ error: "ServerError" }, 500);
        const tip = data?.[0] as { name: string; place_id?: string | null } | undefined;
        if (!tip) return reply({ error: "NotFound" }, 404);
        if (!valid) {
          if (tip.place_id) {
            const off = await supabaseAdmin.from("places").update({ published: false }).eq("id", tip.place_id);
            if (off.error) {
              // Nothing is half hidden: the guide can answer again.
              await supabaseAdmin.from("place_suggestions").update({ status: "approved" }).eq("id", id);
              return reply({ error: "ServerError" }, 500);
            }
          }
          await tellAdmins("guide_tip_outdated", "A guide's tip is no longer right", `${g.name}: ${tip.name}`).catch(() => {});
        }
        return reply({ ok: true });
      },
    },
  },
});
