import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { message } from "@/components/home/cabinet-parts";
import { download, send, site } from "@/components/home/share";
import { CITY, plain } from "@/components/home/shared";
import { T } from "@/components/home/TripPage";
import { getTrip, removeTripPhoto } from "@/lib/guide-trip.functions";
import type { MyTrip } from "@/lib/my-bookings.functions";
import { cityName, first, Icon, longDate, Pic, useWords } from "./base";
import { nameOf } from "./Bookings";

/** The memory of a tour inside the traveller's own booking. Friends open the same by a link, as a page of its own. */
export function MemoryPage({ b }: { b: MyTrip }) {
  const { lang, w } = useWords();
  const client = useQueryClient(), load = useServerFn(getTrip), remove = useServerFn(removeTripPhoto);
  const code = b.code!, key = ["memory", code];
  const q = useQuery({ queryKey: key, queryFn: () => load({ data: { code } }) });
  const [busy, setBusy] = useState(false), [broken, setBroken] = useState(false);
  const t = q.data;
  if (q.isPending) return <div className="scr" aria-busy="true" />;
  if (!t || t.state !== "after") return <div className="scr"><div className="tci"><h2>{w("memory")}</h2><p>{q.isError ? w("loadError") : T.none[lang]}</p>{q.isError ? <button type="button" className="nB" onClick={() => void q.refetch()}>{w("retry")}</button> : null}</div></div>;
  const title = nameOf(b, lang), guide = first(t.guide.name), own = !broken && t.photo;
  const photo = own || t.tour?.cover_url || CITY[t.city]?.img || CITY.tashkent!.img;
  const h = t.tour?.[`highlights_${lang}`], saw = (h?.length ? h : t.tour?.highlights ?? []).map((s) => plain(s).replace(/^[\s\-–•]+/, "")).filter(Boolean);
  const date = `${longDate(t.date, lang)} ${t.date.slice(0, 4)}`, where = [cityName(b.city, "", lang), date].filter(Boolean).join(", "), names = `${t.guest} ${T.and[lang]} ${guide}`;
  const story = async () => {
    setBusy(true);
    try { const { storyCard } = await import("@/components/home/cards"); download(await storyCard({ photo, title, date: where, names }), "hamroh.jpg"); }
    catch (e) { toast.error(message(e)); } finally { setBusy(false); }
  };
  const drop = async () => {
    if (!window.confirm(T.dropAsk[lang])) return;
    try { await remove({ data: { code } }); await client.invalidateQueries({ queryKey: key }); toast.success(T.dropped[lang]); } catch (e) { toast.error(message(e)); }
  };
  return (
    <div className="scr hm-mem">
      <div className="xpi"><img src={photo} alt="" onError={() => setBroken(true)} /></div>
      <div className="tci">
        <small className="nt">{where}</small>
        <h2>{title}</h2>
        <p className="mmn">{names}</p>
        {t.words ? <div className="mmw"><Pic src={t.guide.photo_url} name={t.guide.name} /><p>«{t.words}»</p></div> : null}
        {saw.length ? <><h3>{T.saw[lang]}</h3><ul>{saw.map((s) => <li key={s}><Icon n="ok" />{s}</li>)}</ul></> : null}
        {t.near.length ? <><h3>{T.near[lang]}</h3><div className="mmp">{t.near.map((p) => <figure key={p.photo}><img src={p.photo} alt="" loading="lazy" style={{ objectPosition: p.pos || undefined }} /><figcaption>{p.name[lang] || p.name.ru}</figcaption></figure>)}</div></> : null}
        <button type="button" className="bt" onClick={() => void send(lang, { text: title, url: `${site()}/trip/${code}` })}>{T.friends[lang]}</button>
        <button type="button" className="bt s" disabled={busy} onClick={() => void story()}>{T.story[lang]}</button>
        {own ? <button type="button" className="trl r" onClick={() => void drop()}>{T.drop[lang]}</button> : null}
      </div>
    </div>
  );
}
