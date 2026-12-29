/**
 * POST /api/public/hooks/guide-trip-link
 * Auth: Bearer <supabase user JWT> of the guide of this booking. Body: { booking_id }.
 *
 * The private page of a tour: the invitation before it, the memory after it.
 * Response: { url, photo: string | null, can_photo: true } | { error, message }: 404 NotFound, 409 NotConfirmed.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { getOptionalUserId } from "@/lib/optional-auth.server";
import { getTripLink } from "@/lib/guide-trip.functions";

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: cors });
const schema = z.object({ booking_id: z.string().uuid() });

export const Route = createFileRoute("/api/public/hooks/guide-trip-link")({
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
          const { code, photo } = await getTripLink({ data: input.data });
          return reply({
            url: `${new URL(request.url).origin}/trip/${code}`,
            photo,
            can_photo: true,
          });
        } catch (e) {
          const message = (e as Error).message;
          if (message === "Only confirmed tours have a page")
            return reply({ error: "NotConfirmed", message }, 409);
          if (message === "Not a guide" || message === "Booking not found")
            return reply(
              { error: "NotFound", message: "Booking not found." },
              404,
            );
          console.error("[guide-trip-link]", e);
          return reply(
            { error: "ServerError", message: "Could not open the page." },
            500,
          );
        }
      },
    },
  },
});
