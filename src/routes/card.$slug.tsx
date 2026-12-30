import { absoluteUrl } from "@/lib/og";
import { createFileRoute } from "@tanstack/react-router";
import { GuideCard } from "@/components/home/GuideCard";
import { supabase } from "@/integrations/supabase/client";

/** Guide's visiting card: tours and free days behind one link and QR code. */
export const Route = createFileRoute("/card/$slug")({
  loader: async ({ params }) => {
    const { data } = await supabase.from("guides").select("name, photo_url").eq("slug", params.slug).eq("published", true).maybeSingle();
    return { meta: data as { name: string; photo_url: string | null } | null };
  },
  head: ({ loaderData }) => {
    const m = loaderData?.meta, title = m ? `${m.name.trim().split(/\s+/)[0]}, Hamroh` : "Hamroh";
    return {
      meta: [
        { title }, { name: "robots", content: "noindex" }, { property: "og:title", content: title }, { property: "og:site_name", content: "Hamroh" },
        ...(m?.photo_url ? [{ property: "og:image", content: absoluteUrl(m.photo_url) }] : []),
      ],
      links: [{ rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Forum&display=swap" }],
    };
  },
  component: CardRoute,
});

function CardRoute() {
  const { slug } = Route.useParams();
  return <GuideCard slug={slug} />;
}
