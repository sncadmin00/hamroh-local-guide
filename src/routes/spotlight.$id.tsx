import { absoluteUrl } from "@/lib/og";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import type { Lang } from "@/lib/i18n";
import { Icon, Pic, useWords } from "@/components/hm/base";
import { bookWord } from "@/components/hm/book-words";
import { Paper, PaperLost } from "@/components/hm/Paper";
import { getSpotlightById } from "@/lib/spotlights.functions";
import type {
  SpotlightRow,
  SpotlightGuideRef,
  SpotlightTourRef,
} from "@/lib/spotlights";

export const Route = createFileRoute("/spotlight/$id")({
  loader: async ({ params }) => {
    if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(params.id)) throw notFound();
    const res = (await getSpotlightById({ data: { id: params.id } })) as {
      spotlight: SpotlightRow | null;
      guide: SpotlightGuideRef | null;
      tour: SpotlightTourRef | null;
    };
    if (!res.spotlight) throw notFound();
    return { spotlight: res.spotlight, guide: res.guide, tour: res.tour };
  },
  head: ({ loaderData }) => {
    const s = loaderData?.spotlight;
    const title = s ? `${s.title_en} — Hamroh` : "Spotlight — Hamroh";
    const description = s?.description_en?.slice(0, 160) ?? "Hamroh spotlight";
    const meta: Array<Record<string, string>> = [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ];
    if (s?.image_url) meta.push({ property: "og:image", content: absoluteUrl(s.image_url) });
    return { meta };
  },
  component: SpotlightPage,
  notFoundComponent: SpotlightNotFound,
  errorComponent: SpotlightError,
});

const say = (lang: Lang, ru: string | null | undefined, uz: string | null | undefined, en: string | null | undefined) => ({ ru, uz, en })[lang] || ru || en || uz || "";

function SpotlightPage() {
  const { lang, w } = useWords();
  const { spotlight: s, guide, tour } = Route.useLoaderData();
  const text = say(lang, s.description_ru, s.description_uz, s.description_en);
  return (
    <Paper back={{ to: "/", text: w("homeTab") }}>
      <h1>{say(lang, s.title_ru, s.title_uz, s.title_en)}</h1>
      {s.image_url ? <img className="fAi" src={s.image_url} alt="" /> : null}
      {text ? <div className="tx">{text}</div> : null}
      {guide ? <Link className="trh" to="/guides/$guideId" params={{ guideId: guide.slug }}><Pic src={guide.photo_url} name={guide.name} /><span><b>{guide.name}</b>{guide.tagline ? <small>{guide.tagline}</small> : null}</span><Icon n="go" /></Link> : null}
      {tour ? <Link className="trh" to="/tours/$slug" params={{ slug: tour.slug }}><span><b>{say(lang, tour.title_ru, tour.title_uz, tour.title_en)}</b></span><Icon n="go" /></Link>
        : s.href ? <a className="bt" href={s.href} {...(s.href.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })}>{w("openIt")}</a> : null}
    </Paper>
  );
}

function SpotlightNotFound() {
  const { lang, w } = useWords();
  return <PaperLost text={bookWord(lang, "lost")} back={{ to: "/", text: w("homeTab") }} />;
}

function SpotlightError({ reset }: { reset: () => void }) {
  const router = useRouter();
  const { w } = useWords();
  return <PaperLost text={w("loadError")} back={{ to: "/", text: w("homeTab") }} retry={() => { reset(); void router.invalidate(); }} />;
}
