/** Signing in with Telegram is closed: accounts sign in with email. The old app still asks, so it gets a plain answer. */
import { createFileRoute } from "@tanstack/react-router";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};

export const Route = createFileRoute("/api/public/hooks/telegram-signin-start")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async () => Response.json({ error: "Telegram sign-in is closed. Please sign in with your email." }, { status: 410, headers: cors }),
    },
  },
});
