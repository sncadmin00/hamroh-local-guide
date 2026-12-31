import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { MeetMap } from "@/components/home/MeetMap";
import { categoryName, count, digits, Icon, languageName, learn, money, Obj, Pic, WEEK, type IconName } from "./base";
import { hook, loadGuide, markOf, ownPrice, reasonOf, saveTimes, stateOf } from "./guide-data";
import { publicUrl, put } from "./guide-files";
import { PhotoButton, Steps, Tile } from "./GuideForm";
import type { GuideWord } from "./guide-words";
import { Mic } from "./dictate";
import { halfOf, pickMode, priceGap, toldPrice, tongueOf, translated } from "./tour-fill";
import { Chip, Chips, cityOf, coverOf, Fold, GoLink, tourName, useBusy, useDesk, type Any, type At } from "./GuideParts";

const TourMapPicker = lazy(() => import("@/components/TourMapPicker"));
export const HOURS = ["09:00", "11:00", "14:00", "16:00", "17:30"];
const MIN_PRICE = 10000;
export const short = (h: string) => h.replace(/^0/, "");

export function ToursPage() {
  const { g, lang, say, cities } = useDesk();
  const { busy, run } = useBusy();
  const ids = g.tours.map((x) => x.id).join();
  const topics = useQuery({ queryKey: ["guide-topics", ids], enabled: !!ids, queryFn: async () => ((await supabase.from("tour_categories").select("tour_id,categories(slug,name,name_i18n)").in("tour_id", ids.split(","))).data ?? []) as Any[] });
  return (
    <div className="scr"><div className="in">
      <small className="kk">{cityOf(cities, g.guide?.city_id, lang)}</small><h2>{say("myTours")}</h2>
      {g.tours.length ? null : <div className="tr0"><Obj n="verblyud" /><p>{say("addTour")}</p></div>}
      {g.tours.map((x) => {
        const s = stateOf(x), mark = markOf(x), why = reasonOf(x), draft = s === "draft" || s === "fix", price = ownPrice(x), hours = Number(x.duration_hours) || 0, mine = g.times[x.id] ?? [];
        const names = (topics.data ?? []).filter((q) => q.tour_id === x.id && q.categories).map((q) => (learn("category", [q.categories]), q)).map((q) => categoryName(q.categories.slug, q.categories.name, lang)).join(", ");
        return (
          <article className="g_o" key={x.id}>
            <Pic src={coverOf(x, cities)} name={tourName(x, lang, say)} />{mark === "live" ? null : <em className="nw_g wait">{say(mark)}</em>}
            <div>
              <h3>{tourName(x, lang, say)}</h3>
              <p className="fx">{price ? <b>{money(price, lang)}</b> : null}{hours ? <span>{count(hours, "hour", lang)}</span> : null}{names ? <span>{names}</span> : null}</p>
              {why ? <p className="g_w">{why}</p> : null}
              {draft ? null : (
                <>
                  <small>{say("startTime")}</small>
                  <Chips label={say("startTime")}>{[...new Set([...HOURS, ...mine])].sort().map((h) => <Chip key={h} on={mine.includes(h)} disabled={busy === x.id} onClick={() => void run(x.id, () => saveTimes(x.id, mine.includes(h) ? mine.filter((k) => k !== h) : [...mine, h]))}>{short(h)}</Chip>)}</Chips>
                  {!mine.length && s === "live" ? <small className="bwt">{say("noTime")}</small> : null}
                </>
              )}
              <GoLink className="bt s" to={{ view: "new", id: x.id }}>{say(draft ? "goOn" : "editTour")}</GoLink>
            </div>
          </article>
        );
      })}
      <GoLink className="bt" to={{ view: "new" }}>{say("newTour")}<Icon n="plus" /></GoLink>
    </div></div>
  );
}

/* ---------- one tour ---------- */
const BASE = { ru: "Russian", uz: "Uzbek", en: "English" } as const;
const CODE: Record<string, string> = { Russian: "ru", Uzbek: "uz", English: "en" };
const DAYS = [1, 2, 3, 4, 5, 6, 0];
const MODES = [["fixed", "perTour"], ["per_person", "perGuest"], ["by_group", "byGroup"]] as const;
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const num = (s: string) => Number(s.replace(/\D/g, "")) || 0;
const flip = <K,>(l: K[], v: K) => (l.includes(v) ? l.filter((q) => q !== v) : [...l, v]);
/** The server keeps days and times only as pairs and only a finished price; the rest waits in this browser with the draft. */
const HALF = "tour-when:";
const half = (id?: string): Any => { try { return (id && JSON.parse(localStorage.getItem(HALF + id) || "null")) || {}; } catch { return {}; } };
const keepHalf = (id: string, v: Any) => { try { if (v) localStorage.setItem(HALF + id, JSON.stringify(v)); else localStorage.removeItem(HALF + id); } catch { /* private mode */ } };

/** What the guide has already said, marked while the story is being told. */
const SAID: [GuideWord, RegExp][] = [
  ["h_place", /регистан|шахи|гур|сиаб|базар|мавзол|медресе|мастерск|город|гор[ыау]|керамик|плов|конигил|биби|арк|registon|registan|shohi|bozor|maqbara|madrasa|mausoleum|bazaar|market|workshop|şahar|shahar|city|toğ|tog|mountain|ustaxona/i],
  ["h_long", /(\d|полтора|один|два|три|четыре|пять|шесть|bir|ikki|uç|uch|tört|to.rt|beş|besh|olti|one|two|three|four|five|six)[\s-]*(час|soat|hour)/i],
  ["h_time", /\d{1,2}[:.]\d\d|\d{1,2} (утра|вечера|дня)|\d ?(am|pm)\b/i], ["h_meet", /встреч|uçraş|uchrash|meet/i], ["h_price", /сум|тысяч|тыс|söm|so.m|ming|uzs|thousand/i],
];
/** «Заполнить тур»: the guide tells, the helper fills what was said. The rest stays asked for; nothing is saved. */
function Tell({ busy, done, fill }: { busy: boolean; done: number; fill: (text: string) => void }) {
  const { say } = useDesk();
  const [text, setText] = useState(""), [again, setAgain] = useState(false);
  useEffect(() => setAgain(false), [done]);
  const ready = text.trim().length >= 10;
  return (
    <form className="nw_a" onSubmit={(e) => { e.preventDefault(); if (ready && !busy) fill(text.trim()); }}>
      <label htmlFor="g-tell">{say(done ? "told" : "tell")}</label>
      {done && !again ? <button type="button" className="bt s" onClick={() => setAgain(true)}>{say("tellAgain")}</button> : <>
        <div className="nw_b"><textarea id="g-tell" rows={5} maxLength={1000} placeholder={say("tellEg")} value={text} onChange={(e) => setText(e.target.value)} /><Mic className="nw_v" long disabled={busy} text={() => text} set={(v) => setText(v.slice(0, 1000))} /></div>
        <div className="nw_h">{SAID.map(([k, re]) => <span key={k} className={re.test(text) ? "on" : undefined}><Icon n="ok" />{say(k)}</span>)}</div>
        <button className="bt" disabled={!ready || busy}><Icon n="wand" />{say("fillTour")}</button>
      </>}
    </form>
  );
}

type Tier = { min: string; max: string; price: string };
type Form = {
  title: string; brief: string; sees: string; inc: string; out: string; topics: string[]; city: string | null; meet: string; lat: number | null; lng: number | null; hours: number; days: number[]; times: string[];
  modes: string[]; fixed: string; per: string; tiers: Tier[]; guests: number; kids: number; langs: string[]; extra: Record<string, number>; wear: string; car: boolean; cover: string | null; tr: boolean;
};

export function TourForm({ id: first, go }: { id?: string; go: (to: At, replace?: boolean) => void }) {
  const { g, uid, lang, say, cities } = useDesk();
  const { busy, run } = useBusy();
  const [id, setId] = useState(first);
  const x = g.tours.find((v) => v.id === id);
  const [f, setF] = useState<Form | null>(null), [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [cats, setCats] = useState<{ id: string; slug: string; name: string }[]>([]);
  const [open, setOpen] = useState(""), [map, setMap] = useState(false), [time, setTime] = useState(""), [ask, setAsk] = useState<"" | "del" | "sent">("");
  const [told, setTold] = useState(0), before = useRef<Partial<Form>>({}), filled = useRef<Partial<Form>>({}), chosen = useRef(false);
  const waiting = useRef(false), was = useRef(""), base = useRef<string>(BASE[lang]), free = useRef(false), closed = useRef<string | null>(null);

  useEffect(() => {
    if (f || (id && !x)) return;
    let on = true;
    void (async () => {
      const [c, tc] = await Promise.all([
        supabase.from("categories").select("id,slug,name,name_i18n").order("sort_order"),
        id ? supabase.from("tour_categories").select("category_id").eq("tour_id", id) : Promise.resolve({ data: [] as { category_id: string }[] }),
      ]);
      if (!on) return;
      setCats(learn("category", c.data ?? []));
      // An approved tour opens with its waiting edit on top.
      const t: Any = x && { ...x, ...x.rev?.data }, waits: string | undefined = x?.rev?.data.cover_path;
      closed.current = waits ?? null;
      if (t?.base_language) base.current = t.base_language;
      const k = CODE[base.current] || "ru";
      const text = (n: string) => String(t?.[`${n}_${k}`] || t?.[n] || ""), list = (n: string) => ((t?.[`${n}_${k}`]?.length ? t[`${n}_${k}`] : t?.[n]) || []).join("\n");
      const rest = half(id), open = x && ["live", "paused"].includes(stateOf(x));
      const v: Form = {
        title: text("title"), brief: text("short_description"), sees: list("highlights"), inc: list("included"), out: list("not_included"),
        topics: t?.category_ids ?? (tc.data ?? []).map((q) => q.category_id), city: t?.city_id || null, meet: x?.meeting_point || "", lat: x?.meeting_lat ?? null, lng: x?.meeting_lng ?? null,
        // A new tour starts with no city, length or days: what the guide did not say is asked for.
        hours: Number(x?.duration_hours) || (x ? 2 : 0), days: id && g.days[id]?.length ? g.days[id]! : open ? [0, 1, 2, 3, 4, 5, 6] : rest.days || [], times: id && g.times[id]?.length ? g.times[id]! : rest.times || [],
        modes: x?.pricing_modes?.length ? x.pricing_modes : ["fixed"], fixed: Number(x?.fixed_price) ? String(x.fixed_price) : "", per: Number(x?.per_person_price) ? String(x.per_person_price) : "",
        tiers: (x?.group_tiers || []).map((q: Any) => ({ min: String(q.min), max: String(q.max), price: String(q.price) })),
        guests: x?.fixed_max_guests || x?.max_guests || 6, kids: x?.children_free_under ?? 0, langs: x?.languages || g.guide?.languages || [], extra: x?.language_multipliers || {}, wear: text("wear"), car: !!t?.transport_included, cover: waits ? x!.rev.photo : t?.cover_url || null, tr: translated(t, k),
        ...(!x?.pricing_modes?.length && rest.modes && { modes: rest.modes, fixed: rest.fixed, per: rest.per, tiers: rest.tiers }),
      };
      was.current = JSON.stringify(v);
      setF(v);
    })();
    return () => { on = false; };
  }, [f, id, x, g]);

  const dirty = !!f && (JSON.stringify(f) !== was.current || !!photo);
  const guard = useBlocker({ shouldBlockFn: () => dirty && !free.current, enableBeforeUnload: () => dirty && !free.current, withResolver: true });
  if (!f) return <div className="scr" aria-busy="true"><div className="in" /></div>;

  // A draft follows the language it is written in, not the language of the site.
  const tongue = !x || ["draft", "fix"].includes(stateOf(x)) ? tongueOf(`${f.title}\n${f.brief}\n${f.sees}`, base.current) : base.current;
  const set = (v: Partial<Form>) => setF((p) => ({ ...p!, ...v }));
  const state = x ? stateOf(x) : "draft", mark = x && markOf(x), draft = state === "draft" || state === "fix";
  const tiers = f.tiers.filter((q) => num(q.min) && num(q.max) >= num(q.min) && num(q.price));
  const prices = [...(f.modes.includes("fixed") ? [num(f.fixed)] : []), ...(f.modes.includes("per_person") ? [num(f.per)] : []), ...(f.modes.includes("by_group") ? (tiers.length ? tiers.map((q) => num(q.price)) : [0]) : [])];
  // The price is set for this language; the others may cost more.
  const priceLang: string = f.langs.includes(x?.pricing_base_language) ? x.pricing_base_language : f.langs.includes(tongue) ? tongue : f.langs[0] || tongue;
  const badPrice = priceGap(f, prices, MIN_PRICE);
  const only = (l: (string | false)[]) => l.filter(Boolean) as string[];
  const need: Record<string, string[]> = {
    s1: only([!(f.cover || photo) && "photo", !f.title.trim() && "title", !f.brief.trim() && "desc", !f.topics.length && "topic"]),
    s2: only([!f.city && "city", !f.meet.trim() && "meet", f.lat == null && "point", !f.hours && "hours", !f.days.length && "days", !f.times.length && "time"]),
    s3: only([badPrice, !f.langs.length && "lang"]), s4: [],
  };
  const all = [...need.s1!, ...need.s2!, ...need.s3!], names = (l: string[]) => l.map((k) => say(`n_${k}` as GuideWord)).join(", ");
  // A live tour must stay bookable; its photo and topic may be missing from older days.
  const block = draft ? [] : all.filter((k) => !["photo", "topic", "desc", "days", "time", "point", "meet"].includes(k));
  const leave = () => { free.current = true; go({ view: "tours" }, true); };

  /** Writes the form; the photo goes after the first save, when the tour has a number. */
  const save = async (published?: boolean): Promise<string | null> => {
    if (!f.title.trim()) { setOpen("s1"); toast.error(say("needTitle")); return null; }
    if (!f.hours) { setOpen("s2"); toast.error(say("need", { x: names(["hours"]) })); return null; }
    const body = (tour?: string, cover?: string | null): Any => ({
      ...(tour && { id: tour, ...(closed.current ? { cover_path: closed.current } : { cover_url: cover ?? f.cover }) }), ...(!draft && x?.rev !== undefined && { revision: true }), ...(f.city && { city_id: f.city }),
      category_ids: f.topics, meeting_point: f.meet.trim(), meeting_lat: f.lat, meeting_lng: f.lng, transport_included: f.car, published: published ?? !!x?.published,
      title: f.title.trim(), short_description: f.brief.trim(), highlights: lines(f.sees), included: lines(f.inc), not_included: lines(f.out),
      base_language: tongue, skip_translate: !f.tr, pricing_base_language: priceLang,
      duration_hours: f.hours, ...((f.wear.trim() || (x && "wear" in x)) && { wear: f.wear.trim() }), languages: f.langs, language_multipliers: Object.fromEntries(f.langs.filter((l) => f.extra[l]).map((l) => [l, f.extra[l]])),
      // An unfinished price is left out, so a started draft can be saved at any moment.
      ...(!badPrice && {
        pricing_modes: f.modes, fixed_price: f.modes.includes("fixed") ? num(f.fixed) : null, per_person_price: f.modes.includes("per_person") ? num(f.per) : null,
        group_tiers: f.modes.includes("by_group") ? tiers.map((q) => ({ min: num(q.min), max: num(q.max), price: num(q.price) })) : [],
      }),
      max_guests: f.guests, fixed_max_guests: f.modes.includes("fixed") ? f.guests : null, children_free_under: f.kids,
      schedule: f.days.flatMap((weekday) => f.times.map((h) => ({ weekday, start_time: h }))),
    });
    const post = async (b: Any) => { const r = await hook("upsert-tour", b); if (!r.json?.ok) throw new Error(r.json?.message || r.json?.error || String(r.status)); return r.json.tour; };
    let tour = id, cover = f.cover;
    try {
      if (!tour) { tour = (await post(body())).id as string; setId(tour); }
      // A new photo of an approved tour waits in a closed bucket.
      if (photo && ["live", "paused"].includes(state)) { closed.current = await put("tour-photos-review", `${uid}/${tour}/${crypto.randomUUID()}.jpg`, photo.blob); cover = photo.url; }
      else if (photo) { const path = `${uid}/${tour}/cover.jpg`; await put("tour-photos", path, photo.blob, true); cover = publicUrl("tour-photos", path); }
      if (id || photo) waiting.current = (await post(body(tour, cover))).revision?.status === "pending";
    } catch { if (tour && !id) await loadGuide(); toast.error(say("failed")); return null; }
    // Just turned on for a tour on the site: its words are translated at once, a changed text waits for the team with its own translation.
    if (f.tr && !JSON.parse(was.current).tr && !draft) { const r = await hook("retranslate-tour", { id: tour }); if (!r.json?.ok) toast.error(say("failed")); }
    base.current = tongue;
    const v = { ...f, cover };
    was.current = JSON.stringify(v);
    setF(v); setPhoto(null);
    keepHalf(tour!, halfOf(f, badPrice));
    await loadGuide();
    return tour!;
  };
  const main = () => run("main", async () => {
    if (draft && all.length) { setOpen(need.s1!.length ? "s1" : need.s2!.length ? "s2" : "s3"); toast(say("left", { x: names(all) })); return; }
    if (block.length) { setOpen("s3"); toast.error(say("need", { x: names(block) })); return; }
    const tour = await save();
    if (!tour) return;
    if (!draft) { toast.success(say(waiting.current ? "review" : "saved")); leave(); return; }
    const r = await hook("submit-tour-for-review", { id: tour });
    if (r.status >= 400 || r.json?.error) return false;
    await loadGuide();
    setAsk("sent");
    return;
  });
  const pause = () => run("pause", async () => { if (await save(!x.published)) leave(); });
  const remove = () => run("del", async () => {
    await supabase.from("tour_schedules").delete().eq("tour_id", id!);
    const { data, error } = await supabase.from("tours").delete().eq("id", id!).select("id");
    if (error || !data?.length) return false;
    leave();
    await loadGuide();
    return;
  });
  const write = () => run("text", async () => {
    if (!f.title.trim()) { toast.error(say("needTitle")); return; }
    const city = cities.find((c) => c.id === f.city)?.name, clip = (s: string) => lines(s).map((q) => q.slice(0, 200)).slice(0, 20);
    const r = await hook("generate-tour-description", {
      title: f.title.trim(), length: "short", language: CODE[tongue] || "auto", ...(city && { city }), ...(f.topics.length && { categories: cats.filter((c) => f.topics.includes(c.id)).map((c) => c.name) }),
      ...(f.sees.trim() && { highlights: clip(f.sees) }), ...(f.inc.trim() && { included: clip(f.inc) }),
    });
    if (!r.json?.description) return false;
    set({ brief: String(r.json.description).slice(0, 500) });
    return;
  });
  const fill = (text: string) => void run("fill", async () => {
    const r = await hook("fill-tour", { text, language: lang });
    if (r.status === 429) { toast.error(say("tooMany")); return; }
    const v = r.json?.fields;
    if (r.status !== 200 || !v) return false;
    // Told anew: what the last answer wrote and the guide did not touch goes away first.
    const back = Object.fromEntries(Object.entries(filled.current).filter(([k, q]) => JSON.stringify(f[k as keyof Form]) === JSON.stringify(q)).map(([k]) => [k, before.current[k as keyof Form]])) as Partial<Form>;
    const start = { ...f, ...back }, topics = cats.filter((c) => (v.topics || []).includes(c.slug)).map((c) => c.id).slice(0, 3);
    const got: Partial<Form> = {
      ...(v.title && { title: v.title }), ...(v.text && { brief: String(v.text).slice(0, 500) }), ...(topics.length && { topics }), ...(v.city_id && { city: v.city_id }), ...(v.meeting && { meet: v.meeting }),
      ...(v.hours && { hours: v.hours }), ...(v.times?.length && { times: v.times }), ...(v.days?.length && { days: v.days }), ...(v.guests && { guests: v.guests }), ...(v.included?.length && { inc: v.included.join("\n") }), ...(v.wear && { wear: v.wear }),
      ...toldPrice(v.price, v.mode, start, chosen.current),
    };
    filled.current = got;
    before.current = Object.fromEntries(Object.keys(got).map((k) => [k, start[k as keyof Form]])) as Partial<Form>;
    setF({ ...start, ...got });
    setTold((n) => n + 1);
    setOpen("s1");
    return;
  });
  const addTime = () => { if (/^\d\d:\d\d$/.test(time)) { set({ times: [...new Set([...f.times, time])].sort() }); setTime(""); } };

  if (guard.status === "blocked") return (
    <div className="scr"><div className="in fm gcn_">
      <h2>{say(draft ? "keepQ" : "keepQ2")}</h2>
      <button type="button" className="bt" disabled={!!busy} onClick={() => void run("keep", async () => { if (block.length) { guard.reset(); setOpen("s3"); toast.error(say("need", { x: names(block) })); return; } if (await save()) { free.current = true; guard.proceed(); } else guard.reset(); })}>{say("save")}</button>
      <button type="button" className="bt s" onClick={() => { free.current = true; guard.proceed(); }}>{say("dontKeep")}</button>
      <button type="button" className="trl" onClick={() => guard.reset()}>{say("back")}</button>
    </div></div>
  );
  if (ask) return (
    <div className="scr"><div className="in fm gcn_">
      <h2>{say(ask === "del" ? "delDraftQ" : "review")}</h2>
      {ask === "del" ? <><button type="button" className="bt cn_x" disabled={!!busy} onClick={() => void remove()}>{say("delDraft")}</button><button type="button" className="bt s" onClick={() => setAsk("")}>{say("back")}</button></> : <><p>{say("sentTour")}</p><button type="button" className="bt" onClick={leave}>{say("ready")}</button></>}
    </div></div>
  );

  const price = badPrice === "basis" ? num(f.fixed) : badPrice ? 0 : ownPrice({ pricing_modes: f.modes, fixed_price: num(f.fixed), per_person_price: num(f.per), group_tiers: tiers.map((q) => ({ price: num(q.price) })) });
  const topicNames = cats.filter((c) => f.topics.includes(c.id)).map((c) => categoryName(c.slug, c.name, lang));
  const top = [cityOf(cities, f.city, lang), ...topicNames].filter(Boolean).join(", "), hours = f.hours ? count(f.hours, "hour", lang) : "", wd = (d: number) => WEEK[lang][(d + 6) % 7]!;
  const fold = (k: "s1" | "s2" | "s3" | "s4", n: IconName, sub: string, body: ReactNode) => <Fold on={open === k} toggle={() => setOpen(open === k ? "" : k)} art={<Tile n={n} />} title={say(k)} sub={need[k]!.length ? say("need", { x: names(need[k]!) }) : sub} warn={!!need[k]!.length}>{body}</Fold>;
  const area = (label: string, k: "brief" | "sees" | "inc" | "out", rows: number, max: number, hint?: string) => <label>{label}<textarea rows={rows} maxLength={max} value={f[k]} placeholder={hint} onChange={(e) => set({ [k]: e.target.value })} /></label>;
  const sum = (label: string, v: string, put_: (s: string) => void) => <label>{label}<input inputMode="numeric" autoComplete="off" value={num(v) ? digits(num(v), lang) : ""} onChange={(e) => put_(e.target.value.replace(/\D/g, "").slice(0, 9))} /></label>;
  const city = cities.find((c) => c.id === f.city), point = f.lat != null && f.lng != null ? { lat: f.lat, lng: f.lng } : null;
  const mine = [g.guide?.city_id, ...(g.guide?.extra_city_ids || [])];
  return (
    <div className="scr"><div className="in c2">
      <h2>{say(id ? "editTour" : "newTour")}</h2>
      <div className="cL">
        {id ? null : <Tell busy={busy === "fill"} done={told} fill={fill} />}
        <div className="nw_p">
          <small className="pv_n">{say("asSeen")}</small>
          <div className="nw_c">
            <Pic src={photo?.url ?? coverOf({ cover_url: f.cover, city_id: f.city }, cities)} name={f.title || "•"} />
            {mark && mark !== "draft" && mark !== "live" && mark !== "fix" ? <em className="nw_g wait">{say(mark)}</em> : null}
            <div className="nw_t"><small>{top}</small><h3>{f.title.trim() || say("title")}</h3><p className="fx">{price ? <b>{money(price, lang)}</b> : null}{hours ? <span>{hours}</span> : null}{f.times.length ? <span>{f.times.map(short).join(", ")}</span> : null}</p></div>
          </div>
        </div>
        {x && reasonOf(x) ? <p className="g_w">{say("fix")}. {reasonOf(x)}</p> : null}
      </div>
      <div className="cR">
        <div className="nw_r">
          {fold("s1", "star", top, <>
            <PhotoButton title={say(f.cover || photo ? "otherPhoto" : "addPhoto")} onPick={(blob) => setPhoto({ blob, url: URL.createObjectURL(blob) })} />
            <label>{say("title")}<input maxLength={120} autoComplete="off" value={f.title} onChange={(e) => set({ title: e.target.value })} /></label>
            {area(say("brief"), "brief", 4, 500)}
            <button type="button" className="bt s" disabled={!!busy} onClick={() => void write()}><Icon n="wand" />{say(f.brief.trim() ? "otherText" : "writeText")}</button>
            <small>{say("topics")}</small>
            <Chips label={say("topics")}>{cats.map((c) => <Chip key={c.id} on={f.topics.includes(c.id)} onClick={() => { if (!f.topics.includes(c.id) && f.topics.length > 2) toast(say("three")); else set({ topics: flip(f.topics, c.id) }); }}>{categoryName(c.slug, c.name, lang)}</Chip>)}</Chips>
            {area(say("sees"), "sees", 4, 3000, say("perLine"))}
          </>)}
          {fold("s2", "pin", [f.meet, f.days.length === 7 ? "" : DAYS.filter((d) => f.days.includes(d)).map(wd).join(", "), f.times.map(short).join(", ")].filter(Boolean).join(", "), <>
            <Chips label={say("whereRun")}>{cities.filter((c) => f.city === c.id || mine.includes(c.id)).map((c) => <Chip key={c.id} on={f.city === c.id} onClick={() => set({ city: c.id })}>{cityOf(cities, c.id, lang)}</Chip>)}</Chips>
            <label>{say("where")}<input maxLength={300} autoComplete="off" value={f.meet} onChange={(e) => set({ meet: e.target.value })} /></label>
            {map ? <div className="gmp_"><Suspense fallback={null}><TourMapPicker center={{ lat: city?.lat ?? 41.3111, lng: city?.lng ?? 69.2797 }} meeting={point} end={point} endSameAsMeeting labels={{ pickMeeting: say("mapPoint"), pickEnd: "", meetingSet: say("mapPoint"), endSet: "", clear: say("mapClear"), hint: "", searchPh: say("mapFind"), searchBtn: say("mapGo"), searching: say("mapGo"), noResults: say("mapNone") }} onChange={({ meeting }: Any) => set({ lat: meeting?.lat ?? null, lng: meeting?.lng ?? null })} /></Suspense></div>
              : <button type="button" className="nw_m gmp_" aria-label={say("mapPoint")} onClick={() => setMap(true)}>{point ? <div className="hm-map" inert><MeetMap lat={point.lat} lng={point.lng} lang={lang} /></div> : <span><Icon n="pin" />{say("mapPoint")}</span>}</button>}
            <Steps title={say("duration")} value={hours || "–"} min={f.hours <= 0.5} max={f.hours >= 24} less={() => set({ hours: f.hours - 0.5 })} more={() => set({ hours: f.hours ? f.hours + 0.5 : 1 })} />
            <small>{say("weekdays")}</small>
            <div className="chips nw_7" role="group" aria-label={say("weekdays")}>{DAYS.map((d) => <Chip key={d} on={f.days.includes(d)} onClick={() => set({ days: flip(f.days, d) })}>{wd(d)}</Chip>)}</div>
            <small>{say("startTime")}</small>
            <Chips label={say("startTime")}>{[...new Set([...HOURS, ...f.times])].sort().map((h) => <Chip key={h} on={f.times.includes(h)} onClick={() => set({ times: flip(f.times, h).sort() })}>{short(h)}</Chip>)}</Chips>
            <div className="nw_o"><input type="time" aria-label={say("startTime")} value={time} onChange={(e) => setTime(e.target.value)} /><button type="button" className="bt s" disabled={!time} onClick={addTime}>{say("addTime")}</button></div>
          </>)}
          {fold("s3", "wal", [price ? money(price, lang) : "", say("upTo", { n: count(f.guests, "guest", lang) })].filter(Boolean).join(", "), <>
            <Chips label={say("s3")}>{MODES.map(([k, n]) => <Chip key={k} on={f.modes.includes(k)} onClick={() => { chosen.current = true; set(pickMode(f, k)); }}>{say(n)}</Chip>)}</Chips>
            {!f.modes.length ? sum(say("sumAny"), f.fixed, (v) => set({ fixed: v, per: v })) : null}
            {f.modes.includes("fixed") ? sum(say("sumTour"), f.fixed, (s) => set({ fixed: s })) : null}
            {f.modes.includes("per_person") ? sum(say("sumGuest"), f.per, (s) => set({ per: s })) : null}
            {f.modes.includes("by_group") ? <>
              <small>{say("tiers")}</small>
              {f.tiers.map((q, i) => {
                const put_ = (v: Partial<Tier>) => set({ tiers: f.tiers.map((r, j) => (j === i ? { ...r, ...v } : r)) }), n3 = (s: string) => s.replace(/\D/g, "").slice(0, 3);
                return <div className="gtr_" key={i}><input inputMode="numeric" aria-label={say("from")} placeholder={say("from")} value={q.min} onChange={(e) => put_({ min: n3(e.target.value) })} /><input inputMode="numeric" aria-label={say("to")} placeholder={say("to")} value={q.max} onChange={(e) => put_({ max: n3(e.target.value) })} /><input inputMode="numeric" aria-label={say("n_price")} placeholder={say("uzs")} value={num(q.price) ? digits(num(q.price), lang) : ""} onChange={(e) => put_({ price: e.target.value.replace(/\D/g, "").slice(0, 9) })} /><button type="button" aria-label={say("remove")} onClick={() => set({ tiers: f.tiers.filter((_, j) => j !== i) })}><Icon n="x" /></button></div>;
              })}
              <button type="button" className="bt s" onClick={() => set({ tiers: [...f.tiers, { min: String(num(f.tiers.at(-1)?.max ?? "") + 1), max: "", price: "" }] })}><Icon n="plus" />{say("addTier")}</button>
            </> : null}
            <Steps title={say("maxGuests")} value={String(f.guests)} min={f.guests <= 1} max={f.guests >= 100} less={() => set({ guests: f.guests - 1 })} more={() => set({ guests: f.guests + 1 })} />
            <Steps title={say("kids")} value={f.kids ? `${f.kids} ${say("years")}` : "–"} min={f.kids <= 0} max={f.kids >= 18} less={() => set({ kids: f.kids - 1 })} more={() => set({ kids: f.kids + 1 })} />
            <small>{say("langs")}</small>
            <Chips label={say("langs")}>{[...new Set<string>([...(g.guide?.languages || []), ...f.langs])].map((l) => <Chip key={l} on={f.langs.includes(l)} onClick={() => set({ langs: flip(f.langs, l) })}>{languageName(l, lang)}</Chip>)}</Chips>
            {f.langs.length > 1 ? f.langs.filter((l) => l !== priceLang).map((l) => <div className="nw_l" key={l}><span>{say("extra", { l: languageName(l, lang) })}</span><Chips>{[...new Set([0, 10, 20, Number(f.extra[l]) || 0])].sort((a, b) => a - b).map((p) => <Chip key={p} on={(Number(f.extra[l]) || 0) === p} onClick={() => set({ extra: { ...f.extra, [l]: p } })}>{p}%</Chip>)}</Chips></div>) : null}
          </>)}
          {fold("s4", "ok", [f.car ? say("transport") : "", ...lines(f.inc)].filter(Boolean).slice(0, 3).join(", ") || say("s4sub"), <>
            <Chips><Chip on={f.car} onClick={() => set({ car: !f.car })}>{say("transport")}</Chip></Chips>
            {area(say("inPrice"), "inc", 4, 3000, say("perLine"))}{area(say("wear"), "out", 3, 3000, say("perLine"))}
            <label>{say("toWear2")}<input maxLength={300} autoComplete="off" placeholder={say("wearEg")} value={f.wear} onChange={(e) => set({ wear: e.target.value })} /></label>
          </>)}
        </div>
        <div className="nw_e">
          {draft && all.length ? <p className="g_w">{say("left", { x: names(all) })}</p> : null}
          <button type="button" className="uR uN" role="switch" aria-checked={f.tr} onClick={() => set({ tr: !f.tr })}><i><Icon n="lng" /></i><span><b>{say(`tr_${CODE[tongue] || "ru"}` as GuideWord)}</b></span><u /></button>
          <button type="button" className="bt" disabled={!!busy} onClick={() => void main()}>{say(draft ? "send" : "save")}{draft ? <Icon n="go" /> : null}</button>
          {draft && dirty && f.title.trim() ? <button type="button" className="bt s" disabled={!!busy} onClick={() => void run("keep", async () => { if (await save()) { toast.success(say("saved")); leave(); } })}>{say("saveDraft")}</button> : null}
          {state === "live" || state === "paused" ? <button type="button" className="bt s" disabled={!!busy} onClick={() => void pause()}>{say(state === "live" ? "pause" : "unpause")}</button> : null}
        </div>
        {draft && id ? <button type="button" className="g_m nw_d" onClick={() => setAsk("del")}>{say("delDraft")}</button> : null}
      </div>
    </div></div>
  );
}
