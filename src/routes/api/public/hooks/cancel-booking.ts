/**
 * POST /api/public/hooks/cancel-booking
 * Auth: Bearer <supabase user JWT>. Body: { booking_id, reason? }.
 *
 * The mobile app's way to cancel the traveller's own booking (same code as the site).
 * Response: { ok: true, free: boolean, already?: true } | { error, message }
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getOptionalUserId } from "@/lib/optional-auth.server";
import { cancelAsClient } from "@/lib/cancel-booking.server";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};
const schema = z.object({ booking_id: z.string().uuid(), reason: z.string().trim().max(500).nullish() });
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

export const Route = createFileRoute("/api/public/hooks/cancel-booking")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const userId = await getOptionalUserId();
        if (!userId) return reply({ error: "Unauthorized", message: "Please sign in." }, 401);
        const input = schema.safeParse(await request.json().catch(() => null));
        if (!input.success) return reply({ error: "ValidationError", message: input.error.issues[0]?.message ?? "Invalid input" }, 400);
        try {
          return reply(await cancelAsClient(input.data.booking_id, userId, input.data.reason || undefined));
        } catch (e) {
          const message = (e as Error).message;
          if (message === "Booking not found") return reply({ error: "NotFound", message }, 404);
          if (message === "NOT_CHANGED") return reply({ error: "NotChanged", message: "This booking can no longer be cancelled." }, 409);
          console.error("[cancel-booking]", e);
          return reply({ error: "ServerError", message: "Could not cancel the booking." }, 500);
        }
      },
    },
  },
});
