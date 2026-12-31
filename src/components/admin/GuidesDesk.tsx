import { useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, type Lang } from "@/lib/i18n";
import { acceptGuideApplication, askGuideCertificate, declineGuideApplication, passTrialTour } from "@/lib/admin-desk.functions";
import { notifyGuideApplicationStatus } from "@/lib/lifecycle-emails.functions";
import { adminCreateCityFromProposal } from "@/lib/admin-cities.functions";
import { badUpload } from "@/lib/upload-check";
import { adminListVerifications, adminSetIdentity, adminSetLicense } from "@/lib/guide-verification.functions";
import { cap, dayName } from "@/components/home/cabinet-parts";
import { languageName } from "@/components/home/detail-shared";
import { CITY, Photo, type L } from "@/components/home/shared";
import { toast } from "sonner";
import type { Category, City, GuideApplication } from "./admin-data";
import { A, count, R, Row, Sure, useOpen, useRun, Why, WriteTo } from "./admin-parts";
import { GuideInvitationsPanel } from "./GuideInvitationsPanel";

const REGISTRY = "https://gidlar.sayohat.uz/guides";
const PASSED = ["B1", "B2", "C1", "C2"];

const T = {
  wait: { ru: "Ждут проверки", uz: "Tekşiruv kutmoqda", en: "Waiting for review" },
  done: { ru: "Все проверены", uz: "Hammasi tekşirilgan", en: "All reviewed" },
  invite: { ru: "Пригласить гида", uz: "Gid taklif qiliş", en: "Invite a guide" },
  guides: { ru: "Новые гиды", uz: "Yangi gidlar", en: "New guides" },
  docs: { ru: "Документы гидов", uz: "Gidlar hujjatlari", en: "Guide documents" },
  docsDone: { ru: "Проверенные документы", uz: "Tekşirilgan hujjatlar", en: "Reviewed documents" },
  trial: { ru: "Пробный тур", uz: "Sinov turi", en: "Trial tour" },
  trialWait: { ru: "Договоритесь о дне", uz: "Kunini kelişing", en: "Agree on a day" },
  trialDone: { ru: "Пробный тур пройден", uz: "Sinov turi ötdi", en: "Trial tour passed" },
  isVerified: { ru: "Гид Verified и виден туристам", uz: "Gid Verified, sayyohlarga körinadi", en: "The guide is Verified and visible to travellers" },
  past: { ru: "Прошлые заявки", uz: "Oldingi arizalar", en: "Past applications" },
  check: { ru: "Проверить сертификат", uz: "Sertifikatni tekşiriş", en: "Check the certificate" },
  ready: { ru: "Можно принять", uz: "Qabul qilsa böladi", en: "Ready to accept" },
  noCert: { ru: "Нет сертификата", uz: "Sertifikat yöq", en: "No certificate" },
  approved: { ru: "Принят", uz: "Qabul qilingan", en: "Accepted" },
  rejected: { ru: "Отказано", uz: "Rad etilgan", en: "Declined" },
  langs: { ru: "Языки", uz: "Tillar", en: "Languages" },
  phone: { ru: "Телефон", uz: "Telefon", en: "Phone" },
  mail: { ru: "Почта", uz: "Poçta", en: "Email" },
  chat: { ru: "Чат Hamroh", uz: "Hamroh çati", en: "Hamroh chat" },
  passport: { ru: "Паспорт", uz: "Pasport", en: "Passport" },
  cert: { ru: "Сертификат", uz: "Sertifikat", en: "Certificate" },
  absent: { ru: "не приложен", uz: "ilova qilinmagan", en: "not attached" },
  registry: { ru: "Найти в реестре гидов", uz: "Gidlar reyestridan topiş", en: "Find in the guide registry" },
  ok: { ru: "Подтверждён", uz: "Tasdiqlangan", en: "Confirmed" },
  confirm: { ru: "Подтвердить", uz: "Tasdiqlaş", en: "Confirm" },
  unconfirm: { ru: "Снять подтверждение", uz: "Tasdiqni bekor qiliş", en: "Remove confirmation" },
  accept: { ru: "Принять", uz: "Qabul qiliş", en: "Accept" },
  ask: { ru: "Попросить сертификат", uz: "Sertifikat söraş", en: "Ask for the certificate" },
  asked: { ru: "Попросили", uz: "Söraldi", en: "Asked" },
  decline: { ru: "Отказать", uz: "Rad etiş", en: "Decline" },
  hint: { ru: "Принять можно после проверки сертификата.", uz: "Sertifikat tekşirilgaç qabul qiliş mumkin.", en: "You can accept after checking the certificate." },
  stays: { ru: "Профиль гида останется в каталоге.", uz: "Gid profili katalogda qoladi.", en: "The guide profile stays in the catalogue." },
  why: { ru: "Причина, её увидит гид", uz: "Sabab, uni gid köradi", en: "Reason, the guide will see it" },
  confirmed: { ru: "Сертификат подтверждён", uz: "Sertifikat tasdiqlandi", en: "Certificate confirmed" },
  removed: { ru: "Подтверждение снято", uz: "Tasdiq bekor qilindi", en: "Confirmation removed" },
  accepted: { ru: "Гид принят, письмо отправлено", uz: "Gid qabul qilindi, xat yuborildi", en: "Guide accepted, email sent" },
  acceptedNoMail: { ru: "Гид принят, письмо не ушло", uz: "Gid qabul qilindi, xat ketmadi", en: "Guide accepted, email not sent" },
  acceptedHidden: { ru: "Гид принят, но у него нет аккаунта. Пригласите его: Ещё, Гиды.", uz: "Gid qabul qilindi, lekin akkaunti yöq. Taklif qiling: Yana, Gidlar.", en: "Guide accepted but has no account. Invite them: More, Guides." },
  declined: { ru: "Отказ отправлен гиду", uz: "Rad javobi gidga yuborildi", en: "The guide has been told" },
  willSend: { ru: "Гид получит просьбу прислать сертификат", uz: "Gid sertifikat yuboriş sörovini oladi", en: "The guide will be asked for the certificate" },
  all: { ru: "Анкета и файлы", uz: "Anketa va fayllar", en: "Full application" },
  tax: { ru: "ИНН", uz: "STIR", en: "Tax ID" },
  car: { ru: "Транспорт", uz: "Transport", en: "Transport" },
  yes: { ru: "есть", uz: "bor", en: "yes" },
  spec: { ru: "Специализация", uz: "Mutaxassislik", en: "Specialisation" },
  cats: { ru: "Категории", uz: "Toifalar", en: "Categories" },
  cities: { ru: "Города", uz: "Şaharlar", en: "Cities" },
  newCity: { ru: "Предложил город", uz: "Şahar taklif qildi", en: "Suggested city" },
  create: { ru: "Создать", uz: "Yaratiş", en: "Create" },
  exists: { ru: "Уже есть", uz: "Allaqaçon bor", en: "Exists" },
  cityMade: { ru: "Город создан", uz: "Şahar yaratildi", en: "City created" },
  test: { ru: "Тест", uz: "Test", en: "Test" },
  skipped: { ru: "пропущен", uz: "ötkazib yuborilgan", en: "skipped" },
  transcript: { ru: "Запись ответа", uz: "Javob matni", en: "Transcript" },
  sent: { ru: "Прислано", uz: "Yuborilgan", en: "Submitted" },
  portrait: { ru: "Портрет", uz: "Portret", en: "Portrait" },
  photos: { ru: "Фото", uz: "Rasmlar", en: "Photos" },
  add: { ru: "Загрузить", uz: "Yuklaş", en: "Upload" },
  replace: { ru: "Заменить", uz: "Almaştiriş", en: "Replace" },
  delPhoto: { ru: "Удалить фото", uz: "Rasmni öçiriş", en: "Remove photo" },
  saved: { ru: "Сохранено", uz: "Saqlandi", en: "Saved" },
  delApp: { ru: "Удалить заявку", uz: "Arizani öçiriş", en: "Delete application" },
  sure: { ru: "Удалить заявку навсегда?", uz: "Ariza butunlay öçirilsinmi?", en: "Delete this application forever?" },
  gone: { ru: "Заявка удалена", uz: "Ariza öçirildi", en: "Application deleted" },
  checkDocs: { ru: "Проверить", uz: "Tekşiriş", en: "To check" },
  checked: { ru: "Проверено", uz: "Tekşirilgan", en: "Checked" },
  back: { ru: "Возвращено", uz: "Qaytarilgan", en: "Returned" },
  noFile: { ru: "файла нет", uz: "fayl yöq", en: "no file" },
  passportOk: { ru: "Паспорт подтверждён", uz: "Pasport tasdiqlandi", en: "Passport confirmed" },
  certNo: { ru: "Отказ отправлен гиду", uz: "Rad javobi gidga yuborildi", en: "The guide has been told" },
  certHint: { ru: "После решения файл сертификата удаляется.", uz: "Qarordan söng sertifikat fayli öçiriladi.", en: "The certificate file is deleted after the decision." },
  passportHint: { ru: "После решения файл паспорта удаляется.", uz: "Qarordan söng pasport fayli öçiriladi.", en: "The passport file is deleted after the decision." },
} satisfies Record<string, L>;

const cityName = (name: string, cities: City[], lang: Lang) => {
  const c = cities.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
  return (c && CITY[c.slug]?.name[lang]) ?? name;
};
const certOf = (a: GuideApplication) => (!a.has_certificate || !a.certificate_url ? "" : a.certificate_confirmed ? "ok" : "file");
const years = (n: number, lang: Lang) => count(n, lang, ["год", "года", "лет"], "yil", ["year", "years"]);

export function GuidesDesk({ applications, cities, categories, asked, inviting, setInviting }: {
  applications: GuideApplication[]; cities: City[]; categories: Category[]; asked: string[]; inviting: boolean; setInviting: (v: boolean) => void;
}) {
  const { lang } = useI18n();
  const o = useOpen();
  if (inviting) return (
    <>
      <button type="button" className="ha-up" onClick={() => setInviting(false)}>{T.guides[lang]}</button>
      <div className="hc-old"><GuideInvitationsPanel /></div>
    </>
  );
  const pending = applications.filter((a) => a.status === "pending");
  const past = applications.filter((a) => a.status !== "pending");
  const row = (a: GuideApplication) => {
    const c = certOf(a);
    const em = a.status === "approved" ? T.approved : a.status === "rejected" ? T.rejected : c === "ok" ? T.ready : c ? T.check : T.noCert;
    const exp = a.experience_years > 0 ? { ru: `, опыт ${years(a.experience_years, lang)}`, uz: `, ${years(a.experience_years, lang)} tajriba`, en: `, ${years(a.experience_years, lang)} of experience` }[lang] : "";
    return (
      <Row key={a.id} open={o.open === a.id} toggle={() => o.toggle(a.id)} title={a.full_name} sub={cityName(a.city, cities, lang) + exp} em={em[lang]} hot={a.status === "pending" && c === "ok"} img={a.portrait_url} face>
        <Application a={a} cities={cities} categories={categories} asked={asked.includes(a.id)} form={o.form} setForm={o.setForm} close={o.close} lang={lang} />
      </Row>
    );
  };
  return (
    <>
      <div className="ha-hh"><h2>{pending.length ? T.wait[lang] : T.done[lang]}</h2><button type="button" className="hc-ln" onClick={() => setInviting(true)}>{T.invite[lang]}</button></div>
      {pending.map(row)}
      <Trials lang={lang} />
      <Documents lang={lang} />
      {past.length ? <details className="hc-past"><summary>{T.past[lang]}, {past.length}</summary><div className="ha-in">{past.map(row)}</div></details> : null}
    </>
  );
}

function Application({ a, cities, categories, asked, form, setForm, close, lang }: {
  a: GuideApplication; cities: City[]; categories: Category[]; asked: boolean; form: boolean; setForm: (v: boolean) => void; close: () => void; lang: Lang;
}) {
  const { busy, run } = useRun(lang, "applications", "recent", "verifications", "catalog");
  const accept = useServerFn(acceptGuideApplication), decline = useServerFn(declineGuideApplication), ask = useServerFn(askGuideCertificate), notify = useServerFn(notifyGuideApplicationStatus);
  const c = certOf(a);
  const level = (l: string) => { const t = a.language_tests?.find((x) => x.language === l); return t && !t.skipped && PASSED.includes(t.level) ? ` ${t.level}` : ""; };
  const tg = a.telegram?.trim().replace(/^(https?:\/\/)?t\.me\//i, "").replace(/^@/, "") ?? "";

  const mark = async (value: boolean) => {
    const { error } = await supabase.from("guide_applications").update({ certificate_confirmed: value }).eq("id", a.id);
    if (error) throw error;
  };
  const yes = async () => {
    let text: L = T.accepted;
    const ok = await run(async () => {
      const r = await accept({ data: { id: a.id } });
      if (!r.linked) text = T.acceptedHidden;
      // The guide is accepted already, so a mail failure is told apart from a failed approval.
      await notify({ data: { application_id: a.id, status: "approved" } }).catch((e: unknown) => { console.error("approval email failed", e); if (r.linked) text = T.acceptedNoMail; });
    });
    if (ok) { toast(text[lang], { duration: text === T.accepted ? 3000 : 8000 }); close(); }
  };
  const no = (reason: string) => run(() => decline({ data: { id: a.id, reason } }), T.declined[lang]).then((ok) => { if (ok) close(); });
  const mailto = `mailto:${a.email}?subject=${encodeURIComponent("Hamroh")}&body=${encodeURIComponent({ ru: "Здравствуйте! Пришлите, пожалуйста, сертификат гида.", uz: "Assalomu alaykum! Iltimos, gid sertifikatingizni yuboring.", en: "Hello! Please send us your guide certificate." }[lang])}`;

  return (
    <div className="ha-bx">
      <Photo src={a.portrait_url} name={a.full_name} className="p" />
      <div>
        {a.about?.trim() ? <p className="ha-ab">{a.about.trim()}</p> : null}
        {a.languages?.length ? <R k={T.langs[lang]}>{cap(a.languages.map((l) => languageName(l, lang) + level(l)).join(", "))}</R> : null}
        {tg ? <R k="Telegram">{/^\w{3,64}$/.test(tg) ? <a href={`https://t.me/${tg}`} target="_blank" rel="noreferrer">@{tg}</a> : a.telegram}</R> : null}
        {a.phone ? <R k={T.phone[lang]}><a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`}>{a.phone}</a></R> : null}
        {a.email ? <R k={T.mail[lang]}><a href={`mailto:${a.email}`}>{a.email}</a></R> : null}
        {a.user_id ? <R k={T.chat[lang]}><WriteTo id={a.user_id} /></R> : null}
        {a.id_document_url ? <R k={T.passport[lang]}><a className="hc-ln" href={a.id_document_url} target="_blank" rel="noreferrer">{A.open[lang]}</a></R> : null}
        <R k={T.cert[lang]}>{c ? <a className="hc-ln" href={a.certificate_url!} target="_blank" rel="noreferrer">{A.open[lang]}</a> : T.absent[lang]}</R>
        {c ? (
          <R k={<a className="ha-a" href={REGISTRY} target="_blank" rel="noreferrer">{T.registry[lang]}</a>}>
            {c === "ok" ? <b className="ok">{T.ok[lang]}</b> : <button type="button" className="hc-ln" disabled={busy} onClick={() => void run(() => mark(true), T.confirmed[lang], () => mark(false))}>{T.confirm[lang]}</button>}
          </R>
        ) : null}
        {form ? <Why label={T.why[lang]} button={T.decline[lang]} busy={busy} send={no} back={() => setForm(false)} lang={lang} /> : (
          <>
            <div className="ha-two">
              {a.status === "approved" ? null
                : c ? <button type="button" className="hh-btn" disabled={c !== "ok" || busy} onClick={yes}>{T.accept[lang]}</button>
                : a.status !== "pending" ? null
                : a.user_id ? <button type="button" className="hh-btn" disabled={asked || busy} onClick={() => void run(() => ask({ data: { id: a.id } }), T.willSend[lang])}>{asked ? T.asked[lang] : T.ask[lang]}</button>
                : a.email ? <a className="hh-btn" href={mailto}>{T.ask[lang]}</a> : null}
              {a.status !== "rejected" ? <button type="button" className="hc-ln" onClick={() => setForm(true)}>{T.decline[lang]}</button> : null}
            </div>
            {c === "file" && a.status !== "approved" ? <p className="ha-hint">{T.hint[lang]}</p> : null}
            {a.status === "approved" ? <p className="ha-hint">{T.stays[lang]}</p> : null}
          </>
        )}
        <details className="ha-q"><summary>{T.all[lang]}</summary><Files a={a} cities={cities} categories={categories} close={close} unconfirm={c === "ok" ? () => void run(() => mark(false), T.removed[lang], () => mark(true)) : undefined} lang={lang} /></details>
      </div>
    </div>
  );
}

const Up = ({ accept, multiple, busy, pick, children }: { accept: string; multiple?: boolean; busy: boolean; pick: (f: File[]) => void; children: ReactNode }) => (
  <label className="hc-ln">{children}<input type="file" accept={accept} multiple={multiple} disabled={busy} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) pick(f); }} /></label>
);

/** The rest of the application: files the admin may replace, tests, cities. */
function Files({ a, cities, categories, close, unconfirm, lang }: { a: GuideApplication; cities: City[]; categories: Category[]; close: () => void; unconfirm?: () => void; lang: Lang }) {
  const { busy, run } = useRun(lang, "applications", "cities", "counts");
  const createCity = useServerFn(adminCreateCityFromProposal);
  const [sure, setSure] = useState(false);

  type Patch = { photo_urls?: string[] } & Partial<Pick<GuideApplication, "portrait_url" | "video_url" | "has_certificate" | "certificate_url" | "certificate_confirmed">>;
  const save = async (patch: Patch) => {
    const { error } = await supabase.from("guide_applications").update(patch).eq("id", a.id);
    if (error) throw error;
  };
  const put = async (bucket: string, file: File, name: string) => {
    const bad = badUpload(file, lang, name.startsWith("certificate"));
    if (bad) throw new Error(bad);
    const path = `${a.id}/${name}.${file.name.split(".").pop() ?? "jpg"}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
    if (error) throw error;
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  };
  const P = "guide-application-photos";
  const photos = a.photo_urls ?? [];
  const names = (ids: string[] | null, list: Array<{ id: string; name: string }>) => (ids ?? []).map((id) => list.find((x) => x.id === id)?.name).filter(Boolean).join(", ");
  const cats = names(a.category_ids, categories), where = names(a.city_ids, cities);

  return (
    <div>
      <R k={T.sent[lang]}>{dayName(a.created_at.slice(0, 10), lang)}</R>
      {a.tax_id ? <R k={T.tax[lang]}>{a.tax_id}</R> : null}
      {a.has_transport ? <R k={T.car[lang]}>{a.transport_seats ? count(a.transport_seats, lang, ["место", "места", "мест"], "o'rin", ["seat", "seats"]) : T.yes[lang]}</R> : null}
      {a.specialization?.trim() ? <R k={T.spec[lang]}><span className="v">{a.specialization}</span></R> : null}
      {cats ? <R k={T.cats[lang]}>{cats}</R> : null}
      {where ? <R k={T.cities[lang]}>{where}</R> : null}
      {(a.proposed_cities ?? []).map((name) => {
        const has = cities.some((c) => c.name.toLowerCase() === name.trim().toLowerCase());
        return <R key={name} k={`${T.newCity[lang]}: ${name}`}><button type="button" className="hc-ln" disabled={has || busy} onClick={() => void run(() => createCity({ data: { name: name.trim() } }), T.cityMade[lang])}>{has ? T.exists[lang] : T.create[lang]}</button></R>;
      })}
      {(a.language_tests ?? []).map((t, i) => (
        <div key={i}>
          <R k={`${T.test[lang]}, ${languageName(t.language, lang)}`}>{t.skipped ? T.skipped[lang] : t.level || T.noFile[lang]}</R>
          {!t.skipped && t.feedback ? <p className="ha-ab">{t.feedback}</p> : null}
          {!t.skipped && t.transcript ? <details className="ha-q"><summary>{T.transcript[lang]}</summary><p className="ha-ab">{t.transcript}</p></details> : null}
        </div>
      ))}
      <R k={T.portrait[lang]}><Up accept="image/*" busy={busy} pick={(f) => void run(async () => save({ portrait_url: await put(P, f[0]!, "portrait") }), T.saved[lang])}>{a.portrait_url ? T.replace[lang] : T.add[lang]}</Up></R>
      <R k={T.cert[lang]}>
        <span className="ha-bar" style={{ margin: 0, justifyContent: "flex-end" }}>
          {unconfirm ? <button type="button" className="hc-ln" onClick={unconfirm}>{T.unconfirm[lang]}</button> : null}
          <Up accept="image/*,application/pdf" busy={busy} pick={(f) => void run(async () => save({ certificate_url: await put(P, f[0]!, `certificate-${Date.now()}`), has_certificate: true, certificate_confirmed: false }), T.saved[lang])}>{a.certificate_url ? T.replace[lang] : T.add[lang]}</Up>
        </span>
      </R>
      <R k={`${T.photos[lang]}, ${photos.length}/5`}>{photos.length < 5 ? (
        <Up accept="image/*" multiple busy={busy} pick={(f) => void run(async () => {
          const added: string[] = [];
          for (const [i, file] of f.slice(0, 5 - photos.length).entries()) added.push(await put(P, file, `photos/${Date.now()}-${i}`));
          await save({ photo_urls: [...a.raw_photos, ...added] });
        }, T.saved[lang])}>{T.add[lang]}</Up>
      ) : ""}</R>
      {photos.length ? (
        <div className="ha-pics">{photos.map((url, i) => (
          <span key={url}>
            <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={`${T.photos[lang]} ${i + 1}`} /></a>
            <button type="button" aria-label={T.delPhoto[lang]} disabled={busy} onClick={() => void run(() => save({ photo_urls: a.raw_photos.filter((_, n) => n !== i) }), T.saved[lang], () => save({ photo_urls: a.raw_photos }))}>×</button>
          </span>
        ))}</div>
      ) : null}
      {sure ? <Sure text={T.sure[lang]} busy={busy} back={() => setSure(false)} lang={lang} yes={() => void run(async () => {
        const { error } = await supabase.from("guide_applications").delete().eq("id", a.id);
        if (error) throw error;
      }, T.gone[lang]).then((ok) => { if (ok) close(); })} /> : <div className="ha-bar"><button type="button" className="hc-ln" onClick={() => setSure(true)}>{T.delApp[lang]}</button></div>}
    </div>
  );
}

/* ---- passports and videos of guides who already work ---- */
type Doc = Awaited<ReturnType<typeof adminListVerifications>>[number];
const idWaits = (g: Doc) => !!g.identity_submitted_at && !g.identity_verified && !g.identity_rejected_reason;

export const docWaits = (g: Doc) => idWaits(g) || (!!g.license_url && !g.licensed);

/** Papers are fine, the trial tour is still ahead: tourists do not see these guides yet. */
function Trials({ lang }: { lang: Lang }) {
  const list = useServerFn(adminListVerifications), pass = useServerFn(passTrialTour);
  const q = useQuery({ queryKey: ["admin", "verifications"], queryFn: () => list() });
  const o = useOpen();
  const { busy, run } = useRun(lang, "verifications", "catalog");
  const wait = (q.data ?? []).filter((g) => g.licensed && g.identity_verified && !g.verified);
  if (!wait.length) return null;
  return (
    <>
      <h2>{T.trial[lang]}</h2>
      {wait.map((g) => (
        <Row key={g.id} open={o.open === g.id} toggle={() => o.toggle(g.id)} title={g.name} sub={T.trialWait[lang]} em="" img={g.photo_url} face>
          <div className="ha-bx one"><div>
            {g.user_id ? <R k={T.chat[lang]}><WriteTo id={g.user_id} /></R> : null}
            <div className="ha-two"><button type="button" className="hh-btn" disabled={busy} onClick={() => void run(() => pass({ data: { id: g.id } }), T.isVerified[lang]).then((ok) => { if (ok) o.close(); })}>{T.trialDone[lang]}</button></div>
          </div></div>
        </Row>
      ))}
    </>
  );
}

function Documents({ lang }: { lang: Lang }) {
  const list = useServerFn(adminListVerifications);
  const q = useQuery({ queryKey: ["admin", "verifications"], queryFn: () => list() });
  const o = useOpen();
  if (q.isError) return <p role="alert">{A.failed[lang]}</p>;
  const all = (q.data ?? []).filter((g) => g.identity_submitted_at || g.license_url);
  const waiting = all.filter(docWaits), rest = all.filter((g) => !waiting.includes(g));
  const row = (g: Doc) => {
    const wait = waiting.includes(g);
    return (
      <Row key={g.id} open={o.open === g.id} toggle={() => o.toggle(g.id)} title={g.name} sub={[g.license_url && T.cert[lang], g.identity_submitted_at && T.passport[lang]].filter(Boolean).join(", ")} em={(wait ? T.checkDocs : g.identity_rejected_reason ? T.back : T.checked)[lang]} img={g.photo_url} face>
        <div className="ha-bx one"><div>
          {g.license_url ? <Certificate g={g} lang={lang} /> : null}
          {g.identity_submitted_at ? <Decision g={g} lang={lang} /> : null}
        </div></div>
      </Row>
    );
  };
  return (
    <>
      {waiting.length ? <><h2>{T.docs[lang]}</h2>{waiting.map(row)}</> : null}
      {rest.length ? <details className="hc-past"><summary>{T.docsDone[lang]}, {rest.length}</summary><div className="ha-in">{rest.map(row)}</div></details> : null}
    </>
  );
}

function Certificate({ g, lang }: { g: Doc; lang: Lang }) {
  const { busy, run } = useRun(lang, "verifications", "catalog");
  const fn = useServerFn(adminSetLicense), path = g.license_url as string;
  const [form, setForm] = useState(false);
  return (
    <div style={{ marginBottom: 26 }}>
      <R k={T.cert[lang]}>{g.license_signed ? <a className="hc-ln" href={g.license_signed} target="_blank" rel="noreferrer">{A.open[lang]}</a> : T.noFile[lang]}</R>
      <R k={g.name}><a href={REGISTRY} target="_blank" rel="noreferrer">{T.registry[lang]}</a></R>
      {g.licensed ? null : form ? <Why label={T.why[lang]} button={T.decline[lang]} busy={busy} lang={lang} back={() => setForm(false)} send={(reason) => void run(() => fn({ data: { guide_id: g.id, approved: false, reason, path } }), T.certNo[lang])} />
        : (
          <>
            <div className="ha-two">
              <button type="button" className="hh-btn" disabled={busy} onClick={() => void run(() => fn({ data: { guide_id: g.id, approved: true, path } }), T.confirmed[lang])}>{T.confirm[lang]}</button>
              <button type="button" className="hc-ln" onClick={() => setForm(true)}>{T.decline[lang]}</button>
            </div>
            <p className="ha-hint">{T.certHint[lang]}</p>
          </>
        )}
    </div>
  );
}

function Decision({ g, lang }: { g: Doc; lang: Lang }) {
  const { busy, run } = useRun(lang, "verifications");
  const fn = useServerFn(adminSetIdentity);
  const [form, setForm] = useState(false);
  const ok = g.identity_verified;
  const why = g.identity_rejected_reason;
  const at = g.identity_submitted_at;
  return (
    <div style={{ marginBottom: 26 }}>
      {g.identity_phone ? <R k={T.phone[lang]}><a href={`tel:${g.identity_phone}`}>{g.identity_phone}</a></R> : null}
      <R k={T.passport[lang]}>{g.passport_signed ? <a className="hc-ln" href={g.passport_signed} target="_blank" rel="noreferrer">{A.open[lang]}</a> : ok ? <b className="ok">{T.ok[lang]}</b> : T.noFile[lang]}</R>
      {at ? <R k={T.sent[lang]}>{dayName(at.slice(0, 10), lang)}</R> : null}
      {why ? <R k={T.back[lang]}><span className="v">{why}</span></R> : null}
      {form ? <Why label={T.why[lang]} button={T.decline[lang]} busy={busy} lang={lang} back={() => setForm(false)} send={(reason) => void run(() => fn({ data: { guide_id: g.id, approved: false, reason } }), T.declined[lang]).then((done) => { if (done) setForm(false); })} />
        : (
          <>
            <div className="ha-two">
              {ok ? null : <button type="button" className="hh-btn" disabled={busy} onClick={() => void run(() => fn({ data: { guide_id: g.id, approved: true } }), T.passportOk[lang])}>{T.confirm[lang]}</button>}
              <button type="button" className="hc-ln" onClick={() => setForm(true)}>{T.decline[lang]}</button>
            </div>
            {g.passport_signed ? <p className="ha-hint">{T.passportHint[lang]}</p> : null}
          </>
        )}
    </div>
  );
}
