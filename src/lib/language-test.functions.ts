import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { spendAi } from "@/lib/ai-limit.server";

const Input = z.object({
  language: z.string().trim().min(1).max(64),
  audio_base64: z.string().min(100).max(15_000_000), // ~10 MB base64
  mime_type: z.string().trim().min(3).max(60),
  prompt_text: z.string().trim().max(500).optional().default(""),
});

export const assessLanguageTest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => Input.parse(input))
  .handler(async ({ data }) => {
    await spendAi();
    const { assessLanguage } = await import("./language-test.server");
    return assessLanguage(data);
  });
