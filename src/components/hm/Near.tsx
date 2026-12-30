import { useContext } from "react";
import { Icon, Pic, useWords } from "./base";
import { bookWord as t } from "./book-words";
import { kept } from "./GuideMap";
import { CabContext, CabLink } from "./cab";
import { nearTour, say, useVisits, type PlaceItem } from "./guidebook";

/** Places next to the meeting point that are open before or after the tour. The ones already visited are not suggested. */
export function NearTour({ places, ...tour }: { places: PlaceItem[]; at: { lat: number | null; lng: number | null }; day?: string | null; time?: string | null; minutes?: number | null }) {
  const { lang } = useWords();
  const { ready, visited } = useVisits(useContext(CabContext)?.user?.id);
  const list = ready ? nearTour(places.filter((p) => !visited(p.id)), tour.at, tour.day, tour.time, tour.minutes) : [];
  if (!list.length) return null;
  const far = (k: number) => (k < 0.95 ? t(lang, "m", Math.round(k * 10) * 100) : t(lang, "km", String(Math.round(k * 10) / 10).replace(".", lang === "en" ? "." : ",")));
  return (
    <section className="nN hm-near" aria-label={t(lang, "near")}>
      <h2>{t(lang, "near")}</h2>
      {list.map(({ place: p, km, after }) => (
        <details key={p.id}>
          <summary><Pic src={p.photo_url} name={p.label} /><span><b>{p.label}</b><small>{t(lang, after ? "after" : "before", far(km))}</small></span><Icon n="dn" /></summary>
          {say(p.text_i18n, lang) ? <p>{say(p.text_i18n, lang)}</p> : null}
          <CabLink className="nB" to={{ page: "book", b: `place.${p.slug}` }} onClick={() => { kept.run = []; }}>{t(lang, "more")}</CabLink>
        </details>
      ))}
    </section>
  );
}

export function PlaceRow({ place: p }: { place: PlaceItem }) {
  const { lang } = useWords();
  return <CabLink className="trh" to={{ page: "book", b: `place.${p.slug}` }}><Pic src={p.photo_url} name={p.label} lazy /><span><b>{p.label}</b><small>{[say(p.title_i18n, lang), p.city].filter(Boolean).join(", ")}</small></span><Icon n="go" /></CabLink>;
}
