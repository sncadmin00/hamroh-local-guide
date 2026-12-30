import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { versions } from "@/lib/head";
import { isGuideIndexable } from "@/lib/guide-seo";

const BASE_URL = "https://hamrohim.com";

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const entries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/guides", changefreq: "daily", priority: "0.9" },
          { path: "/tours", changefreq: "daily", priority: "0.9" },
          { path: "/explore", changefreq: "weekly", priority: "0.8" },
          { path: "/places", changefreq: "weekly", priority: "0.8" },
          { path: "/tools", changefreq: "monthly", priority: "0.5" },
          { path: "/become-a-guide", changefreq: "monthly", priority: "0.7" },
          { path: "/faq", changefreq: "monthly", priority: "0.5" },
          { path: "/about", changefreq: "monthly", priority: "0.5" },
          { path: "/contact", changefreq: "monthly", priority: "0.5" },
          { path: "/terms", changefreq: "yearly", priority: "0.3" },
          { path: "/privacy", changefreq: "yearly", priority: "0.3" },
          { path: "/offer", changefreq: "yearly", priority: "0.3" },
          { path: "/support", changefreq: "yearly", priority: "0.3" },
          { path: "/refund-policy", changefreq: "yearly", priority: "0.3" },
          { path: "/delete-account", changefreq: "yearly", priority: "0.3" },
        ];

        try {
          const guides: { id: string; slug: string | null; updated_at: string | null }[] = [];
          for (let from = 0; ; from += 1000) {
            const { data, error } = await supabase
              .from("guides")
              .select("id, slug, updated_at")
              .eq("published", true)
              .eq("verified", true)
              .order("slug")
              .order("id")
              .range(from, from + 999);
            if (error) throw new Error(error.message);
            guides.push(...(data ?? []));
            if (!data || data.length < 1000) break;
          }
          for (const g of guides) {
            if (!isGuideIndexable(g.slug)) continue;
            entries.push({
              path: `/guides/${g.slug}`,
              lastmod: g.updated_at ? new Date(g.updated_at).toISOString() : undefined,
              changefreq: "weekly",
              priority: "0.7",
            });
          }
        } catch (e) {
          console.error("sitemap guides fetch", e);
          throw e;
        }

        try {
          for (let from = 0; ; from += 1000) {
            const { data, error } = await supabase
              .from("tours")
              .select("id, slug, updated_at, guides!inner(verified, published)")
              .eq("published", true)
              .eq("guides.verified", true)
              .eq("guides.published", true)
              .order("slug")
              .order("id")
              .range(from, from + 999);
            if (error) throw new Error(error.message);
            for (const t of data ?? []) {
              entries.push({
                path: `/tours/${t.slug}`,
                lastmod: t.updated_at ? new Date(t.updated_at).toISOString() : undefined,
                changefreq: "weekly",
                priority: "0.8",
              });
            }
            if (!data || data.length < 1000) break;
          }
        } catch (e) {
          console.error("sitemap tours fetch", e);
          throw e;
        }

        try {
          const articles: { id: string; slug: string; updated_at: string | null }[] = [];
          for (let from = 0; ; from += 1000) {
            const { data, error } = await supabase
              .from("articles")
              .select("id, slug, updated_at")
              .eq("published", true)
              .order("slug")
              .order("id")
              .range(from, from + 999);
            if (error) throw new Error(error.message);
            articles.push(...(data ?? []));
            if (!data || data.length < 1000) break;
          }
          for (const a of articles) {
            entries.push({
              path: `/explore/${a.slug}`,
              lastmod: a.updated_at ? new Date(a.updated_at).toISOString() : undefined,
              changefreq: "monthly",
              priority: "0.6",
            });
          }
        } catch (e) {
          console.error("sitemap articles fetch", e);
          throw e;
        }

        const urls = entries.map((e) =>
          [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            ...versions(e.path).map((v) => `    <xhtml:link rel="alternate" hreflang="${v.lang}" href="${v.href}"/>`),
            e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            `  </url>`,
          ].filter(Boolean).join("\n"),
        );

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">`,
          ...urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
