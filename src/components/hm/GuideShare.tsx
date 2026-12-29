import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { saveGuideText } from "@/lib/guide-trip.functions";
import { sendMessage } from "@/lib/messages.functions";
import { maskContacts } from "@/lib/mask-contacts";
import { MeetMap } from "@/components/home/MeetMap";
import { qrSvg } from "@/components/home/cards";
import { send as share, site } from "@/components/home/share";
import { cap, CITY_PHOTO, first, Icon, Pic, shortMonth, Verified, weekday } from "./base";
import { freeDays, guestName, hook, isOver, stateOf } from "./guide-data";
import { base64 } from "./guide-files";
import { PhotoButton } from "./GuideForm";
import { languages } from "./GuideMe";
import { cityOf, coverOf, nameOf, tourName, useBusy, useDesk, whenOf, type Any } from "./GuideParts";

function Code({ url }: { url: string }) {
  const q = useMemo(() => qrSvg(url), [url]);
  return <svg className="qr_" viewBox={`0 0 ${q.size} ${q.size}`} aria-hidden="true"><path d={q.d} fill="#101f3a" /></svg>;
}
const Days = ({ list }: { list: string[] }) => { const { lang } = useDesk(); return <div className="pv_d">{list.map((d) => <span key={d}><small>{cap(weekday(d, lang))}</small><b>{Number(d.slice(8))}</b><small>{shortMonth(d, lang)}</small></span>)}</div>; };

/** A link the guide sends, and the page the other person will see. Never a price here. */
export function SharePage({ kind: asked, id }: { kind: "card" | "free" | "share"; id?: string }) {
  const { g, lang, say, cities } = useDesk();
  const { busy, run } = useBusy();
  const x = g.guide!, b = asked === "share" ? g.bookings.find((q) => q.id === id) : undefined;
  const kind = asked !== "share" ? asked : b && isOver(b) ? "memory" : "trip", isTrip = asked === "share";
  const chat = useServerFn(sendMessage), saveText = useServerFn(saveGuideText);
  const [words, setWords] = useState("");
  const trip = useQuery({ queryKey: ["guide-trip-link", id], enabled: isTrip && !!b, queryFn: async () => { const r = await hook("guide-trip-link", { booking_id: id }); if (!r.json?.url) throw new Error(String(r.status)); return r.json as { url: string; photo?: string | null; can_photo?: boolean }; } });
  const texts = useQuery({ queryKey: ["guide-trip-texts", id], enabled: isTrip && !!b, queryFn: async () => {
    const { data, error } = await supabase.from("calendar_events").select("color,notes").eq("guide_id", x.id).in("color", [`words:${id}`, `bring:${id}`]);
    if (error) throw error;
    const of = (k: string) => data.find((q) => q.color === `${k}:${id}`)?.notes || "";
    return { words: of("words"), bring: of("bring") };
  } });
  useEffect(() => { if (texts.data) setWords(texts.data.words); }, [texts.data]);
  if (isTrip && !b) return <div className="scr"><div className="in c1"><h2>{say("noFind")}</h2></div></div>;

  const url = isTrip ? trip.data?.url : `${site()}/card/${x.slug}`, name = first(x.name || ""), city = cityOf(cities, x.city_id, lang), langs = languages(x.languages, lang);
  const live = g.tours.filter((q) => stateOf(q) === "live").slice(0, 2), days = freeDays(g).slice(0, kind === "card" ? 5 : 10);
  const title = kind === "free" ? say("daysOf", { n: name }) : isTrip ? nameOf(b, lang) : x.name;
  const small = kind === "free" ? say("guideIn", { c: city }) : kind === "trip" ? say("invites", { a: guestName(b), b: name }) : isTrip ? [cityOf(cities, b!.tours?.city_id, lang), whenOf({ date: b!.date }, lang)].filter(Boolean).join(", ") : "";
  const under = kind === "free" ? langs : kind === "trip" ? whenOf(b, lang) : isTrip ? say("both", { a: guestName(b), b: name }) : "";
  const cover = isTrip ? (kind === "memory" && trip.data?.photo) || coverOf(b!.tours, cities) : CITY_PHOTO[cities.find((c) => c.id === x.city_id)?.slug ?? ""] ?? null;
  const group = (blob: Blob) => run("group", async () => { const r = await hook("guide-trip-photo", { booking_id: id, jpeg: await base64(blob) }); if (r.status >= 400 || !r.json?.photo) return false; await trip.refetch(); return; });
  const t: Any = b?.tours;
  const tours = live.length ? <><h4>{say("tours")}</h4><div className="pv_t">{live.map((q) => <span key={q.id}><Pic src={coverOf(q, cities)} name={tourName(q, lang, say)} /><b>{tourName(q, lang, say)}</b></span>)}</div></> : null;
  return (
    <div className="scr"><div className="in c3">
      <h2>{say(kind === "free" ? "myFree" : kind === "card" ? "card" : kind === "trip" ? "invTitle" : "memory")}</h2>
      <div className="cL">
        <p className="nt">{say(kind === "free" ? "shareDays" : kind === "card" ? "shareCard" : kind === "trip" ? "shareTrip" : "shareMem")}</p>
        <button type="button" className="bt" disabled={!url || (!isTrip && !x.slug)} onClick={() => void share(lang, { text: title, url: url! })}><Icon n="shr" />{say("sendLink")}</button>
        {kind === "trip" && b!.user_id ? <button type="button" className="bt s" disabled={!url || !!busy} onClick={() => void run("chat", async () => { await chat({ data: { booking_id: id!, body: url! } }); toast.success(say("sent")); })}><Icon n="chat" />{say("toChat")}</button> : null}
        {kind === "card" && url && x.slug ? <div className="pv_q"><Code url={url} /><span><b>{say("showQr")}</b><small>{say("qrHow")}</small></span></div> : null}
        {kind === "memory" && texts.data ? <div className="fm">
          <label>{say("words")}<textarea rows={3} maxLength={1000} value={words} onChange={(e) => setWords(e.target.value)} /></label>
          <div className="two">{trip.data?.can_photo ? <PhotoButton title={say("groupPhoto")} disabled={!!busy} onPick={(p) => void group(p)} /> : null}<button type="button" className="bt s" disabled={words.trim() === texts.data.words || !!busy} onClick={() => void run("words", async () => { await saveText({ data: { kind: "words", key: id!, text: words.trim() } }); await texts.refetch(); toast.success(say("saved")); })}>{say("save")}</button></div>
        </div> : null}
      </div>
      <div className="cR">
        <small className="pv_n">{say("asGet")}</small>
        <div className="pv_">
          {kind === "card" ? <>
            <div className="pv_c"><img className="pv_l" src="/hm/logo-w.svg" alt="Hamroh" /><div><Pic src={x.photo_url} name={x.name || "•"} />{x.tagline ? <p>{maskContacts(x.tagline)}</p> : null}</div></div>
            <div className="pv_w"><h3>{x.name}{x.verified ? <Verified /> : null}</h3><p>{[city, langs].filter(Boolean).join(" · ")}</p></div>
          </> : <div className="pv_h"><Pic src={cover} name={title} /><img className="pv_l" src="/hm/logo-w.svg" alt="Hamroh" /><div><small>{small}</small><h3>{title}</h3>{under ? <p>{under}</p> : null}</div></div>}
          <div className="pv_b">
            {isTrip ? <div className="pv_g"><i><Pic src={x.photo_url} name={x.name || "•"} /></i><span><b>{x.name}</b><small>{kind === "trip" ? langs : say("tourGuide")}</small></span></div> : null}
            {kind === "memory" && words.trim() ? <p>{maskContacts(words)}</p> : null}
            {kind === "trip" && t?.meeting_lat != null && t.meeting_lng != null ? <div className="hm-map" inert><MeetMap lat={t.meeting_lat} lng={t.meeting_lng} lang={lang} /></div> : null}
            {kind === "trip" && t?.meeting_point ? <div><h4>{say("where")}</h4><p>{maskContacts(t.meeting_point)}</p></div> : null}
            {kind === "trip" && texts.data?.bring ? <div><h4>{say("bring")}</h4><p>{maskContacts(texts.data.bring)}</p></div> : null}
            {kind === "card" ? tours : null}
            {isTrip ? null : days.length ? <>{kind === "card" ? <h4>{say("freeDays")}</h4> : null}<Days list={days} /></> : kind === "free" ? <p>{say("offDay")}</p> : null}
            {kind === "free" ? tours : null}
          </div>
          <div className="pv_f"><img src="/hm/logo-t.svg" alt="Hamroh" /><span>{say("foot")}</span></div>
        </div>
      </div>
    </div></div>
  );
}
