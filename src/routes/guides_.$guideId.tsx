import { OG_IMAGE, absoluteUrl } from "@/lib/og";
import { NotFound } from "@/components/NotFound";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";
import { supabase } from "@/integrations/supabase/client";
import { cityName } from "@/components/hm/base";
import { headLinks, hlOf, pageUrl } from "@/lib/head";
import { isGuideIndexable } from "@/lib/guide-seo";

export const Route = createFileRoute("/guides_/$guideId")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("guides")
      .select("name, tagline, bio, photo_url, languages, rating, reviews, cities(name, slug)")
      .eq("slug", params.guideId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw notFound();
    return { meta: data as { name: string; tagline: string; bio: string; photo_url: string | null; languages: string[] | null; rating: number | null; reviews: number | null; cities: { name: string; slug: string } | null } | null };
  },
  head: ({ params, loaderData, match }) => {
    const m = loaderData?.meta, lang = hlOf(match.search), city = cityName(m?.cities?.slug, m?.cities?.name ?? "", lang);
    const title = m ? `${m.name} — ${{ en: city ? `Local guide in ${city}` : "Local guide", ru: ["местный гид", city].filter(Boolean).join(", "), uz: ["mahalliy gid", city].filter(Boolean).join(", ") }[lang]} | Hamroh` : "Guide — Hamroh";
    const description = m ? (m.tagline || m.bio || `Book ${m.name}, a verified local guide.`).slice(0, 160) : "Book a verified local guide.";
    const image = m?.photo_url ? absoluteUrl(m.photo_url) : OG_IMAGE;
    const path = `/guides/${params.guideId}`, url = pageUrl(path, lang);
    const scripts: Array<{ type: string; children: string }> = [];
    if (m) {
      const ld: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "Person",
        name: m.name,
        description: m.tagline || m.bio || undefined,
        image: m.photo_url ? absoluteUrl(m.photo_url) : undefined,
        url,
        jobTitle: "Local guide",
        knowsLanguage: m.languages || undefined,
        address: m.cities?.name
          ? { "@type": "PostalAddress", addressLocality: m.cities.name, addressCountry: "UZ" }
          : undefined,
      };
      if (m.rating && (m.reviews ?? 0) >= 5) {
        ld.aggregateRating = {
          "@type": "AggregateRating",
          ratingValue: m.rating,
          reviewCount: m.reviews,
        };
      }
      scripts.push({ type: "application/ld+json", children: JSON.stringify(ld).replace(/</g, "\\u003c") });
    }
    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(!m || !isGuideIndexable(params.guideId) ? [{ name: "robots", content: "noindex" }] : []),
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "profile" },
        { property: "og:url", content: url },
        { property: "og:image", content: image },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: image },
      ],
      links: headLinks(path, lang),
      scripts,
    };
  },
  component: GuideRoute,
  errorComponent: () => <NotFound failed />,
  // Answered with 404; the window says it in the visitor's language.
  notFoundComponent: GuideRoute,
});

function GuideRoute() {
  const { guideId } = Route.useParams();
  return <Stage view={{ kind: "guide", slug: guideId }} />;
}
