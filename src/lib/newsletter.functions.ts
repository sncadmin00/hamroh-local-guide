import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createNotifications } from "@/lib/notifications.server";
import { getOptionalUserId } from "@/lib/optional-auth.server";


/**
 * Notifies all admins that a new guide application was submitted.
 * Called from the public become-a-guide form right after the insert.
 * Public on purpose (form is anon-accessible); validated by application_id.
 */
export const notifyAdminsOfGuideApplication = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ application_id: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const { data: app, error } = await supabaseAdmin
      .from("guide_applications")
      .select("id, full_name, email, phone, telegram, city, languages, specialization, experience_years, about, created_at")
      .eq("id", data.application_id)
      .maybeSingle();
    if (error || !app) return { ok: false };

    // Find admin emails
    const { data: roleRows } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");

    const adminUserIds = (roleRows ?? []).map((r) => r.user_id as string);
    if (adminUserIds.length === 0) return { ok: true };

    // In-app fan-out for all admins (independent of email deliverability)
    await createNotifications(supabaseAdmin, adminUserIds, {
      type: "guide_application_admin",
      entityId: app.id,
      entityType: "guide_application",
      title: "New guide application",
      body: `${app.full_name}${app.city ? ` — ${app.city}` : ""}`,
      icon: "📝",
      link: "/admin",
    });
    // The letter to the team goes out with the minute job, the same way for the site and the app.
    return { ok: true };
  });

const subscribeSchema = z.object({
  email: z.string().email().max(255),
  locale: z.enum(["ru", "uz", "en"]).optional(),
  source: z.string().max(64).optional(),
});

/** Add an email to newsletter list (idempotent — re-opts in if previously unsubscribed). */
export const subscribeToNewsletter = createServerFn({ method: "POST" })
  .inputValidator((input) => subscribeSchema.parse(input))
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    const userId = await getOptionalUserId();
    const { error } = await supabaseAdmin
      .from("newsletter_subscribers")
      .upsert(
        {
          email,
          locale: data.locale ?? "ru",
          source: data.source ?? "signup",
          user_id: userId,
          unsubscribed_at: null,
          confirmed_at: new Date().toISOString(),
        },
        { onConflict: "email" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
