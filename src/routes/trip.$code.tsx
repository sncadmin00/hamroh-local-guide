import { absoluteUrl } from "@/lib/og";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { NotFound } from "@/components/NotFound";
import { TripPage } from "@/components/home/TripPage";
import { dayName } from "@/components/home/cabinet-parts";
import { langOf, titleOf } from "@/components/home/share";
import { getTrip } from "@/lib/guide-trip.functions";

/** Private link from the guide: invitation before the tour, a page to remember it afterwards. */
export const Route = createFileRoute("/trip/$code")({
  loader: async ({ params }) => {
    // A code of another length is never a trip.
    const trip = params.code.length < 10 || params.code.length > 80 ? null : await getTrip({ data: { code: params.code } });
    if (!trip) throw notFound();
    return { trip };
  },
  staleTime: 0,
  head: ({ loaderData }) => {
    const t = loaderData?.trip, lang = langOf(t?.language);
    const title = t && (t.state === "before" || t.state === "after") ? `${titleOf(t.tour, lang, t.experience)}, ${dayName(t.date, lang)}` : "Hamroh";
    // The group photo never goes into link previews: messengers would keep a copy after it is removed.
    const image = t?.tour?.cover_url;
    return {
      meta: [
        { title }, { name: "robots", content: "noindex, nofollow" }, { name: "referrer", content: "strict-origin" }, { property: "og:title", content: title }, { property: "og:site_name", content: "Hamroh" },
        ...(image ? [{ property: "og:image", content: absoluteUrl(image) }, { name: "twitter:card", content: "summary_large_image" }] : []),
      ],
      links: [{ rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Forum&display=swap" }],
    };
  },
  component: TripRoute,
  errorComponent: () => <NotFound failed />,
  // Answered with 404.
  notFoundComponent: () => <TripPage trip={null} code="" />,
});

function TripRoute() {
  const { code } = Route.useParams();
  return <TripPage key={code} trip={Route.useLoaderData().trip} code={code} />;
}
