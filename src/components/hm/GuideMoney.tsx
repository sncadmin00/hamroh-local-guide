import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { maskContacts } from "@/lib/mask-contacts";
import { addDays, digits, Icon, money, MONTHS, Obj, shortDate, todayIso, useWords } from "./base";
import { bookingMoney, earned, guestName, hook, loadGuide, passed, people, recent } from "./guide-data";
import { put } from "./guide-files";
import { Narrow, PhotoButton } from "./GuideForm";
import type { GuideWord } from "./guide-words";
import { Chip, Chips, GoLink, nameOf, useBusy, useDesk, whoOf, type Any } from "./GuideParts";

/* ---------- earnings and payouts ---------- */
const read = async (name: string) => { try { const r = await hook(name, null, "GET"); return r.status === 200 && !r.json?.error ? r.json : null; } catch { return null; } };
const rows = (j: Any): Any[] => (Array.isArray(j) ? j : j?.rows || j?.items || j?.payouts || j?.statements || []);
/** Money the server counts. A part it does not know stays null and is not shown. */
async function loadPayouts() {
  const sum = hook("my-earnings-summary", { period: "custom", from: addDays(todayIso(), -30), to: todayIso() }).then((r) => (r.status === 200 ? r.json : null)).catch(() => null);
  const [s, d, p, m, v] = await Promise.all([sum, read("my-payout-details"), read("my-payouts"), read("my-statements"), read("my-verification")]);
  return { rate: s?.commissionRate == null ? null : Number(s.commissionRate), kpi: s?.kpi || null, details: d, payouts: p ? rows(p) : [], statements: m ? rows(m) : [], freeUntil: (v?.commission_free_until as string) || null };
}
const Pair = ({ k, v }: { k: string; v: string }) => <div className="wr"><span>{k}</span><b>{v}</b></div>;
const WAYS = ["bank", "click", "payme", "cash", "other"] as const;

export function EarningsPage() {
  const { g, uid, lang, say } = useDesk();
  const { busy, run } = useBusy();
  const q = useQuery({ queryKey: ["guide-payouts", uid], queryFn: loadPayouts });
  const pay = q.data, d = pay?.details, kpi = pay?.kpi;
  const [all, setAll] = useState(false), [pop, setPop] = useState<"" | "way" | "ask" | "code" | "tg">("");
  const [way, setWay] = useState<string>("bank"), [f, setF] = useState<Record<string, string>>({}), [sum, setSum] = useState(""), [code, setCode] = useState(""), [link, setLink] = useState("");
  const next = useRef<{ id: string; go: (token: string) => Promise<boolean | void> } | null>(null);
  useEffect(() => { if (d?.method) setWay(d.method); }, [d?.method]);
  const month = recent(g), done = all ? passed(g) : month;
  const base = month.reduce((a, b) => a + bookingMoney(b).tour, 0), fee = month.reduce((a, b) => a + bookingMoney(b).commission, 0);
  const free = !!pay?.freeUntil && Date.parse(pay.freeUntil) > Date.now();
  const rate = base ? Math.round((fee / base) * 100) : free ? 0 : pay?.rate == null ? null : Math.round(pay.rate * (pay.rate <= 1 ? 100 : 1));

  /** Every change of money is confirmed with a code from Telegram. */
  const confirm = async (purpose: string, go: (token: string) => Promise<boolean | void>) => {
    const r = await hook("payout-step-up/start", { purpose });
    if (r.status === 409) {
      const l = await hook("telegram-link-code");
      if (!l.json?.start_param) return false;
      setLink(`https://t.me/hamrohbookingbot?start=${l.json.start_param}`); setPop("tg"); return;
    }
    if (r.status === 429) { toast.error(say("codeMany")); return; }
    if (!r.json?.challenge_id) return false;
    next.current = { id: r.json.challenge_id, go }; setCode(""); setPop("code"); return;
  };
  const verify = () => run("code", async () => {
    const n = next.current!, r = await hook("payout-step-up/verify", { challenge_id: n.id, code });
    if (r.status === 429) { toast.error(say("codeMany")); return; }
    if (!r.json?.step_up_token) { toast.error(say("badCode")); return; }
    const ok = await n.go(r.json.step_up_token);
    if (ok !== false) { setPop(""); void q.refetch(); }
    return ok;
  });
  const saveWay = () => run("way", async () => {
    const card = (f.card || "").replace(/\D/g, ""), phone = `+${(f.phone || "").replace(/\D/g, "")}`, wallet = way === "click" || way === "payme";
    const v = way === "bank" ? { card_number: card, bank_name: (f.bank || "").trim(), holder_name: (f.holder || "").trim() } : wallet ? { phone } : way === "other" ? { note: (f.note || "").trim() } : {};
    if ((way === "bank" && (card.length !== 16 || !f.bank?.trim() || !f.holder?.trim())) || (wallet && !/^\+998\d{9}$/.test(phone)) || (way === "other" && !f.note?.trim())) { toast.error(say("badPay")); return; }
    return confirm("update_payout_details", async (token) => { const r = await hook("update-payout-details", { method: way, details: v, step_up_token: token }); if (r.status >= 400 || r.json?.error) return false; setF({}); toast.success(say("saved")); return; });
  });
  const ask = () => run("ask", () => {
    const n = Number(sum.replace(/\D/g, ""));
    return confirm("request_payout", async (token) => {
      const { json: j } = await hook("request-payout", { ...(n > 0 && { amount: n }), step_up_token: token });
      if (j?.ok) { setSum(""); toast.success(say("sent")); return; }
      const why: Record<string, string> = { PayoutAlreadyPending: say("payWait"), PayoutDetailsMissing: say("payFirst"), NothingToPayout: say("payNone"), AmountExceedsPending: say("payMuch", { s: money(Number(j?.pending) || 0, lang) }), BelowMinimum: say("payMin", { s: money(Number(j?.min) || 0, lang) }) };
      if (!why[j?.error]) return false;
      toast.error(why[j.error]); return;
    });
  });
  const report = (kind: string, period: string) => {
    // Opened before the answer comes, so the browser does not block the new tab.
    const tab = window.open("", "_blank");
    void run(kind, async () => { const r = await hook("my-report-url", { kind, period, format: "pdf" }).catch(() => null); if (!r?.json?.url || r.status >= 400) { tab?.close(); return false; } if (tab) { tab.opener = null; tab.location.href = r.json.url; } else window.location.href = r.json.url; return; });
  };
  const m = d?.details_masked || {}, where = d?.method ? [say(`p_${d.method}` as GuideWord), m.card_number || m.phone || m.note].filter(Boolean).join(", ") : say("payFirst");
  const wait = Number(kpi?.pendingPayout) || 0, was = Number(kpi?.paidOut) || 0, now = todayIso();
  const last = new Date(Date.UTC(+now.slice(0, 4), +now.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const field = (k: string, label: string, hint?: string, more?: Record<string, unknown>) => <label>{label}<input autoComplete="off" value={f[k] || ""} placeholder={hint} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...more} /></label>;
  const back = <button type="button" className="bt s" onClick={() => setPop("")}>{say("back")}</button>;

  if (pop === "way") return <Narrow>
    <h2>{say("payHow")}</h2>
    <Chips label={say("payHow")}>{WAYS.map((k) => <Chip key={k} on={way === k} onClick={() => setWay(k)}>{say(`p_${k}`)}</Chip>)}</Chips>
    {way === "bank" ? <>{field("card", say("cardNo"), m.card_number || "8600 1234 5678 9012", { inputMode: "numeric", maxLength: 19 })}{field("bank", say("bank"), m.bank_name, { maxLength: 80 })}{field("holder", say("holder"), m.holder_name, { maxLength: 80 })}</> : null}
    {way === "click" || way === "payme" ? field("phone", say("phone"), m.phone || "+998 90 123 45 67", { type: "tel", maxLength: 20 }) : null}
    {way === "other" ? <label>{say("payNote")}<textarea rows={3} maxLength={300} value={f.note || ""} onChange={(e) => setF({ ...f, note: e.target.value })} /></label> : null}
    <button type="button" className="bt" disabled={!!busy} onClick={() => void saveWay()}>{say("save")}</button>{back}
  </Narrow>;
  if (pop === "ask") return <Narrow><h2>{say("payAsk")}</h2><p>{say("payMuch", { s: money(wait, lang) })}</p><label>{say("paySum")}<input inputMode="numeric" maxLength={12} autoComplete="off" value={sum ? digits(Number(sum), lang) : ""} onChange={(e) => setSum(e.target.value.replace(/\D/g, ""))} /></label><button type="button" className="bt" disabled={!!busy} onClick={() => void ask()}>{say("go")}</button>{back}</Narrow>;
  if (pop === "tg") return <Narrow><h2>{say("tgNeed")}</h2><p>{say("tgHow")}</p><a className="bt" href={link} target="_blank" rel="noopener noreferrer" onClick={() => setPop("")}>{say("tgOpen")}</a>{back}</Narrow>;
  if (pop === "code") return <Narrow><h2>{say("codeSent")}</h2><label>{say("code6")}<input inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></label><button type="button" className="bt" disabled={code.length !== 6 || !!busy} onClick={() => void verify()}>{say("go")}</button>{back}</Narrow>;

  const line = (key: string, a: string, b: string, c: string, end?: ReactNode) => <div className="g_e" key={key}><b>{a}</b><span><b>{b}</b><small>{c}</small></span>{end}</div>;
  const pdf = (kind: string, period: string, title: string, sub: string) => <button type="button" className="g_e" disabled={!!busy} onClick={() => report(kind, period)}><b>PDF</b><span><b>{title}</b><small>{sub}</small></span><Icon n="go" /></button>;
  return (
    <div className="scr"><div className="in c2">
      <small className="kk">{say("days30")}</small><h2>{money(earned(month), lang)}</h2>
      <div className="cL">
        <Pair k={say("k_tours")} v={String(month.length)} /><Pair k={say("k_guests")} v={String(month.reduce((a, b) => a + people(b), 0))} />
        {rate === null ? null : <Pair k={say("k_fee")} v={`${rate}%`} />}
        {free ? <p className="nt">{say("feeFree")}</p> : null}
        {kpi || d ? <h3>{say("payouts")}</h3> : null}
        {kpi ? <><Pair k={say("toPay")} v={money(wait, lang)} />{was ? <Pair k={say("paid")} v={money(was, lang)} /> : null}</> : null}
        {d ? <>
          <div className="wr"><span>{say("payHow")}<small>{where}</small></span><button type="button" className="nB" onClick={() => setPop("way")}>{say(d.method ? "change" : "payAdd")}</button></div>
          {d.has_pending_request ? <p className="nt">{say("payWait")}</p> : wait > 0 && d.method ? <button type="button" className="bt" onClick={() => setPop("ask")}>{say("payAsk")}</button> : null}
        </> : null}
        {pay?.payouts.length ? <div className="g_x">{pay.payouts.map((p) => line(p.id, shortDate((p.paid_at || p.scheduled_at || p.created_at || now).slice(0, 10), lang), money(Number(p.amount) || 0, lang), [say(`st_${p.status}` as GuideWord), p.method ? say(`p_${p.method}` as GuideWord) : ""].filter(Boolean).join(", ")))}</div> : null}
        {pay?.statements.length ? <div className="g_x">{pay.statements.map((s) => line(s.id, `${String(s.period_month).padStart(2, "0")}.${String(s.period_year).slice(2)}`, money(Math.abs(Number(s.net_amount) || 0), lang), say(s.direction === "invoice" ? "youOwe" : "weOwe")))}</div> : null}
      </div>
      <div className="cR">
        {done.length ? <><h3>{say("byTour")}</h3><div className="g_x">{done.map((b) => <GoLink key={b.id} className="g_e" to={{ view: "bookings", id: b.id }}><b>{shortDate(b.date, lang)}</b><span><b>{nameOf(b, lang)}</b><small>{whoOf(b, lang)}</small></span><b>{digits(earned([b]), lang)}</b></GoLink>)}</div></> : null}
        {!all && passed(g).length > month.length ? <button type="button" className="nB" onClick={() => setAll(true)}>{say("allTours")}</button> : null}
        {kpi ? <><h3>{say("reports")}</h3><div className="g_x">{pdf("monthly", last, say("repMonth"), `${MONTHS[lang][+last.slice(5) - 1]} ${last.slice(0, 4)}`)}{pdf("annual", now.slice(0, 4), say("repYear"), now.slice(0, 4))}{pdf("tax", now.slice(0, 4), say("repTax"), now.slice(0, 4))}</div></> : null}
      </div>
    </div></div>
  );
}

/* ---------- tips ---------- */
const WHEN = ["w_m", "w_d", "w_e", "w_a"] as const;
const far = (a: Any, lat: number, lng: number) => (a.lat - lat) ** 2 + ((a.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;

/** A guide's tip is sent from the place itself and goes to the team for a check. */
export function TipsPage() {
  const { g, uid, say, cities } = useDesk();
  const { busy, run } = useBusy();
  const [at, setAt] = useState<{ lat: number; lng: number } | null>(null);
  const [name, setName] = useState(""), [text, setText] = useState(""), [when, setWhen] = useState<GuideWord | "">(""), [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const mark = () => run("geo", () => new Promise<void>((done) => {
    if (!navigator.geolocation) { toast.error(say("tipNoGeo")); done(); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => { if (coords.accuracy > 60) toast.error(say("tipFar")); else setAt({ lat: coords.latitude, lng: coords.longitude }); done(); }, () => { toast.error(say("tipNoGeo")); done(); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }));
  const send = () => run("send", async () => {
    const p = at!, city = cities.filter((c) => c.lat != null && c.lng != null).sort((a, b) => far(a, p.lat, p.lng) - far(b, p.lat, p.lng))[0] ?? cities.find((c) => c.id === g.guide?.city_id);
    const path = photo ? await put("place-suggestions", `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`, photo.blob) : null;
    const { error } = await supabase.from("place_suggestions").insert({
      submitted_by: uid, guide_id: g.guide?.id || null, source: "guide", name: maskContacts(name.trim()), city_id: city?.id || null, city_name: city?.name || "", category: "other",
      description: maskContacts([when && when !== "w_a" ? `${say(when)}.` : "", text.trim()].filter(Boolean).join(" ")), photo_url: path, lat: p.lat, lng: p.lng,
    });
    if (error) { if (path) await supabase.storage.from("place-suggestions").remove([path]); return false; }
    setAt(null); setName(""); setText(""); setWhen(""); setPhoto(null);
    toast.success(`${say("sent")}. ${say("review")}`);
    await loadGuide(); return;
  });
  const status = (s: string) => say(s === "approved" ? "tipSeen" : s === "rejected" ? "tipHid" : "review");
  return (
    <div className="scr"><div className="in c2">
      <h2>{say("tipAsk")}</h2>
      <div className="cL">
        <p className="ld">{say("tipText")}</p>
        {!at ? <div className="gp_"><i><Icon n="pin" /></i><b>{say("tipHere")}</b><p>{say("tipWhy")}</p><button type="button" className="bt" disabled={busy === "geo"} onClick={() => void mark()}><Icon n="pin" />{say(busy === "geo" ? "tipFind" : "tipMark")}</button></div> : (
          <form className="fm" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <p className="gpt_" role="status"><Icon n="ok" /><b>{say("tipPoint")}</b><button type="button" disabled={busy === "geo"} onClick={() => void mark()}>{say("tipAgain")}</button></p>
            <label>{say("tipPlace")}<input required minLength={2} maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>{say("tipYour")}<textarea required minLength={2} maxLength={140} rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>
            <small>{say("tipWhen")}</small><Chips label={say("tipWhen")}>{WHEN.map((k) => <Chip key={k} on={when === k} onClick={() => setWhen(when === k ? "" : k)}>{say(k)}</Chip>)}</Chips>
            {photo ? <img className="gph_" src={photo.url} alt="" /> : null}
            <PhotoButton title={say(photo ? "otherPhoto" : "addPhoto")} onPick={(blob) => setPhoto({ blob, url: URL.createObjectURL(blob) })} />
            <button className="bt" disabled={!!busy || name.trim().length < 2 || text.trim().length < 2}>{say("send")}</button>
          </form>
        )}
      </div>
      <div className="cR">{g.tips.length ? <><h3>{say("myTips")}</h3><div className="g_x">{g.tips.map((x) => <div className="g_e g_z" key={x.id}>{x.photo ? <img src={x.photo} alt="" loading="lazy" /> : <i><Icon n="pin" /></i>}<span><b>{x.name}</b><small className={x.status === "approved" ? undefined : "bwt"}>{status(x.status)}</small></span></div>)}</div></> : null}</div>
    </div></div>
  );
}

/* ---------- reviews ---------- */
export function ReviewsPage() {
  const { g, say } = useDesk();
  const { w } = useWords();
  const { busy, run } = useBusy();
  const [open, setOpen] = useState(""), [text, setText] = useState("");
  const q = useQuery({
    queryKey: ["guide-reviews", g.guide?.id], enabled: !!g.guide?.id,
    queryFn: async () => { const { data, error } = await supabase.from("reviews").select("id,booking_id,rating,comment,created_at,guide_reply").eq("guide_id", g.guide.id).order("created_at", { ascending: false }).limit(200); if (error) throw error; return data as Any[]; },
  });
  const save = (r: Any) => run(r.id, async () => {
    const reply = maskContacts(text.trim()) || null;
    const { data, error } = await supabase.from("reviews").update({ guide_reply: reply, guide_reply_at: reply && new Date().toISOString() }).eq("id", r.id).select("id");
    if (error || !data?.length) return false;
    await q.refetch(); setOpen(""); return;
  });
  return (
    <div className="scr"><div className="in c1">
      <h2>{say("rev")}</h2>
      {q.isError ? <p className="nt" role="alert">{w("loadError")}</p> : q.data && !q.data.length ? <div className="tr0"><Obj n="zvezda" /><p>{say("noRev")}</p></div> : null}
      <div className="g_x">{(q.data ?? []).map((r) => {
        const b = g.bookings.find((x) => x.id === r.booking_id);
        return (
          <div className="g_k" key={r.id}>
            {b ? <b>{guestName(b)}</b> : null}<i role="img" aria-label={`${r.rating}/5`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= r.rating ? undefined : "off"}><Icon n="star" /></span>)}</i>
            {r.comment ? <p>{maskContacts(r.comment)}</p> : null}
            {open === r.id ? <form className="fm" onSubmit={(e) => { e.preventDefault(); void save(r); }}><label>{say("myReply")}<textarea rows={3} maxLength={1000} autoFocus value={text} onChange={(e) => setText(e.target.value)} /></label><div className="two"><button type="button" className="bt s" onClick={() => setOpen("")}>{say("back")}</button><button className="bt" disabled={busy === r.id || (!text.trim() && !r.guide_reply)}>{say("save")}</button></div></form>
              : <button type="button" className="grp_" onClick={() => { setText(r.guide_reply || ""); setOpen(r.id); }}>{r.guide_reply ? <><small>{say("myReply")}</small>{r.guide_reply}</> : say("reply")}</button>}
          </div>
        );
      })}</div>
    </div></div>
  );
}
