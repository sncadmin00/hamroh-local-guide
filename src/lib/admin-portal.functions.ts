import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createNotification } from "@/lib/notifications.server";
import { approveRevision, ownPhotoName, rejectRevision, revisionsToCheck } from "@/lib/tour-revision.server";
import { sendTelegramMessage } from "@/lib/telegram-notifications.server";

const TOUR = {
  live: { ru: "Тур опубликован", uz: "Tur saytga chiqdi", en: "Your tour is live" },
  fix: { ru: "Тур нужно поправить", uz: "Turni tuzatish kerak", en: "Your tour needs a change" },
};
/** The guide learns the decision in the bell and in Telegram. A failure here never blocks the decision. */
async function tellGuideAboutTour(tourId: string, what: keyof typeof TOUR, reason?: string) {
  try {
    const { data } = await supabaseAdmin.from("tours").select("title, slug, guides(user_id, locale)").eq("id", tourId).maybeSingle();
    const g = data?.guides as unknown as { user_id: string | null; locale: string | null } | null;
    if (!data || !g?.user_id) return;
    const title = TOUR[what][g.locale === "uz" || g.locale === "en" ? g.locale : "ru"];
    const body = reason ? `${data.title}. ${reason}` : data.title;
    await createNotification(supabaseAdmin, { userId: g.user_id, type: "tour_status", title, body, icon: what === "live" ? "✅" : "✏️", link: "/guide?view=tours" });
    const { data: tg } = await supabaseAdmin.from("telegram_accounts").select("telegram_chat_id").eq("user_id", g.user_id).maybeSingle();
    if (tg?.telegram_chat_id) {
      const html = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      await sendTelegramMessage(tg.telegram_chat_id, `<b>${title}</b>\n${html(body)}\nhttps://hamrohim.com/guide?view=tours`);
    }
  } catch (e) {
    console.error("tour notice failed", e);
  }
}

/** The auth API returns users page by page. */
async function allUsers() {
  const perPage = 1000;
  const users = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(error.message);
    users.push(...data.users);
    if (data.users.length < perPage) break;
  }
  return users;
}

// Admin invites a guide to the guide portal: creates auth user if needed,
// links guides.user_id, and sends a magic-link email.
export const inviteGuideToPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      guide_id: z.string().uuid(),
      email: z.string().email(),
    }).parse(input),
  )
  .handler(async ({ context, data }) => {
    const { userId } = context;

    // Admin check
    const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    // 1. Find or create auth user
    let userIdForGuide: string | null = null;
    const users = await allUsers();
    const existing = users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());

    if (existing) {
      userIdForGuide = existing.id;
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(
        data.email,
      );
      if (createErr) throw new Error(createErr.message);
      userIdForGuide = created.user?.id ?? null;
    }

    if (!userIdForGuide) throw new Error("Could not resolve invited user.");

    // 2. Link to guide record
    const { error: updErr } = await supabaseAdmin
      .from("guides")
      .update({ user_id: userIdForGuide })
      .eq("id", data.guide_id);
    if (updErr) throw new Error(updErr.message);

    // 3. If user already existed, also send a magic link
    if (existing) {
      await supabaseAdmin.auth.admin.generateLink({
        type: "magiclink",
        email: data.email,
      });
    }

    return { ok: true, existed: !!existing };
  });

async function assertAdmin(userId: string) {
  const { data: isAdmin } = await supabaseAdmin.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });
  if (!isAdmin) throw new Error("Forbidden");
}

// ---------- Tour moderation ----------

export const listPendingTours = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("tours")
      .select("id, slug, title, title_ru, title_uz, title_en, short_description, short_description_ru, short_description_uz, short_description_en, description_md, description_md_ru, description_md_uz, description_md_en, highlights, highlights_ru, highlights_uz, highlights_en, included, included_ru, included_uz, included_en, not_included, not_included_ru, not_included_uz, not_included_en, languages, max_guests, duration_hours, meeting_point, meeting_lat, meeting_lng, cover_url, price_from, submitted_at, moderation_status, rejection_reason, guides(name, slug), cities(name, slug)")
      .in("moderation_status", ["pending_review", "rejected"])
      .order("submitted_at", { ascending: false, nullsFirst: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const approveTour = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { data: tour, error: tourErr } = await supabaseAdmin.from("tours").select("meeting_point, cover_url").eq("id", data.id).maybeSingle();
    if (tourErr) throw new Error(tourErr.message);
    if (!tour) throw new Error("NOT_FOUND");
    if (!tour.meeting_point?.trim()) throw new Error("NO_MEETING_POINT");
    const { error } = await (supabaseAdmin as any)
      .from("tours")
      .update({
        moderation_status: "approved",
        rejection_reason: null,
        moderated_at: new Date().toISOString(),
        moderated_by: context.userId,
        published: true,
        cover_url: await ownPhotoName(tour.cover_url),
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    await tellGuideAboutTour(data.id, "live");
    return { ok: true };
  });

export const rejectTour = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    id: z.string().uuid(),
    reason: z.string().trim().min(3).max(1000),
  }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { error } = await (supabaseAdmin as any)
      .from("tours")
      .update({
        moderation_status: "rejected",
        rejection_reason: data.reason,
        moderated_at: new Date().toISOString(),
        moderated_by: context.userId,
        published: false,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    await tellGuideAboutTour(data.id, "fix", data.reason);
    return { ok: true };
  });

// ---------- Edits of approved tours: the live version stays until the team approves ----------

export const listTourRevisions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    return revisionsToCheck();
  });

export const approveTourRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ tour_id: z.string().uuid(), version: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    await approveRevision(data.tour_id, data.version, context.userId);
    await tellGuideAboutTour(data.tour_id, "live");
    return { ok: true };
  });

export const rejectTourRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ tour_id: z.string().uuid(), version: z.string().uuid(), reason: z.string().trim().min(3).max(1000) }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    await rejectRevision(data.tour_id, data.version, context.userId, data.reason);
    await tellGuideAboutTour(data.tour_id, "fix", data.reason);
    return { ok: true };
  });

