import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { signOutAndRedirect } from "@/lib/auth";
import { cap, count, Icon, languageName, Obj, Pic, useWords, type IconName } from "./base";
import { useCabWords } from "./cab-words";
import { active, forgetGuide, hook, loadGuide } from "./guide-data";
import { publicUrl, put } from "./guide-files";
import { Narrow, PhotoButton, Steps, Tile } from "./GuideForm";
import type { GuideWord } from "./guide-words";
import { Chip, Chips, cityOf, Fold, GoLink, useBusy, useDesk, type Any, type At, type View } from "./GuideParts";
import { useMyVoice, VoiceBody } from "./GuideVoice";
import { LANGS, Languages } from "./Header";
import { Mic } from "./dictate";

const flip = (l: string[], v: string) => (l.includes(v) ? l.filter((q) => q !== v) : [...l, v]);
const PUSH = ["bookings_push", "messages_push", "system_push"] as const;
export const useVerification = (uid: string) => useQuery({ queryKey: ["guide-verification", uid], queryFn: async () => { const r = await hook("my-verification", null, "GET"); if (r.status !== 200 || !r.json?.identity) throw new Error(String(r.status)); return r.json as Any; } });
const waits = (v: Any) => ({ pass: !v.identity.verified && !!v.identity.submitted_at && !v.identity.rejected_reason, cert: !v.license?.licensed && !!v.license?.license_signed_url });
export const languages = (list: string[] | null | undefined, lang: Parameters<typeof languageName>[1]) => cap((list ?? []).map((l, i) => { const n = languageName(l, lang); return i || lang === "en" ? n : cap(n); }).join(", "));

const Row = ({ to, art, title, sub, warn }: { to: At; art: string; title: string; sub?: string; warn?: boolean }) => <section><GoLink to={to}><i className="o_"><Obj n={art} /></i><span><b>{title}</b>{sub ? <small className={warn ? "bwt" : undefined}>{sub}</small> : null}</span><Icon n="go" /></GoLink></section>;

export function MePage() {
  const { g, uid, lang, say, cities } = useDesk();
  const { w } = useWords();
  const { busy, run } = useBusy();
  const client = useQueryClient();
  const x = g.guide!;
  const [open, setOpen] = useState(""), [pick, setPick] = useState(false);
  const [name, setName] = useState(""), [phrase, setPhrase] = useState(""), [bio, setBio] = useState("");
  const [extra, setExtra] = useState<string[]>([]), [langs, setLangs] = useState<string[]>([]), [town, setTown] = useState(""), [car, setCar] = useState(false), [seats, setSeats] = useState(4), [mail, setMail] = useState("");
  useEffect(() => { setName(x.name || ""); setPhrase(x.tagline || ""); setBio(x.bio || ""); setExtra(x.extra_city_ids || []); setLangs(x.languages || []); setCar(!!x.has_transport); setSeats(x.transport_seats || 4); }, [x]);
  const every = useQuery({ queryKey: ["all-languages"], staleTime: 3600000, queryFn: async () => ((await supabase.from("languages").select("name").eq("is_active", true).order("sort_order")).data ?? []).map((l) => l.name) });
  const push = useQuery({ queryKey: ["guide-push", uid], queryFn: async () => { const { data, error } = await supabase.from("notification_preferences").select(PUSH.join(",")).eq("user_id", uid).maybeSingle(); if (error) throw error; const d = data as Any; return !d || PUSH.some((k) => d[k] !== false); } });
  const letter = useQuery({ queryKey: ["guide-mail", uid], queryFn: async () => { const r = await hook("my-notification-email", null, "GET"); if (r.status !== 200) throw new Error(String(r.status)); return (r.json?.notification_email as string) || ""; } });
  useEffect(() => { if (letter.data !== undefined) setMail(letter.data); }, [letter.data]);
  const [voice, setVoice] = useMyVoice(uid);
  const v = useVerification(uid).data;
  const docs = v ? [!v.identity.verified && !waits(v).pass, !v.license?.licensed && !waits(v).cert, v.tax && (!v.tax.status || v.tax.status === "none")].filter(Boolean).length : null;

  const patch = async (p: Any) => { const { data, error } = await supabase.from("guides").update(p).eq("id", x.id).select("id"); if (error || !data?.length) return false; await loadGuide(); setOpen(""); toast.success(say("saved")); return true; };
  const photo = (b: Blob) => run("photo", async () => { const path = `${uid}/avatar-${Date.now()}.jpg`; await put("guide-photos", path, b); return patch({ photo_url: publicUrl("guide-photos", path) }); });
  const places = () => run("places", async () => {
    if (!x.city_id && !extra.length) { toast.error(say("oneCity")); return; }
    if (!langs.length) { toast.error(say("oneLang")); return; }
    const r = await hook("update-my-languages", { languages: langs });
    if (r.status >= 400 || r.json?.error) return false;
    return patch({ extra_city_ids: extra });
  });
  const newTown = () => run("town", async () => { const r = await hook("suggest-city", { name: town.trim() }); if (r.status >= 400 || r.json?.error) return false; setTown(""); toast(say(r.json?.already_exists ? "cityHas" : "citySent")); return; });
  const flipPush = async () => {
    const on = !push.data, key = ["guide-push", uid];
    client.setQueryData(key, on);
    const { error } = await supabase.from("notification_preferences").upsert({ user_id: uid, bookings_push: on, messages_push: on, system_push: on, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) { client.setQueryData(key, !on); toast.error(say("failed")); }
  };
  const saveMail = () => run("mail", async () => {
    const m = mail.trim();
    if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { toast.error(say("badMail")); return; }
    const r = await hook("my-notification-email", { email: m || null });
    if (r.status >= 400) return false;
    void letter.refetch(); setOpen(""); toast.success(say("saved")); return;
  });
  const fold = (k: string, art: string, title: string, sub: string, body: ReactNode) => <Fold on={open === k} toggle={() => setOpen(open === k ? "" : k)} art={<i className="o_"><Obj n={art} /></i>} title={title} sub={sub}>{body}</Fold>;
  const save = (k: string, f: () => void) => <button type="button" className="bt" disabled={busy === k} onClick={f}>{say("save")}</button>;
  const longest = Math.max(400, (x.bio || "").length);
  const mine = [x.city_id, ...(x.extra_city_ids || [])].map((id: string) => cityOf(cities, id, lang)).filter(Boolean), city = cityOf(cities, x.city_id, lang);
  const more: [View, string][] = [["events", "kalendar"], ["timeoff", "listok"], ["ai", "svitok"], ["places", "astrolyabiya"], ["referral", "pismo"]];
  return (
    <div className="scr"><div className="in c2">
      <h2>{say("meTitle")}</h2>
      <div className="cL">
        <div className="nw_c mp_h">
          <Pic src={x.photo_url} name={x.name || "•"} />
          <div className="nw_t"><small>{city ? say("guideIn", { c: city }) : ""}</small><h3>{x.name}</h3>{x.tagline ? <p className="mp_x">{x.tagline}</p> : null}<p className="fx"><span>{languages(x.languages, lang)}</span></p></div>
          <PhotoButton className="mp_c" max={800} label={say("photoDone")} disabled={busy === "photo"} onPick={(b) => void photo(b)} />
        </div>
      </div>
      <div className="cR">
        <div className="nw_r mp_">
          {fold("about", "doppi", say("about"), x.bio ? `${x.bio.slice(0, 74)}${x.bio.length > 74 ? "…" : ""}` : say("aboutSub"), <>
            <label>{say("yourName")}<input maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>{say("phrase")}<input maxLength={60} autoComplete="off" value={phrase} onChange={(e) => setPhrase(e.target.value)} /></label>
            <div className="nw_b mp_b"><label htmlFor="g-bio">{say("about")}</label><textarea id="g-bio" rows={6} maxLength={longest} placeholder={say("bioHint")} value={bio} onChange={(e) => setBio(e.target.value)} /><Mic className="nw_v" long text={() => bio} set={(s) => setBio(s.slice(0, longest))} /></div>
            {save("about", () => { if (name.trim()) void run("about", () => patch({ name: name.trim(), tagline: phrase.trim(), bio: bio.trim() })); })}
          </>)}
          {fold("places", "metka", say("cityLang"), [mine.join(", "), count((x.languages || []).length, "lang", lang)].filter(Boolean).join(". "), <>
            <small>{say("whereRun")}</small>
            <Chips label={say("whereRun")}>{cities.map((c) => <Chip key={c.id} on={c.id === x.city_id || extra.includes(c.id)} onClick={() => { if (c.id !== x.city_id) setExtra(flip(extra, c.id)); }}>{cityOf(cities, c.id, lang)}</Chip>)}</Chips>
            <div className="nw_o"><input aria-label={say("addCity")} placeholder={say("addCity")} maxLength={60} value={town} onChange={(e) => setTown(e.target.value)} /><button type="button" className="bt s" disabled={town.trim().length < 2 || !!busy} onClick={() => void newTown()}>{say("payAdd")}</button></div>
            <small>{say("languages")}</small>
            <Chips label={say("languages")}>{[...new Set([...(every.data ?? []), ...langs])].map((l) => <Chip key={l} on={langs.includes(l)} onClick={() => setLangs(flip(langs, l))}>{cap(languageName(l, lang))}</Chip>)}</Chips>
            {save("places", () => void places())}
          </>)}
          {voice ? fold("voice", "doyra", say("voice"), say(voice.status === "review" ? "recReview" : "voiceSub"), <VoiceBody v={voice} set={setVoice} />) : null}
          {fold("car", "mashina", say("transport"), x.has_transport ? [say("car"), x.transport_seats ? say("seatsN", { n: x.transport_seats }) : ""].filter(Boolean).join(", ") : say("noCar"), <>
            <Chips label={say("transport")}><Chip on={!car} onClick={() => setCar(false)}>{say("noCar")}</Chip><Chip on={car} onClick={() => setCar(true)}>{say("car")}</Chip></Chips>
            {car ? <Steps title={say("seats")} value={String(seats)} min={seats <= 1} max={seats >= 50} less={() => setSeats(seats - 1)} more={() => setSeats(seats + 1)} /> : null}
            {save("car", () => void run("car", () => patch({ has_transport: car, transport_seats: car ? seats : null })))}
          </>)}
          {push.data === undefined && letter.data === undefined ? null : fold("bell", "kolokol", say("notif"), [push.data ? say("push") : "", letter.data].filter(Boolean).join(", "), <>
            {push.data === undefined ? null : <button type="button" className="uR uN" role="switch" aria-checked={push.data} onClick={() => void flipPush()}><i><Icon n="bell" /></i><span><b>{say("push")}</b></span><u /></button>}
            {letter.data === undefined ? null : <><label>{say("mail")}<input type="email" autoComplete="email" placeholder="name@mail.uz" value={mail} onChange={(e) => setMail(e.target.value)} /></label>{save("mail", () => void saveMail())}</>}
          </>)}
        </div>
        <div className="nw_r">
          <Row to={{ view: "documents" }} art="zamok" title={say("docs")} sub={docs === null ? undefined : docs ? say("docsNeed", { n: docs }) : say(v?.trial && !v.trial.passed ? "trialLeft" : "docsOk")} warn={!!docs} />
          <Row to={{ view: "card" }} art="vizitka" title={say("card")} sub={say("cardSub")} />
          {more.map(([k, art]) => <Row key={k} to={{ view: k }} art={art} title={say(k as GuideWord)} />)}
          <section><button type="button" aria-haspopup="dialog" onClick={() => setPick(true)}><Tile n="glb" /><span><b>{w("language")}</b><small>{LANGS.find((l) => l[0] === lang)![2]}</small></span><Icon n="go" /></button></section>
        </div>
        <Link to="/" className="bt s">{say("asTourist")}<Icon n="go" /></Link>
        <button type="button" className="nB" onClick={() => signOutAndRedirect("/")}>{w("signOut")}</button>
        <GoLink className="trl r" to={{ view: "profile", w: "delete" }}>{w("deleteAccount")}</GoLink>
      </div>
      {pick ? <Languages close={() => setPick(false)} /> : null}
    </div></div>
  );
}

export function DeleteMe({ back }: { back: () => void }) {
  const { g, say } = useDesk();
  const { c } = useCabWords();
  const { busy, run } = useBusy();
  const wipe = () => run("del", async () => { const r = await hook("delete-account"); if (r.status >= 400 || r.json?.error) return false; forgetGuide(); toast(c("deleted")); signOutAndRedirect("/"); return; });
  return (
    <Narrow>
      <h2>{c("deleteQ")}</h2>
      <ul className="inc_ dl_">{[say("delTours"), active(g).length ? say("delBooks") : "", say("delDocs")].filter(Boolean).map((t) => <li key={t}><Icon n="x" />{t}</li>)}</ul>
      <button type="button" className="bt cn_x" disabled={!!busy} onClick={() => void wipe()}>{c("forever")}</button>
      <button type="button" className="bt s" onClick={back}>{c("keep")}</button>
    </Narrow>
  );
}

/* ---------- documents ---------- */
type Shot = { blob: Blob; url: string } | null;
export function DocsPage() {
  const { g, uid, say } = useDesk();
  const { w } = useWords();
  const { busy, run } = useBusy();
  const q = useVerification(uid), v = q.data;
  const [open, setOpen] = useState(""), [pass, setPass] = useState<Shot>(null), [cert, setCert] = useState<Shot>(null), [phone, setPhone] = useState(""), [tax, setTax] = useState(""), [taxId, setTaxId] = useState("");
  useEffect(() => { if (v) { setPhone((p) => p || v.identity.phone || ""); setTax(v.tax?.status || "none"); setTaxId(v.tax?.id || ""); } }, [v]);
  const id = v?.guide_id || g.guide?.id;
  const send = (kind: "identity" | "license", shot: Shot) => run(kind, async () => {
    const path = `${id}/${kind === "identity" ? "passport" : "license"}-${Date.now()}.jpg`;
    await put("guide-identity", path, shot!.blob);
    const r = await hook(`submit-${kind}`, kind === "identity" ? { phone: phone.trim(), passport_path: path } : { license_path: path });
    if (r.status >= 400 || r.json?.error) { await supabase.storage.from("guide-identity").remove([path]); return false; }
    setPass(null); setCert(null); setOpen(""); await q.refetch(); toast.success(say("sent")); return;
  });
  const saveTax = () => run("tax", async () => {
    const n = taxId.replace(/\D/g, "");
    if (tax !== "none" && !/^(\d{9}|\d{14})$/.test(n)) { toast.error(`${say("badTax")}. ${say("taxHow")}`); return; }
    const { data, error } = await supabase.from("guides").update({ tax_status: tax, tax_id: tax === "none" ? null : n }).eq("id", id).select("id");
    if (error || !data?.length) return false;
    setOpen(""); await q.refetch(); toast.success(say("saved")); return;
  });
  const choose = (shot: Shot, set: (s: Shot) => void) => <>
    {shot ? <img className="gph_" src={shot.url} alt="" /> : null}
    <PhotoButton title={say(shot ? "otherPhoto" : "addPhoto")} max={2200} onPick={(blob) => set({ blob, url: URL.createObjectURL(blob) })} />
  </>;
  const fold = (k: string, n: IconName, title: string, sub: string, warn: boolean, body: ReactNode) => <Fold on={open === k} toggle={() => setOpen(open === k ? "" : k)} art={<Tile n={n} />} title={title} sub={sub} warn={warn}>{body}</Fold>;
  if (!v) return <div className="scr" aria-busy={!q.isError}><div className="in c1"><h2>{say("docs")}</h2>{q.isError ? <><p className="nt" role="alert">{w("loadError")}</p><button type="button" className="nB" onClick={() => void q.refetch()}>{w("retry")}</button></> : null}</div></div>;
  const i = v.identity, l = v.license || {}, at = waits(v), none = !v.tax?.status || v.tax.status === "none";
  return (
    <div className="scr"><div className="in c1">
      <h2>{say("docs")}</h2>
      <div className="nw_r mp_">
        {fold("pass", "usr", say("pass"), i.verified ? say("docOk") : at.pass ? say("review") : i.rejected_reason || say("docNo"), !i.verified && !at.pass, i.verified ? <p>{say("docOk")}</p> : at.pass ? <p>{say("passWait")}</p> : <>
          <p>{say("passHow")}</p>{choose(pass, setPass)}
          <label>{say("phone")}<input type="tel" autoComplete="tel" maxLength={20} placeholder="+998 90 123 45 67" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
          <p className="nt">{say("passWho")}</p>
          <button type="button" className="bt" disabled={!pass || phone.replace(/\D/g, "").length < 9 || !!busy} onClick={() => void send("identity", pass)}>{say("send")}</button>
        </>)}
        {fold("cert", "shd", say("cert"), l.licensed ? say("docOk") : at.cert ? say("review") : say("docNo"), !l.licensed && !at.cert, l.licensed ? <p>{say("docOk")}</p> : <>
          <p>{say(at.cert ? "certWait" : "certHow")}</p>{choose(cert, setCert)}
          <button type="button" className="bt" disabled={!cert || !!busy} onClick={() => void send("license", cert)}>{say("send")}</button>
        </>)}
        {v.trial ? fold("trial", "cal", say("trial"), say(v.trial.passed ? "trialOk" : "trialAhead"), false, <p>{say(v.trial.passed ? "trialOk" : "trialHow")}</p>) : null}
        {v.tax ? fold("tax", "wal", say("tax"), none ? say("taxNo") : [say(v.tax.status === "self_employed" ? "taxSelf" : "taxIp"), v.tax.id].filter(Boolean).join(", "), none, <>
          <Chips label={say("tax")}>{([["self_employed", "taxSelf"], ["ip", "taxIp"], ["none", "taxNo"]] as const).map(([k, n]) => <Chip key={k} on={tax === k} onClick={() => setTax(k)}>{say(n)}</Chip>)}</Chips>
          {tax === "none" ? null : <label>{say("taxId")}<input inputMode="numeric" autoComplete="off" value={taxId} onChange={(e) => setTaxId(e.target.value.replace(/\D/g, "").slice(0, 14))} /><small className="nt">{say("taxHow")}</small></label>}
          <button type="button" className="bt" disabled={!!busy} onClick={() => void saveTax()}>{say("save")}</button>
        </>) : null}
      </div>
    </div></div>
  );
}
