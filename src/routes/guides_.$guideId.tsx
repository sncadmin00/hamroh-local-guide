import { createFileRoute, notFound } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";
import { supabase } from "@/integrations/supabase/client";
import { isGuideIndexable } from "@/lib/guide-seo";

const SITE_URL = "https://hamrohim.com";

export const Route = createFileRoute("/guides_/$guideId")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("guides")
      .select("name, tagline, bio, photo_url, languages, rating, reviews, cities(name)")
      .eq("slug", params.guideId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw notFound();
    return { meta: data as { name: string; tagline: string; bio: string; photo_url: string | null; languages: string[] | null; rating: number | null; reviews: number | null; cities: { name: string } | null } | null };
  },
  head: ({ params, loaderData }) => {
    const m = loaderData?.meta;
    const title = m ? `${m.name} — Local guide in ${m.cities?.name ?? ""} | Hamroh` : "Guide — Hamroh";
    const description = m ? (m.tagline || m.bio || `Book ${m.name}, a verified local guide.`).slice(0, 160) : "Book a verified local guide.";
    const image = m?.photo_url || `${SITE_URL}/hamroh-og.jpg`;
    const url = `${SITE_URL}/guides/${params.guideId}`;
    const scripts: Array<{ type: string; children: string }> = [];
    if (m) {
      const ld: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "Person",
        name: m.name,
        description: m.tagline || m.bio || undefined,
        image: m.photo_url || undefined,
        url,
        jobTitle: "Local guide",
        knowsLanguage: m.languages || undefined,
        address: m.cities?.name
          ? { "@type": "PostalAddress", addressLocality: m.cities.name, addressCountry: "UZ" }
          : undefined,
      };
      if (m.rating && m.reviews && m.reviews > 0) {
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
      links: [{ rel: "canonical", href: url }],
      scripts,
    };
  },
  component: GuideRoute,
  errorComponent: ({ error }) => (
    <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
      Couldn't load the guide: {error instanceof Error ? error.message : String(error)}
    </div>
  ),
  // Answered with 404; the window says it in the visitor's language.
  notFoundComponent: GuideRoute,
});

function GuideRoute() {
  const { guideId } = Route.useParams();
  return <Stage view={{ kind: "guide", slug: guideId }} />;
}
