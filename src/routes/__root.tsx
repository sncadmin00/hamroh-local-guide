import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { hlOf } from "@/lib/head";
import { OG_IMAGE } from "@/lib/og";
import { loadAgain } from "@/lib/fresh-page";
import { NotFound } from "@/components/NotFound";
import { I18nProvider } from "@/lib/i18n";
import { useTrackSource } from "@/hooks/useTrackSource";
import { useCaptureReferral } from "@/hooks/useCaptureReferral";
import { Toaster } from "@/components/ui/sonner";

function ErrorComponent({ error }: { error: unknown }) {
  console.error(error);
  return <NotFound failed />;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#ffffff" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Hamroh" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "google-site-verification", content: "SGfarfVZaA-dwBPMwRnOquK8BriqN96NlCoVkn2kvt8" },
      { title: "Hamroh — Explore places with locals" },
      { name: "description", content: "Book tours with verified local guides in Uzbekistan." },
      { property: "og:site_name", content: "Hamroh" },
      { property: "og:title", content: "Hamroh — Explore places with locals" },
      { property: "og:description", content: "Book tours with verified local guides in Uzbekistan." },
      { property: "og:type", content: "website" },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "twitter:title", content: "Hamroh — Explore places with locals" },
      { name: "twitter:description", content: "Book tours with verified local guides in Uzbekistan." },
    ],
    links: [
      { rel: "icon", href: "/favicon.ico?v=2", sizes: "48x48" },
      { rel: "icon", type: "image/png", sizes: "96x96", href: "/favicon-h.png" },
      { rel: "apple-touch-icon", href: "/icon-192.png?v=2" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Forum&family=Onest:wght@400;500;600;700&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  const lang = useRouterState({ select: (s) => hlOf(s.location.search) });
  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useTrackSource();
  useCaptureReferral();
  useEffect(() => {
    const stale = () => void loadAgain();
    window.addEventListener("vite:preloadError", stale);
    return () => window.removeEventListener("vite:preloadError", stale);
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <Outlet />
        <Toaster />
      </I18nProvider>
    </QueryClientProvider>
  );
}
