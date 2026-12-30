import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Paper, PaperLost } from "@/components/hm/Paper";
import { supabase } from "@/integrations/supabase/client";
import { longDate, useWords } from "@/components/hm/base";
import { bookWord } from "@/components/hm/book-words";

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
      meta.push({ property: "og:image", content: m.cover_url });
      meta.push({ name: "twitter:card", content: "summary_large_image" });
      meta.push({ name: "twitter:image", content: m.cover_url });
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
          image: m.cover_url || undefined,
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
  component: ArticlePage,
  notFoundComponent: () => <Lost />,
  errorComponent: () => <Lost error />,
});

function Lost({ error }: { error?: boolean }) {
  const { lang, w } = useWords();
  return <PaperLost text={error ? w("loadError") : bookWord(lang, "lost")} back={{ to: "/explore", text: bookWord(lang, "title") }} />;
}

type Article = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  cover_url: string | null;
  body_md: string;
  published_at: string | null;
};

function renderMarkdown(md: string): string {
  // Lightweight markdown: paragraphs + line breaks. Escapes HTML.
  const escaped = md.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
  return escaped
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

function ArticlePage() {
  const { slug } = Route.useParams();
  const { lang } = useWords();
  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("articles")
        .select("*")
        .eq("slug", slug)
        .eq("published", true)
        .maybeSingle();
      setArticle((data as Article) ?? null);
      setLoading(false);
    })();
  }, [slug]);

  const back = { to: "/explore", text: bookWord(lang, "title") } as const;
  if (loading) return <Paper back={back}><div className="hm-wait" aria-busy="true" /></Paper>;
  if (!article) throw notFound();
  return (
    <Paper back={back}>
      <h1>{article.title}</h1>
      {article.published_at ? <small>{longDate(article.published_at.slice(0, 10), lang)} {article.published_at.slice(0, 4)}</small> : null}
      {article.cover_url ? <img className="fAi" src={article.cover_url} alt="" /> : null}
      {article.excerpt ? <p className="ld">{article.excerpt}</p> : null}
      <div className="tx" dangerouslySetInnerHTML={{ __html: renderMarkdown(article.body_md) }} />
    </Paper>
  );
}
