/**
 * POST /api/public/hooks/respond-proposal
 * Auth: Bearer <supabase user JWT>. Body: { booking_id, accept: boolean }.
 *
 * The mobile app's way to accept or refuse a new time from the guide (same code as the site).
 * 409 TimeTaken: the guide is busy within an hour of the new time. 409 NotChanged: there is no such offer any more.
 * Response: { ok: true, accepted: boolean } | { error, message }
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getOptionalUserId } from "@/lib/optional-auth.server";
import { answerProposal } from "@/lib/proposal.server";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};
const schema = z.object({ booking_id: z.string().uuid(), accept: z.boolean() });
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

export const Route = createFileRoute("/api/public/hooks/respond-proposal")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const userId = await getOptionalUserId();
        if (!userId) return reply({ error: "Unauthorized", message: "Please sign in." }, 401);
        const input = schema.safeParse(await request.json().catch(() => null));
        if (!input.success) return reply({ error: "ValidationError", message: input.error.issues[0]?.message ?? "Invalid input" }, 400);
        try {
          return reply(await answerProposal(input.data.booking_id, userId, input.data.accept));
        } catch (e) {
          const message = (e as Error).message;
          if (message === "Booking not found") return reply({ error: "NotFound", message }, 404);
          if (message === "NOT_CHANGED") return reply({ error: "NotChanged", message: "This offer is no longer open." }, 409);
          if (message === "TIME_CONFLICT") return reply({ error: "TimeTaken", message: "This time is already taken." }, 409);
          console.error("[respond-proposal]", e);
          return reply({ error: "ServerError", message: "Could not save the answer." }, 500);
        }
      },
    },
  },
});
