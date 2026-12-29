import { createCsrfMiddleware, createStart, createMiddleware } from "@tanstack/react-start";

import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { renderErrorPage } from "./lib/error-page";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Another website must not run our server functions from a visitor's browser.
// Only server functions: the app, webhooks and cron use /api/* routes. Callers that are not browsers send none of these headers.
const sameHost = (from: string, own: string) => {
  try { return new URL(from).host === new URL(own).host; } catch { return false; }
};
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
  // For browsers without Sec-Fetch-Site. Hosts only: behind the proxy our own address can be http.
  origin: (origin, ctx) => sameHost(origin, ctx.request.url),
  allowRequestsWithoutOriginCheck: true,
});

export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, csrfMiddleware],
  functionMiddleware: [attachSupabaseAuth],
}));

