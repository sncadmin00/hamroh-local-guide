/**
 * POST /api/public/hooks/guide-trip-photo
 * Auth: Bearer <supabase user JWT> of the guide of this booking. Body: { booking_id, jpeg } (base64, no data: prefix).
 *
 * The group photo on the private page of a tour. A new photo replaces the old one.
 * Response: { photo } | { error, message }: 400 ValidationError, 404 NotFound, 409 NotStarted.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getOptionalUserId } from "@/lib/optional-auth.server";
import { uploadTripPhoto } from "@/lib/guide-trip.functions";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: cors });
const schema = z.object({
  booking_id: z.string().uuid(),
  jpeg: z
    .string()
    .min(100)
    .max(6_000_000)
    .regex(/^[A-Za-z0-9+/]+=*$/),
});

export const Route = createFileRoute("/api/public/hooks/guide-trip-photo")({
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
        try {
          const { photo } = await uploadTripPhoto({ data: input.data });
          return reply({ photo });
        } catch (e) {
          const message = (e as Error).message;
          if (message === "The tour has not started yet")
            return reply({ error: "NotStarted", message }, 409);
          if (message === "Not a JPEG image")
            return reply({ error: "ValidationError", message }, 400);
          if (message === "Not a guide" || message === "Booking not found")
            return reply(
              { error: "NotFound", message: "Booking not found." },
              404,
            );
          console.error("[guide-trip-photo]", e);
          return reply(
            { error: "ServerError", message: "Could not save the photo." },
            500,
          );
        }
      },
    },
  },
});
