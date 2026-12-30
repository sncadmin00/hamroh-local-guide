import { absoluteUrl } from "@/lib/og";
import { NotFound } from "@/components/NotFound";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Stage } from "@/components/hm/Stage";
import { getPublicServiceFeeRate } from "@/lib/earnings.functions";
import { travellerPrice } from "@/lib/price";
import { supabase } from "@/integrations/supabase/client";

const SITE_URL = "https://hamrohim.com";

export const Route = createFileRoute("/tours_/$slug")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("tours")
      .select("title, title_en, short_description, short_description_en, cover_url, price_from, duration_hours, rating, reviews_count, cities(name)")
      .eq("slug", params.slug)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw notFound();
    const { rate } = await getPublicServiceFeeRate();
    return { price: Number(data.price_from) > 0 ? travellerPrice(Number(data.price_from), 0, rate).total : 0, meta: data as { title: string; title_en: string | null; short_description: string | null; short_description_en: string | null; cover_url: string | null; price_from: number | null; duration_hours: number | null; rating: number | null; reviews_count: number | null; cities: { name: string } | null } | null };
  },
  head: ({ params, loaderData }) => {
    const m = loaderData?.meta;
    const name = m?.title_en || m?.title || "";
    const city = m?.cities?.name;
    const title = m ? `${name}${city ? ` in ${city}` : ""} — Hamroh` : "Tour — Hamroh";
    const description = (m?.short_description_en || m?.short_description || `Book ${name || "this tour"} with a verified local guide on Hamroh.`).slice(0, 160);
    const url = `${SITE_URL}/tours/${params.slug}`;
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
      if (m.rating && m.reviews_count && m.reviews_count > 0) {
        ld.aggregateRating = {
          "@type": "AggregateRating",
          ratingValue: m.rating,
          reviewCount: m.reviews_count,
        };
      }
      scripts.push({ type: "application/ld+json", children: JSON.stringify(ld).replace(/</g, "\\u003c") });
    }
    return { meta, links: [{ rel: "canonical", href: url }], scripts };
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
