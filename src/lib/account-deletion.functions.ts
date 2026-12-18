import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";

// Inbox that handles account deletion requests sent from the public page.
const DELETION_REQUEST_EMAIL = "admin@runonark.com";

const schema = z.object({
  email: z.string().trim().email().max(255),
  reason: z.string().trim().max(1000).optional(),
});

/**
 * Public form on /delete-account: stores the request and emails it to the
 * fixed company inbox. The recipient never comes from the browser.
 */
export const requestAccountDeletion = createServerFn({ method: "POST" })
  .inputValidator((input) => schema.parse(input))
  .handler(async ({ data }) => {
    const email = data.email.toLowerCase();
    const reason = data.reason ?? "";

    const { data: row, error } = await supabaseAdmin
      .from("feedback")
      .insert({
        name: "Account deletion request",
        email,
        message: `Account deletion request. Reason: ${reason || "not provided"}`,
        page: "/delete-account",
        user_id: null,
      })
      .select("id")
      .single();
    if (error || !row) {
      console.error("account deletion request insert failed", error?.message);
      throw new Error("Could not send the request. Please try again.");
    }

    const sent = await enqueueTransactionalEmail({
      supabase: supabaseAdmin,
      templateName: "account-deletion-request",
      recipientEmail: DELETION_REQUEST_EMAIL,
      templateData: {
        email,
        reason,
        requestedAt: `${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
      },
      idempotencyKey: `account-deletion-request-${row.id}`,
      replyTo: email,
    });
    return { ok: true, emailed: sent };
  });
