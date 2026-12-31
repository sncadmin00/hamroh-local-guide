import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function ensureAdmin(userId: string) {
  const { data, error } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

export type AdminReview = { id: string; rating: number; comment: string; reply: string; hidden: boolean; created_at: string; author: string; guide: string; tour: string; photos: string[] };

export const adminListReviews = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminReview[]> => {
    await ensureAdmin(context.userId);
    const { data, error } = await supabaseAdmin.from("reviews")
      .select("id, rating, comment, guide_reply, hidden, created_at, user_id, photos, guides(name), tours(title)")
      .order("created_at", { ascending: false }).limit(1000);
    if (error) throw new Error(error.message);
    const paths = [...new Set(data.flatMap((r) => r.photos ?? []))];
    const [people, signed] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, full_name").in("id", [...new Set(data.map((r) => r.user_id))]),
      paths.length ? supabaseAdmin.storage.from("traveler-media").createSignedUrls(paths, 3600) : null,
    ]);
    if (people.error) throw new Error(people.error.message);
    const url = (p: string) => signed?.data?.find((s) => s.path === p)?.signedUrl;
    return data.map((r) => ({
      id: r.id, rating: r.rating, comment: r.comment ?? "", reply: r.guide_reply ?? "", hidden: r.hidden, created_at: r.created_at,
      author: people.data.find((p) => p.id === r.user_id)?.full_name ?? "", guide: r.guides?.name ?? "", tour: r.tours?.title ?? "",
      photos: (r.photos ?? []).map(url).filter((x): x is string => !!x),
    }));
  });

export const adminHideReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), hidden: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.userId);
    const { data: hit, error } = await supabaseAdmin.from("reviews").update({ hidden: data.hidden }).eq("id", data.id).select("id");
    if (error) throw new Error(error.message);
    if (!hit?.length) throw new Error("NOT_FOUND");
    return { ok: true };
  });

export const adminDeleteReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.userId);
    const { data: hit, error } = await supabaseAdmin.from("reviews").delete().eq("id", data.id).select("photos");
    if (error) throw new Error(error.message);
    if (!hit?.length) throw new Error("NOT_FOUND");
    const photos = hit[0]!.photos ?? [];
    if (photos.length) await supabaseAdmin.storage.from("traveler-media").remove(photos);
    return { ok: true };
  });
