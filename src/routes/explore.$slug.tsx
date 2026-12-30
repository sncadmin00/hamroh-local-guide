import { absoluteUrl } from "@/lib/og";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { PaperLost } from "@/components/hm/Paper";
import { supabase } from "@/integrations/supabase/client";
import { useWords } from "@/components/hm/base";
import { bookWord } from "@/components/hm/book-words";
import { Stage } from "@/components/hm/Stage";

export const Route = createFileRoute("/explore/$slug")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("articles")
      .select("title, excerpt, cover_url, published_at")
      .eq("slug", params.slug)
      .eq("published", true)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw notFound();
    return { meta: data as { title: string; excerpt: string; cover_url: string | null; published_at: string | null } | null };
  },
  head: ({ params, loaderData }) => {
    const m = loaderData?.meta;
    const title = m ? `${m.title} — Hamroh` : "Article — Hamroh";
    const description = m?.excerpt?.slice(0, 160) || "Read a travel story from Hamroh.";
    const url = `https://hamrohim.com/explore/${params.slug}`;
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { property: "og:url", content: url },
    ];
    if (m?.cover_url) {
      meta.push({ property: "og:image", content: absoluteUrl(m.cover_url) });
      meta.push({ name: "twitter:card", content: "summary_large_image" });
      meta.push({ name: "twitter:image", content: absoluteUrl(m.cover_url) });
    }
    const scripts: Array<{ type: string; children: string }> = [];
    if (m) {
      scripts.push({
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: m.title,
          description,
          image: m.cover_url ? absoluteUrl(m.cover_url) : undefined,
          datePublished: m.published_at || undefined,
          url,
          publisher: {
            "@type": "Organization",
            name: "Hamroh",
            url: "https://hamrohim.com",
          },
          mainEntityOfPage: url,
        }).replace(/</g, "\\u003c"),
      });
    }
    return {
      meta,
      links: [{ rel: "canonical", href: url }],
      scripts,
    };
  },
  component: function Page() { return <Stage cab={{ page: "book", b: `art.${Route.useParams().slug}` }} />; },
  notFoundComponent: () => <Lost />,
  errorComponent: () => <Lost error />,
});

function Lost({ error }: { error?: boolean }) {
  const { lang, w } = useWords();
  return <PaperLost text={error ? w("loadError") : bookWord(lang, "lost")} back={{ to: "/explore", text: bookWord(lang, "title") }} />;
}
