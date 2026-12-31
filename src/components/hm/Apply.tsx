import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { addMyCertificate, getMyApplication, getMyCertificateState, updateMyApplication } from "@/lib/admin-desk.functions";
import { readApplication } from "@/lib/guide-application.functions";
import { markInvitationRegistered } from "@/lib/guide-invitations.functions";
import type { Lang } from "@/lib/i18n";
import { assessLanguageTest } from "@/lib/language-test.functions";
import { notifyAdminsOfGuideApplication } from "@/lib/newsletter.functions";
import { badUpload } from "@/lib/upload-check";
import { cap, categoryName, cityName, Icon, languageName, type IconName, learn } from "./base";
import { CabContext, CabLink } from "./cab";
import type { Room } from "./Cabinet";
import { Mic } from "./dictate";
import { base64 } from "./guide-files";
import { useInfoWords, type InfoWord } from "./info-words";
import "./hm-guide.css";

type Test = { level: string; transcript: string; feedback: string; skipped?: boolean };
type Draft = { say: string; name: string; phone: string; about: string; years: number; cities: string[]; topics: string[]; langs: string[]; tests: Record<string, Test> };
type Files = { photo?: File; id?: File; paper?: File; voices: Record<string, string> };
const EMPTY: Draft = { say: "", name: "", phone: "", about: "", years: 0, cities: [], topics: [], langs: [], tests: {} };
const NO_TEST: Test = { level: "N/A", transcript: "", feedback: "", skipped: true };
const keyOf = (uid: string) => `hm-guide-application-${uid}`;
// Files stay while the site is open, the texts are also kept in the browser.
const kept: Record<string, Files> = {};
const INVITE = "hm-guide-invite";
type Invite = { token: string; name: string; city: string };
const invite = (): Invite | null => { try { return JSON.parse(localStorage.getItem(INVITE) ?? "null") as Invite | null; } catch { return null; } };
/** The link from an invitation: remembered until the application is sent, also through signing in. */
export function keepInvite() {
  const q = new URLSearchParams(window.location.search), token = q.get("invite");
  if (token) try { localStorage.setItem(INVITE, JSON.stringify({ token, name: q.get("name") ?? "", city: q.get("city") ?? "" })); } catch { /* private mode */ }
}
const read = (uid: string): Draft | null => { try { const x = localStorage.getItem(keyOf(uid)); return x ? { ...EMPTY, ...(JSON.parse(x) as Partial<Draft>) } : null; } catch { return null; } };
const started = (d: Draft | null) => !!d && !!(d.say || d.phone || d.about || d.langs.length || d.topics.length);

const useWaiting = (uid: string) => {
  const load = useServerFn(getMyCertificateState);
  return useQuery({ queryKey: ["my-certificate", uid], enabled: !!uid, queryFn: () => load() });
};
const years = (n: number, lang: Lang, t: ReturnType<typeof useInfoWords>["t"], whole?: boolean) => {
  const f = lang === "ru" ? (n % 10 === 1 && n % 100 !== 11 ? "год" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "года" : "лет") : n === 1 ? "год" : "лет";
  return t(`${whole ? "Опыт ¤ " : "¤ "}${f}` as InfoWord, n);
};
async function store(file: File) {
  const key = `applications/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80)}`, box = supabase.storage.from("guide-application-photos");
  const { error } = await box.upload(key, file, { contentType: file.type, cacheControl: "3600" });
  if (error) throw error;
  return key;
}
const upload = async (file: File) => supabase.storage.from("guide-application-photos").getPublicUrl(await store(file)).data.publicUrl;

const PROMISES: [IconName, InfoWord][] = [["cal", "Дни и время туров выбираете вы"], ["usr", "Документ"], ["shd", "Сертификат гида"], ["img", "Фото"]];
export function BecomePage({ uid }: { uid: string }) {
  const { t } = useInfoWords();
  const wait = useWaiting(uid);
  const [begun, setBegun] = useState(false);
  useEffect(() => { keepInvite(); setBegun(!!uid && started(read(uid))); }, [uid]);
  return (
    <div className="scr"><div className="in">
      <h2>{t("Стать гидом")}</h2>
      <div className="uG"><b>0%</b><small>{t("комиссии первые 3 месяца, затем 15%")}</small></div>
      {PROMISES.map(([icon, text]) => <p className="uI" key={text}><i><Icon n={icon} /></i>{t(text)}</p>)}
      <CabLink className="bt" to={{ page: "be", b: "form" }}>{t(wait.data?.pending ? "Заявка на проверке" : begun ? "Продолжить заявку" : "Подать заявку")}</CabLink>
    </div></div>
  );
}

/** Opened from the letter that asks for a certificate: adds the file to the application already sent. */
export function PaperPage({ uid }: { uid: string }) {
  const { lang, t } = useInfoWords();
  const wait = useWaiting(uid), add = useServerFn(addMyCertificate);
  const [busy, setBusy] = useState(false);
  const send = async (file?: File) => {
    if (!file) return;
    const bad = badUpload(file, lang, true);
    if (bad) { toast.error(bad); return; }
    setBusy(true);
    try {
      const path = `applications/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase() ?? "jpg"}`;
      const { error } = await supabase.storage.from("guide-application-photos").upload(path, file, { contentType: file.type || undefined });
      if (error) throw error;
      await add({ data: { path } });
      await wait.refetch();
    } catch { toast.error(t("Не получилось. Попробуйте ещё раз.")); }
    setBusy(false);
  };
  return (
    <div className="scr"><div className="in">
      <h2>{t("Сертификат гида")}</h2>
      {wait.isError ? <p className="nt" role="alert">{t("Не получилось. Попробуйте ещё раз.")}</p> : !wait.data ? null : !wait.data.pending ? <CabLink className="bt" to={{ page: "be", b: "form" }} replace>{t("Подать заявку")}</CabLink> : (
        <>
          {wait.data.sent ? <p className="nt" role="status">{t("Документ добавлен")}</p> : null}
          <label className="bt s g_ph"><Icon n="cam" /><span>{t(busy ? "Отправляем…" : wait.data.sent ? "Заменить" : "Фото или PDF")}</span><input type="file" accept="image/*,application/pdf" className="vh" disabled={busy} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} /></label>
          <p className="nt">{t("Номер и срок должны читаться")}</p>
        </>
      )}
    </div></div>
  );
}

const HINTS: [InfoWord, RegExp][] = [
  ["Имя", /зовут|^я [А-ЯЁ]|name is|I am |I'm |ismim|men /i], ["Город", /ташкент|самарканд|бухар|хив|tashkent|toshkent|samar[qk]and|bu[kx]h?[ao]r|[xk]h?iva/i],
  ["Языки", /русск|английск|немецк|французск|испанск|итальянск|китайск|японск|корейск|узбекск|english|russian|german|french|spanish|italian|chinese|japanese|korean|uzbek|ingliz|rus|nemis|o['ʻ‘’]?zbek|özbek/i],
  ["Опыт", /(\d+|один|два|три|четыре|пять|шесть|семь|восемь|девять|десять|two|three|four|five|six|seven|eight|nine|ten)\s*(год|лет|year|yil)/i], ["Темы", /истор|архитект|медресе|мечет|еда|еду|плов|базар|рем[её]с|керамик|природ|гор[ыау]|город|histor|food|bazaar|craft|nature|mountain|city|tarix|taom|bozor|hunar|tabiat|tog/i],
];
const SECTIONS: ["a" | "b" | "c", InfoWord, IconName][] = [["a", "О вас", "usr"], ["b", "Города и языки", "pin"], ["c", "Документы", "shd"]];

/** The application: a story in one's own words, the assistant puts it into the fields, the person checks. */
export function ApplyPage({ uid, data }: Room) {
  const wait = useWaiting(uid);
  if (wait.isPending) return null;
  return wait.data?.pending ? <Sent /> : <ApplyForm uid={uid} email={data.user?.email ?? ""} full={String(data.user?.user_metadata?.full_name ?? data.user?.user_metadata?.name ?? "")} />;
}

function Sent() {
  const { t } = useInfoWords();
  const steps: [InfoWord, InfoWord][] = [["Заявка у нас", "Ответ придёт на почту"], ["Проверка", "Документы, сертификат и языки"], ["Экран гида открыт", "Добавите первый тур и свободные дни"], ["Пробный тур", "Договоримся о дне. После него вас увидят туристы"]];
  return (
    <div className="scr"><div className="in">
      <small className="kk">{t("Заявка гида")}</small><h2>{t("На проверке")}</h2>
      <CabLink className="bt s" to={{ page: "be", b: "edit" }}><Icon n="edit" />{t("Изменить")}</CabLink>
      <ol className="rz_s">{steps.map(([a, b], i) => <li key={a} className={i ? undefined : "on"}><b>{t(a)}</b><small>{t(b)}</small></li>)}</ol>
    </div></div>
  );
}

type Old = NonNullable<Awaited<ReturnType<typeof getMyApplication>>>;
/** The application already sent, open for corrections while nobody has decided on it. */
export function EditPage({ uid, data }: Room) {
  const { t } = useInfoWords();
  const load = useServerFn(getMyApplication);
  const old = useQuery({ queryKey: ["my-application", uid], enabled: !!uid, gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, queryFn: () => load() });
  if (old.isError) return <div className="scr"><div className="in"><p className="nt" role="alert">{t("Не получилось. Попробуйте ещё раз.")}</p></div></div>;
  if (old.isPending) return null;
  return old.data ? <ApplyForm uid={uid} email={data.user?.email ?? ""} full="" old={old.data} /> : <ApplyPage {...({ uid, data } as Room)} />;
}
const draftOf = (o: Old): Draft => ({ ...EMPTY, name: o.name, phone: o.phone, about: o.about, years: o.years, cities: o.cities, topics: o.topics, langs: o.langs, tests: Object.fromEntries(o.langs.map((l) => [l, o.tests.find((x) => x.language === l) ?? NO_TEST])) });

function ApplyForm({ uid, email, full, old }: { uid: string; email: string; full: string; old?: Old }) {
  const cab = useContext(CabContext), change = useServerFn(updateMyApplication);
  const { lang, t } = useInfoWords();
  const client = useQueryClient();
  const fill = useServerFn(readApplication), assess = useServerFn(assessLanguageTest), tell = useServerFn(notifyAdminsOfGuideApplication), came = useServerFn(markInvitationRegistered);
  const [d, setD] = useState<Draft>(() => old ? draftOf(old) : read(uid) ?? { ...EMPTY, name: invite()?.name || full });
  const [files, setF] = useState<Files>(() => (old ? undefined : kept[uid]) ?? { voices: {} });
  const [op, setOp] = useState<"" | "a" | "b" | "c">(""), [filled, setFilled] = useState(false), [again, setAgain] = useState(false), [busy, setBusy] = useState<"" | "ai" | "send">("");
  const [rec, setRec] = useState<{ l: string; left: number } | null>(null), [checking, setChecking] = useState("");
  const recorder = useRef<MediaRecorder | null>(null), sound = useRef<HTMLAudioElement | null>(null), rows = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null);
  const up = (x: Partial<Draft>) => setD((p) => ({ ...p, ...x }));
  const keep = (f: Files) => { if (!old) kept[uid] = f; return f; };
  const setFiles = (x: Partial<Files>) => setF((p) => keep({ ...p, ...x }));
  useEffect(() => { if (!old) try { localStorage.setItem(keyOf(uid), JSON.stringify(d)); } catch { /* private mode */ } }, [d, uid, old]);
  useEffect(() => () => { const m = recorder.current; if (m) { m.onstop = null; m.stop(); m.stream.getTracks().forEach((x) => x.stop()); } sound.current?.pause(); }, []);

  const lists = useQuery({
    queryKey: ["application-lists"], staleTime: 3600000,
    queryFn: async () => {
      const [a, b, c] = await Promise.all([supabase.from("cities").select("id,slug,name,name_i18n").order("sort_order"), supabase.from("categories").select("id,slug,name,name_i18n").order("sort_order"), supabase.from("languages").select("name").eq("is_active", true).order("sort_order")]);
      if (a.error || b.error || c.error) throw a.error ?? b.error ?? c.error;
      return { cities: learn("city", a.data), topics: learn("category", b.data), langs: c.data.map((x) => x.name) };
    },
  });
  const cities = lists.data?.cities ?? [], topics = lists.data?.topics ?? [], langs = lists.data?.langs ?? [];
  useEffect(() => { const c = old ? "" : invite()?.city?.toLowerCase(), hit = c && cities.find((x) => x.name.toLowerCase() === c || x.slug === c); if (hit) setD((p) => (p.cities.length ? p : { ...p, cities: [hit.id] })); }, [cities, old]);

  const [fresh, setPhoto] = useState(""), photo = fresh || old?.photo || "";
  const [idPic, setIdPic] = useState(""), [paperPic, setPaperPic] = useState("");
  useEffect(() => { const u = [files.photo, files.id, files.paper].map((f) => (f && f.type !== "application/pdf" ? URL.createObjectURL(f) : "")); setPhoto(u[0]!); setIdPic(u[1]!); setPaperPic(u[2]!); return () => u.forEach((x) => x && URL.revokeObjectURL(x)); }, [files.photo, files.id, files.paper]);

  const cityList = cities.filter((c) => d.cities.includes(c.id)).map((c) => cityName(c.slug, c.name, lang)).join(", ");
  const langList = cap(d.langs.map((l) => languageName(l, lang)).join(", "));
  // «запись на русском» needs the case only in Russian.
  const inLang = (l: string) => { const n = languageName(l, lang); return lang === "ru" ? n.replace(/ий$/, "ом") : n; };
  const miss = {
    a: [!files.photo && !old?.hasPhoto && t("фото"), d.name.trim().length < 2 && t("имя"), d.phone.replace(/\D/g, "").length < 9 && t("телефон"), d.about.trim().length < 20 && t("о себе")].filter(Boolean) as string[],
    b: [!d.cities.length && t("город"), !d.topics.length && t("темы"), !d.langs.length && t("язык"), ...d.langs.filter((l) => !d.tests[l]).map((l) => t("запись на ¤", inLang(l)))].filter(Boolean) as string[],
    c: [!files.id && !old?.id && t("паспорт или ID-карта"), !files.paper && !old?.paper && t("сертификат гида")].filter(Boolean) as string[],
  };
  const all = [...miss.a, ...miss.b, ...miss.c];
  const sum = (k: "a" | "b" | "c") => miss[k].length ? <small className="bwt">{t("Нужно: ¤", miss[k].join(", "))}</small> : <small>{k === "a" ? `${d.name.trim()}${d.years ? `, ${years(d.years, lang, t)}` : ""}` : k === "b" ? `${cityList}. ${langList}` : t("Два документа готовы")}</small>;

  const ai = async (e: FormEvent) => {
    e.preventDefault();
    if (d.say.trim().length < 10) { toast(t("Расскажите чуть подробнее")); return; }
    setBusy("ai");
    try {
      const x = await fill({ data: { text: d.say.trim(), cities: cities.map((c) => c.slug), topics: topics.map((c) => c.slug), languages: langs } });
      const next: Partial<Draft> = {};
      if (x.name) next.name = x.name;
      if (x.cities.length) next.cities = cities.filter((c) => x.cities.includes(c.slug)).map((c) => c.id);
      if (x.topics.length) next.topics = topics.filter((c) => x.topics.includes(c.slug)).map((c) => c.id).slice(0, 3);
      if (x.languages.length) next.langs = x.languages;
      if (x.years) next.years = x.years;
      if (x.about) next.about = x.about;
      const n = Object.keys(next).length;
      if (!n) toast(t("Добавьте имя, город или языки"));
      else { up(next); setFilled(true); setAgain(false); setOp("a"); toast(t("Заполнено полей: ¤. Проверьте", n)); setTimeout(() => card.current?.scrollIntoView({ block: "start" }), 60); }
    } catch { toast.error(t("Не получилось. Попробуйте ещё раз.")); }
    setBusy("");
  };
  const pick = (k: "photo" | "id" | "paper", f?: File) => {
    if (!f) return;
    const bad = badUpload(f, lang, k === "paper");
    if (bad) { toast.error(bad); return; }
    setFiles({ [k]: f }); toast(t(k === "photo" ? "Фото на карточке" : "Документ добавлен"));
  };
  const flip = (k: "cities" | "topics" | "langs", x: string) => {
    const has = d[k].includes(x);
    if (k === "topics" && !has && d.topics.length > 2) { toast(t("Не больше трёх тем")); return; }
    if (k === "langs" && has && rec?.l === x) recorder.current?.stop();
    up({ [k]: has ? d[k].filter((y) => y !== x) : [...d[k], x] });
  };
  const play = (l: string) => { if (sound.current) { sound.current.pause(); sound.current = null; return; } const a = (sound.current = new Audio(files.voices[l])); a.onended = () => { sound.current = null; }; void a.play().catch(() => { sound.current = null; }); };
  const record = async (l: string) => {
    if (recorder.current) { recorder.current.stop(); return; }
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast.error(t("Микрофон закрыт в настройках")); return; }
    const m = (recorder.current = new MediaRecorder(stream)), parts: Blob[] = [], from = Date.now();
    setRec({ l, left: 30 });
    const tick = setInterval(() => { const left = 30 - Math.floor((Date.now() - from) / 1000); setRec({ l, left: Math.max(0, left) }); if (left <= 0 && m.state === "recording") m.stop(); }, 500);
    const off = () => { clearInterval(tick); stream.getTracks().forEach((x) => x.stop()); recorder.current = null; };
    m.ondataavailable = (e) => parts.push(e.data);
    m.onstop = async () => {
      off(); setRec(null);
      if (Date.now() - from < 2000) { toast(t("Слишком коротко, скажите ещё раз")); return; }
      const type = (m.mimeType || "audio/webm").split(";")[0]!, blob = new Blob(parts, { type });
      setChecking(l);
      let test: Test = NO_TEST;
      // The interview checks the language again, so a busy assistant must not stop the application.
      try { test = await assess({ data: { language: l, audio_base64: await base64(blob), mime_type: type } }); } catch { /* checked by hand */ }
      if ("heard" in test && !test.heard) { setChecking(""); toast(t("Не услышали речь, запишите ещё раз")); return; }
      setF((p) => keep({ ...p, voices: { ...p.voices, [l]: URL.createObjectURL(blob) } }));
      setD((p) => ({ ...p, tests: { ...p.tests, [l]: test } }));
      setChecking(""); toast(t("Запись готова"));
    };
    m.start();
  };
  const nextOpen = (e: FormEvent) => { e.preventDefault(); const i = SECTIONS.findIndex((x) => x[0] === op); setOp(SECTIONS.slice(i + 1).find((x) => miss[x[0]].length)?.[0] ?? ""); };
  const send = async () => {
    const k = (["a", "b", "c"] as const).find((x) => miss[x].length);
    if (k) { setOp(k); toast(t("Осталось: ¤", miss[k].join(", "))); setTimeout(() => rows.current?.querySelector(".on")?.scrollIntoView({ block: "start" }), 60); return; }
    setBusy("send");
    try {
      if (old) {
        const [portrait, id, paper] = await Promise.all([files.photo, files.id, files.paper].map((f) => (f ? store(f) : undefined)));
        await change({ data: { name: d.name, phone: d.phone, about: d.about, years: d.years, cities: d.cities, topics: d.topics, langs: d.langs, tests: d.langs.map((l) => ({ language: l, ...(d.tests[l] ?? NO_TEST) })), portrait, id, paper } });
        void client.invalidateQueries({ queryKey: ["my-certificate", uid] });
        toast(t("Сохранено"));
        if (cab) cab.open({ page: "be", b: "form" }, true); else window.location.replace("/become-a-guide?form=1");
        return;
      }
      const [portrait_url, id_document_url, certificate_url] = await Promise.all([upload(files.photo!), upload(files.id!), upload(files.paper!)]);
      const id = crypto.randomUUID(), picked = cities.filter((c) => d.cities.includes(c.id)), about = topics.filter((c) => d.topics.includes(c.id));
      const { error } = await supabase.from("guide_applications").insert({
        id, user_id: uid, full_name: d.name.trim(), email, phone: d.phone.trim(), telegram: "", city: picked[0]!.name, city_ids: picked.map((c) => c.id), languages: d.langs,
        specialization: about.map((c) => c.name).join(", "), category_ids: about.map((c) => c.id), experience_years: d.years, about: d.about.trim(), portrait_url, id_document_url, certificate_url, photo_urls: [],
        has_transport: false, has_certificate: true, tax_id: null, language_tests: d.langs.map((l) => ({ language: l, ...(d.tests[l] ?? NO_TEST) })),
      });
      if (error) throw error;
      void tell({ data: { application_id: id } }).catch(() => {});
      const from = invite();
      if (from) void came({ data: { token: from.token, application_id: id } }).catch(() => {});
      try { localStorage.removeItem(keyOf(uid)); localStorage.removeItem(INVITE); } catch { /* private mode */ }
      delete kept[uid];
      toast(t("Заявка отправлена"));
      client.setQueryData(["my-certificate", uid], { pending: true, sent: true });
    } catch (e) { console.error("application failed", e); toast.error(t("Не получилось. Попробуйте ещё раз.")); setBusy(""); }
  };

  const chips = (k: "cities" | "topics" | "langs", list: [string, string][]) => <div className="chips">{list.map(([x, name]) => <button key={x} type="button" aria-pressed={d[k].includes(x)} onClick={() => flip(k, x)}>{cap(name)}</button>)}</div>;
  const doc = (k: "id" | "paper", title: InfoWord, pic: string) => {
    const f = files[k];
    return (
      <>
        <b className="rz_h">{t(title)}</b>
        {f ? <div className="mp_f">{pic ? <img src={pic} alt="" /> : <i>PDF</i>}<span>{f.name}</span></div> : old?.[k] ? <p className="nt">{t("Документ добавлен")}</p> : null}
        <label className="bt s g_ph"><Icon n="cam" /><span>{t(f || old?.[k] ? "Заменить" : k === "paper" ? "Фото или PDF" : "Сделать фото")}</span><input type="file" accept={`image/*${k === "paper" ? ",application/pdf" : ""}`} className="vh" onChange={(e) => { pick(k, e.target.files?.[0]); e.target.value = ""; }} /></label>
      </>
    );
  };
  const cut = d.about.trim().length > 90 ? `${d.about.trim().slice(0, 90).replace(/\s\S*$/, "")}…` : d.about.trim();
  return (
    <div className="scr"><div className="in">
      <h2>{t("Заявка гида")}</h2>
      {old ? null : <form className="nw_a" onSubmit={ai}>
        <label htmlFor="zsy">{t(filled ? "Помощник заполнил, проверьте ниже" : "Расскажите о себе своими словами")}</label>
        {filled && !again ? <button type="button" className="g_m" onClick={() => setAgain(true)}>{t("Рассказать иначе")}</button> : (
          <>
            <div className="nw_b">
              <textarea id="zsy" rows={5} maxLength={1000} placeholder={t("Например: меня зовут Тимур, 8 лет вожу туры по Бухаре на русском и английском, люблю ремёсла")} value={d.say} onChange={(e) => up({ say: e.target.value })} />
              <Mic className="nw_v" long text={() => d.say} set={(v) => up({ say: v.slice(0, 1000) })} disabled={!!busy} />
            </div>
            <div className="nw_h">{HINTS.map(([x, re]) => <span key={x} className={re.test(d.say) ? "on" : undefined}><Icon n="ok" />{t(x)}</span>)}</div>
            <button className="bt" disabled={!!busy}><Icon n="wand" />{t("Заполнить заявку")}</button>
          </>
        )}
      </form>}
      {d.name || photo || filled ? (
        <div className="nw_p" ref={card}><small className="pv_n">{t("Так увидят туристы")}</small>
          <div className="nw_c mp_h">
            {photo ? <img src={photo} alt="" /> : null}
            <div className="nw_t"><small>{t("Гид")}{cityList ? `, ${cityList}` : ""}</small><h3>{d.name.trim() || t("Ваше имя")}</h3>{cut ? <p className="mp_x">{cut}</p> : null}<p className="fx">{langList ? <span>{langList}</span> : null}{d.years ? <span>{years(d.years, lang, t, true)}</span> : null}</p></div>
          </div>
        </div>
      ) : null}
      <div className="nw_r" ref={rows}>{SECTIONS.map(([k, name, icon]) => (
        <section key={k} className={op === k ? "on" : undefined}>
          <button type="button" aria-expanded={op === k} onClick={() => setOp(op === k ? "" : k)}><i><Icon n={icon} /></i><span><b>{t(name)}</b><span>{sum(k)}</span></span><Icon n="dn" /></button>
          {op === k ? (
            <form className="fm" onSubmit={nextOpen}>
              {k === "a" ? (
                <>
                  <label className="bt s g_ph"><Icon n="cam" /><span>{t(photo ? "Другое фото" : "Ваше фото")}</span><input type="file" accept="image/*" className="vh" onChange={(e) => { pick("photo", e.target.files?.[0]); e.target.value = ""; }} /></label>
                  <label>{t("Имя")}<input maxLength={80} autoComplete="name" value={d.name} onChange={(e) => up({ name: e.target.value })} /></label>
                  <label>{t("Телефон")}<input type="tel" inputMode="tel" maxLength={20} autoComplete="tel" placeholder="+998" value={d.phone} onChange={(e) => up({ phone: e.target.value.replace(/[^\d+()\s-]/g, "") })} /></label>
                  <p className="nt">{t("Телефон видит только администратор")}</p>
                  <label>{t("О себе")}<textarea rows={5} maxLength={1000} value={d.about} onChange={(e) => up({ about: e.target.value })} /></label>
                  <div className="nw_s"><span>{t("Опыт")}</span><button type="button" aria-label={t("Опыт, меньше")} onClick={() => up({ years: Math.max(0, d.years - 1) })}>−</button><b>{d.years ? years(d.years, lang, t) : t("нет")}</b><button type="button" aria-label={t("Опыт, больше")} onClick={() => up({ years: Math.min(50, d.years + 1) })}>+</button></div>
                </>
              ) : k === "b" ? (
                <>
                  <small>{t("Где водите туры")}</small>{chips("cities", cities.map((c) => [c.id, cityName(c.slug, c.name, lang)]))}
                  <small>{t("О чём, до трёх тем")}</small>{chips("topics", topics.map((c) => [c.id, categoryName(c.slug, c.name, lang)]))}
                  <small>{t("Языки туров")}</small>{chips("langs", langs.map((l) => [l, languageName(l, lang)]))}
                  {d.langs.length ? (
                    <div className="mp_n"><b>{t("Короткая запись на каждом языке")}</b><small>{t("До 30 секунд: расскажите о любимом месте. Так мы проверяем язык")}</small>
                      {d.langs.map((l) => {
                        const on = rec?.l === l, had = !!d.tests[l], name = languageName(l, lang);
                        return <div className="rz_l" key={l}><span>{cap(name)}</span>
                          {files.voices[l] ? <button type="button" className="rz_p" aria-label={t("Послушать, ¤", name)} onClick={() => play(l)}><Icon n="pl" /></button> : null}
                          <button type="button" className={`rz_r ${on ? "rec" : ""}`} disabled={!!checking || (!!rec && !on)} onClick={() => void record(l)}><Icon n="mic" /><i>{checking === l ? t("Проверяем запись…") : on ? t("Стоп, ¤ с", rec!.left) : t(had ? "Заново" : "Записать")}</i></button></div>;
                      })}</div>
                  ) : null}
                </>
              ) : (
                <>
                  {doc("id", "Паспорт или ID-карта", idPic)}<p className="nt">{t("Разворот с фото, без бликов. Видит только администратор")}</p>
                  {doc("paper", "Сертификат гида", paperPic)}<p className="nt">{t("Номер и срок должны читаться")}</p>
                </>
              )}
              <button className="bt s">{t("Готово")}</button>
            </form>
          ) : null}
        </section>
      ))}</div>
      <div className="nw_e">
        {all.length ? <p className="g_w">{t("Осталось: ¤", all.join(", "))}</p> : null}
        <button type="button" className="bt" disabled={!!busy || !!checking || !!rec} onClick={() => void send()}>{t(busy === "send" ? "Отправляем…" : old ? "Сохранить" : "Отправить на проверку")}{old ? null : <Icon n="go" />}</button>
        {old ? null : <p className="nt rz_c">{t("Отправляя заявку, вы принимаете")} <CabLink to={{ page: "terms" }}>{t("условия")}</CabLink>, <CabLink to={{ page: "privacy" }}>{t("обработку данных")}</CabLink></p>}
      </div>
      {old ? null : <p className="nt rz_c">{t("Черновик сохраняется сам")}</p>}
    </div></div>
  );
}
