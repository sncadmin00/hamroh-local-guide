import { absoluteUrl } from "@/lib/og";
import { NotFound } from "@/components/NotFound";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";
import { getPublicServiceFeeRate } from "@/lib/earnings.functions";
import { cityName } from "@/components/hm/base";
import { pickTourShortDescription, pickTourTitle } from "@/lib/content-queries";
import { headLinks, hlOf, pageUrl, withCity } from "@/lib/head";
import { travellerPrice } from "@/lib/price";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/tours_/$slug")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("tours")
      .select("title, title_en, title_ru, title_uz, short_description, short_description_en, short_description_ru, short_description_uz, cover_url, price_from, duration_hours, rating, reviews_count, cities(name, slug)")
      .eq("slug", params.slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw notFound();
    const { rate } = await getPublicServiceFeeRate();
    return { price: Number(data.price_from) > 0 ? travellerPrice(Number(data.price_from), 0, rate).total : 0, meta: data as { title: string; title_en: string | null; title_ru: string | null; title_uz: string | null; short_description: string | null; short_description_en: string | null; short_description_ru: string | null; short_description_uz: string | null; cover_url: string | null; price_from: number | null; duration_hours: number | null; rating: number | null; reviews_count: number | null; cities: { name: string; slug: string } | null } | null };
  },
  head: ({ params, loaderData, match }) => {
    const m = loaderData?.meta, lang = hlOf(match.search);
    const name = m ? pickTourTitle(m as never, lang) : "";
    const title = m ? `${withCity(name, cityName(m.cities?.slug, m.cities?.name ?? "", lang), lang)} — Hamroh` : "Tour — Hamroh";
    const description = ((m && pickTourShortDescription(m as never, lang)) || `Book ${name || "this tour"} with a verified local guide on Hamroh.`).slice(0, 160);
    const path = `/tours/${params.slug}`, url = pageUrl(path, lang);
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "product" },
      { property: "og:url", content: url },
    ];
    if (m?.cover_url) {
      meta.push({ property: "og:image", content: absoluteUrl(m.cover_url) });
      meta.push({ name: "twitter:card", content: "summary_large_image" });
      meta.push({ name: "twitter:image", content: absoluteUrl(m.cover_url) });
    }
    const scripts: Array<{ type: string; children: string }> = [];
    if (m) {
      const ld: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "Product",
        name,
        description,
        url,
        image: m.cover_url ? absoluteUrl(m.cover_url) : undefined,
        brand: { "@type": "Brand", name: "Hamroh" },
      };
      if (loaderData?.price) {
        ld.offers = {
          "@type": "Offer",
          price: loaderData.price,
          priceCurrency: "UZS",
          availability: "https://schema.org/InStock",
          url,
        };
      }
      if (m.rating && (m.reviews_count ?? 0) >= 5) {
        ld.aggregateRating = {
          "@type": "AggregateRating",
          ratingValue: m.rating,
          reviewCount: m.reviews_count,
        };
      }
      scripts.push({ type: "application/ld+json", children: JSON.stringify(ld).replace(/</g, "\\u003c") });
    }
    return { meta, links: headLinks(path, lang), scripts };
  },
  component: TourDetailPage,
  errorComponent: () => <NotFound failed />,
  // Answered with 404. The page itself says it in the visitor's language and still opens for the signed-in owner.
  notFoundComponent: TourDetailPage,
});

function TourDetailPage() {
  const { slug } = Route.useParams();
  return <Stage view={{ kind: "tour", slug }} />;
}
