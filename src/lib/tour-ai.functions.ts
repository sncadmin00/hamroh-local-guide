import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { spendUserAi } from "@/lib/ai-limit.server";
import { askJson } from "@/lib/ai-json.server";
import { goodSentences, onlySaid, ownWords } from "@/lib/tour-facts";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";

const Input = z.object({
  seed: z.string().trim().min(1).max(1000),
  city: z.string().trim().max(120).optional().default(""),
  categories: z.array(z.string()).max(20).optional().default([]),
  duration_hours: z.number().min(0).max(48).optional().default(0),
  transport_included: z.boolean().optional().default(false),
  language_hint: z.enum(["ru", "uz", "en", "auto"]).optional().default("auto"),
});

export const generateTourDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Input.parse(input))
  .handler(async ({ data, context }) => {
    await spendUserAi(context.userId);
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("AI is not configured");

    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");

    const system = `You help local tour guides in Uzbekistan put their own idea into a listing: a short title, a 1–2 sentence description and up to 6 highlights. Use ONLY what the guide wrote, in the guide's own words. Never add a place, food, activity, history, number, comparison or praise that is not written there; with little to go on, write little. No emojis. No quotes. Write in the language of the guide's idea.`;

    const facts = [
      data.city && `City: ${data.city}`,
      data.categories.length && `Categories: ${data.categories.join(", ")}`,
      data.duration_hours > 0 && `Duration: ${data.duration_hours} hours`,
      data.transport_included && `Transport is included`,
      `Guide's idea: ${data.seed}`,
    ]
      .filter(Boolean)
      .join("\n");

    const output = await askJson({
      model,
      system,
      prompt: facts,
      schema: z.object({ title: z.string(), short_description: z.string(), highlights: z.array(z.string()) }),
    });
    const ok = (v: string) => onlySaid(facts, v);

    return {
      title: ok(output.title) ? output.title.trim() : data.seed.split("\n")[0]!.slice(0, 60),
      short_description: goodSentences(output.short_description.trim(), ok) || ownWords([data.seed]).slice(0, 500),
      highlights: output.highlights.map((h) => h.trim()).filter((h) => h && ok(h)).slice(0, 8),
    };
  });
