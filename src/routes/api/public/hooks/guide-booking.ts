/**
 * POST /api/public/hooks/guide-booking
 * Auth: Bearer <supabase user JWT> of the guide of this booking.
 * Body: { booking_id, action: "accept" | "decline" | "cancel" | "propose", reason?, date?, time? }; date and time are for "propose".
 *
 * The mobile app's way to answer a booking (same code as the site, the traveller is told).
 * Response: { ok: true } | { error, message }: 404 NotFound, 409 NotChanged | TimeTaken | PastTime.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getOptionalUserId } from "@/lib/optional-auth.server";
import {
  proposeBookingTime,
  updateBookingStatus,
} from "@/lib/guide-portal.functions";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: cors });
const schema = z.discriminatedUnion("action", [
  z.object({
    booking_id: z.string().uuid(),
    action: z.enum(["accept", "decline", "cancel"]),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    booking_id: z.string().uuid(),
    action: z.literal("propose"),
    date: z.string().date(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:\d{2})?$/),
    reason: z.string().trim().max(500).optional(),
  }),
]);
const STATUS = {
  accept: "confirmed",
  decline: "declined",
  cancel: "cancelled",
} as const;
const ERRORS: Record<string, [string, number, string]> = {
  "Booking not found": ["NotFound", 404, "Booking not found."],
  "Cannot propose new time for this booking": [
    "NotChanged",
    409,
    "This booking is already closed.",
  ],
  NOT_CHANGED: ["NotChanged", 409, "This booking is already closed."],
  TIME_CONFLICT: ["TimeTaken", 409, "This time is already taken."],
  PAST_TIME: ["PastTime", 409, "This time has passed."],
};

export const Route = createFileRoute("/api/public/hooks/guide-booking")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        if (!(await getOptionalUserId()))
          return reply(
            { error: "Unauthorized", message: "Please sign in." },
            401,
          );
        const input = schema.safeParse(await request.json().catch(() => null));
        if (!input.success)
          return reply(
            {
              error: "ValidationError",
              message: input.error.issues[0]?.message ?? "Invalid input",
            },
            400,
          );
        const b = input.data;
        try {
          if (b.action === "propose")
            await proposeBookingTime({
              data: {
                id: b.booking_id,
                date: b.date,
                time: b.time,
                note: b.reason,
              },
            });
          else
            await updateBookingStatus({
              data: {
                id: b.booking_id,
                status: STATUS[b.action],
                reason: b.reason,
              },
            });
          return reply({ ok: true });
        } catch (e) {
          const known = ERRORS[(e as Error).message];
          if (known)
            return reply({ error: known[0], message: known[2] }, known[1]);
          console.error("[guide-booking]", e);
          return reply(
            { error: "ServerError", message: "Could not save the answer." },
            500,
          );
        }
      },
    },
  },
});
