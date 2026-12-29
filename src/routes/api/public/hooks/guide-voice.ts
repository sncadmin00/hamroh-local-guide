/**
 * A guide's own voice hello. Bearer JWT; only the guide behind the account is ever touched.
 *   GET     { url, pending, status, reason }
 *   POST    { audio: base64 m4a, up to 10 s } -> same, status "review"
 *   DELETE  removes both recordings
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { callerGuide, preflight, reply, type HookGuide } from "@/lib/hook-auth.server";
import { deleteVoice, myVoice, submitVoice, VoiceError } from "@/lib/guide-voice.server";

const Input = z.object({ audio: z.string().min(1000).max(550_000).regex(/^[A-Za-z0-9+/]+=*$/) });

async function run(request: Request, work: (g: HookGuide) => Promise<unknown>) {
  try {
    const g = await callerGuide(request);
    return g instanceof Response ? g : reply(await work(g));
  } catch (e) {
    if (e instanceof VoiceError) return reply({ error: "ValidationError", message: e.message }, 400);
    console.error("[guide-voice]", e instanceof Error ? e.message : e);
    return reply({ error: "ServerError" }, 500);
  }
}

export const Route = createFileRoute("/api/public/hooks/guide-voice")({
  server: {
    handlers: {
      OPTIONS: preflight,
      GET: ({ request }) => run(request, (g) => myVoice(g.id)),
      DELETE: ({ request }) => run(request, (g) => deleteVoice(g.id)),
      POST: ({ request }) => run(request, async (g) => {
        const parsed = Input.safeParse(await request.json().catch(() => null));
        if (!parsed.success) throw new VoiceError("Not an m4a recording");
        return submitVoice(g.id, parsed.data.audio);
      }),
    },
  },
});
