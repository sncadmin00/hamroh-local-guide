import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { tellTeam } from "@/lib/email/team.server";
import { getOptionalUserId } from "@/lib/optional-auth.server";

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(255),
  message: z.string().trim().min(5).max(2000),
  page: z.string().max(500).optional(),
});

export const submitFeedback = createServerFn({ method: "POST" })
  .inputValidator((input) => schema.parse(input))
  .handler(async ({ data }) => {
    const userId = await getOptionalUserId();
    const { data: row, error } = await supabaseAdmin.from("feedback").insert({
      name: data.name,
      email: data.email.toLowerCase(),
      message: data.message,
      page: data.page ?? "",
      user_id: userId,
    }).select("id").single();
    if (error) throw new Error(error.message);
    await tellTeam({ key: `team-feedback-${row.id}`, title: "Письмо с сайта", lines: [`${data.name}, ${data.email}`, data.message], tab: "letters", replyTo: data.email });
    return { ok: true };
  });
