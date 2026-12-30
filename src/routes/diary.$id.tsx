import { absoluteUrl } from "@/lib/og";
import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { DiaryClosed, DiaryPage } from "@/components/home/DiaryPage";
import { getPublicDiary } from "@/lib/public-diary.functions";

/** Diary from the app, opened by friends through a link while the owner keeps it public. */
export const Route = createFileRoute("/diary/$id")({
  loader: async ({ params }) => {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.id)) throw notFound();
    const diary = await getPublicDiary({ data: { id: params.id } });
    if (!diary) throw notFound();
    return { diary };
  },
  staleTime: 60_000,
  head: ({ loaderData }) => {
    const d = loaderData?.diary, title = d?.title || "Hamroh";
    return {
      meta: [
        { title }, { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "strict-origin" }, { property: "og:title", content: title }, { property: "og:site_name", content: "Hamroh" },
        ...(d?.cover_url ? [{ property: "og:image", content: absoluteUrl(d.cover_url) }, { name: "twitter:card", content: "summary_large_image" }] : []),
      ],
      links: [{ rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Forum&display=swap" }],
    };
  },
  component: DiaryRoute,
  errorComponent: DiaryError,
  notFoundComponent: () => <DiaryClosed />,
});

function DiaryRoute() {
  const { diary } = Route.useLoaderData();
  return <DiaryPage key={diary.id} diary={diary} />;
}

function DiaryError({ reset }: { error: unknown; reset: () => void }) {
  const router = useRouter();
  return <DiaryClosed retry={() => { void router.invalidate(); reset(); }} />;
}
