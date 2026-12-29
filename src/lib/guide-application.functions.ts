import { createServerFn } from "@tanstack/react-start";
import { BioInput } from "@/lib/guide-about";
import { spendAi } from "@/lib/ai-limit.server";
import { writeAbout } from "@/lib/guide-about.server";

export const generateGuideBio = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => BioInput.parse(input))
  .handler(async ({ data }) => {
    await spendAi();
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("AI is not configured");

    return { bio: await writeAbout(key, data) };
  });
