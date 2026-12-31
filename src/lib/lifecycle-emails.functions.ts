import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";
import { tellApplicant } from "@/lib/guide-decisions.server";

const APP_BASE_URL = "https://hamrohim.com";

const welcomeSchema = z.object({
  user_id: z.string().uuid(),
  locale: z.enum(["ru", "uz", "en"]).optional(),
});

/** Welcome email after signup. There may be no session yet, so it only goes to an account created minutes ago, once. */
export const sendWelcomeEmail = createServerFn({ method: "POST" })
  .inputValidator((input) => welcomeSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: found } = await supabaseAdmin.auth.admin.getUserById(data.user_id);
      const email = found?.user?.email?.toLowerCase();
      if (!email || Date.now() - Date.parse(found.user!.created_at) > 10 * 60000) return { ok: true };
      await enqueueTransactionalEmail({
        supabase: supabaseAdmin,
        templateName: "welcome",
        recipientEmail: email,
        templateData: {
          exploreUrl: `${APP_BASE_URL}/`,
          locale: data.locale ?? "ru",
        },
        idempotencyKey: `welcome-${email}`,
      });
    } catch (e) {
      console.error("welcome email failed", e);
    }
    return { ok: true };
  });

const statusSchema = z.object({
  application_id: z.string().uuid(),
  status: z.enum(["approved", "rejected"]),
});

/**
 * Notifies a guide applicant about their application status change.
 * Admin-only — verifies caller has admin role.
 */
export const notifyGuideApplicationStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => statusSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: roles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const isAdmin = (roles ?? []).some((r) => r.role === "admin");
    if (!isAdmin) throw new Error("Forbidden");

    return tellApplicant(data.application_id, data.status);
  });
