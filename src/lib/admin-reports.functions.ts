import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function ensureAdmin(userId: string) {
  const { data, error } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Forbidden");
}

type Row = { id: string; reporter_id: string; target_type: "user" | "message" | "review" | "diary"; target_id: string; reported_user_id: string | null; reason: string | null; status: "new" | "done"; created_at: string };
export type Report = { id: string; type: Row["target_type"]; reason: string; status: Row["status"]; created_at: string; from: string; about: string; text: string; diary: string | null; review: { id: string; hidden: boolean } | null };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- content_reports is not in the generated types
const table = () => (supabaseAdmin as any).from("content_reports");

/** What people reported in the app, with the words they reported. */
export const adminListReports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Report[]> => {
    await ensureAdmin(context.userId);
    const { data, error } = await table().select("*").order("created_at", { ascending: false }).limit(500);
    if (error) throw new Error(error.message);
    const rows = data as Row[], of = (t: Row["target_type"]) => rows.filter((r) => r.target_type === t).map((r) => r.target_id);
    const people = [...new Set(rows.flatMap((r) => [r.reporter_id, r.reported_user_id]).filter((x): x is string => !!x))];
    const [profiles, guides, messages, reviews, diaries] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, full_name").in("id", people),
      supabaseAdmin.from("guides").select("user_id, name").in("user_id", people),
      supabaseAdmin.from("booking_messages").select("id, body").in("id", of("message")),
      supabaseAdmin.from("reviews").select("id, comment, hidden").in("id", of("review")),
      supabaseAdmin.from("travel_diaries").select("id, title, is_public").in("id", of("diary")),
    ]);
    for (const x of [profiles, guides, messages, reviews, diaries]) if (x.error) throw new Error(x.error.message);
    const name = (id: string | null) => (id && (guides.data!.find((g) => g.user_id === id)?.name || profiles.data!.find((p) => p.id === id)?.full_name)) || "";
    return rows.map((r) => {
      const diary = diaries.data!.find((x) => x.id === r.target_id);
      return {
        id: r.id, type: r.target_type, reason: r.reason ?? "", status: r.status, created_at: r.created_at, from: name(r.reporter_id), about: name(r.reported_user_id),
        text: r.target_type === "message" ? messages.data!.find((x) => x.id === r.target_id)?.body ?? "" : r.target_type === "review" ? reviews.data!.find((x) => x.id === r.target_id)?.comment ?? "" : diary?.title ?? "",
        diary: diary?.is_public ? diary.id : null,
        review: r.target_type === "review" ? (reviews.data!.filter((x) => x.id === r.target_id).map((x) => ({ id: x.id, hidden: x.hidden }))[0] ?? null) : null,
      };
    });
  });

export const adminSetReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), done: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.userId);
    const { data: hit, error } = await table().update({ status: data.done ? "done" : "new" }).eq("id", data.id).select("id");
    if (error) throw new Error(error.message);
    if (!hit?.length) throw new Error("NOT_FOUND");
    return { ok: true };
  });
