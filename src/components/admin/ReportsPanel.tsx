import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useI18n, type Lang } from "@/lib/i18n";
import { adminListReports, adminSetReport, type Report } from "@/lib/admin-reports.functions";
import { adminHideReview } from "@/lib/admin-reviews.functions";
import { REVIEW } from "./ReviewsPanel";
import { adminListVoices, adminSetVoice } from "@/lib/guide-voice.functions";
import type { L } from "@/components/home/shared";
import { A, Empty, R, Row, useOpen, stamp, useRun, Why } from "./admin-parts";

/* Two short queues: reports from the app and voice intros of guides. */

const l = (ru: string, uz: string, en: string): L => ({ ru, uz, en });
const T = {
  fresh: l("Новые", "Yangilar", "New"), done: l("Закрытые", "Yopilganlar", "Closed"), none: l("Жалоб нет", "Şikoyatlar yöq", "No reports"), from: l("Кто", "Kim", "From"), about: l("О ком", "Kim haqida", "About"), what: l("Что написал", "Nima yozgan", "What they wrote"), sent: l("Когда", "Qaçon", "When"),
  gone: l("Уже удалено", "Allaqaçon öçirilgan", "Already deleted"), close: l("Закрыть", "Yopiş", "Close"), closed: l("Закрыто", "Yopildi", "Closed"), again: l("Открыть снова", "Qayta oçiş", "Reopen"), opened: l("Открыто снова", "Qayta oçildi", "Reopened"), unnamed: l("Без имени", "Ismsiz", "No name"), read: l("Открыть", "Oçiş", "Open"),
  voices: l("Новых голосов нет", "Yangi ovozlar yöq", "No new voice intros"), now: l("Сейчас на странице", "Hozir sahifada", "On the page now"), take: l("Опубликовать", "Eʼlon qiliş", "Publish"), taken: l("Опубликовано", "Eʼlon qilindi", "Published"), refuse: l("Отказать", "Rad etiş", "Decline"), refused: l("Гид получит отказ", "Gid rad javobini oladi", "The guide will be told"), why: l("Почему", "Nega", "Why"),
} satisfies Record<string, L>;
const KIND: Record<Report["type"], L> = { user: l("Жалоба на человека", "Odam ustidan şikoyat", "Report about a person"), message: l("Жалоба на сообщение", "Xabar ustidan şikoyat", "Report about a message"), review: l("Жалоба на отзыв", "Şarh ustidan şikoyat", "Report about a review"), diary: l("Жалоба на дневник", "Kundalik ustidan şikoyat", "Report about a diary") };

export function useReports(on: boolean) { const list = useServerFn(adminListReports); return useQuery({ queryKey: ["admin", "reports"], enabled: on, queryFn: () => list() }); }
export function useVoices(on: boolean) { const list = useServerFn(adminListVoices); return useQuery({ queryKey: ["admin", "voices"], enabled: on, queryFn: () => list() }); }

export function ReportsPanel() {
  const { lang } = useI18n();
  const q = useReports(true), o = useOpen(), set = useServerFn(adminSetReport), hide = useServerFn(adminHideReview), { busy, run } = useRun(lang, "reports", "reviews");
  const [done, setDone] = useState(false);
  if (!q.data) return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;
  const list = q.data.filter((r) => (r.status === "done") === done);
  return (
    <>
      <div className="ha-fl">{[false, true].map((k) => <button type="button" key={String(k)} aria-pressed={done === k} onClick={() => { setDone(k); o.close(); }}>{(k ? T.done : T.fresh)[lang]}</button>)}</div>
      {list.map((r) => (
        <Row key={r.id} plain open={o.open === r.id} toggle={() => o.toggle(r.id)} title={KIND[r.type][lang]} sub={r.reason || r.about} em={stamp(r.created_at, lang)}>
          <div className="ha-bx one"><div>
            <R k={T.from[lang]}>{r.from || T.unnamed[lang]}</R>
            {r.about || r.type === "user" ? <R k={T.about[lang]}>{r.about || T.unnamed[lang]}</R> : null}
            {r.type === "user" ? null : <R k={T.what[lang]}>{r.text ? <span className="v">{r.text}</span> : T.gone[lang]}</R>}
            {r.diary ? <R k={KIND.diary[lang].split(" ").at(-1)}><a href={`/diary/${r.diary}`} target="_blank" rel="noreferrer">{T.read[lang]}</a></R> : null}
            <div className="ha-two"><button type="button" className="hh-btn" disabled={busy} onClick={() => void run(() => set({ data: { id: r.id, done: !done } }), (done ? T.opened : T.closed)[lang], () => set({ data: { id: r.id, done } }))}>{(done ? T.again : T.close)[lang]}</button>{r.review ? <button type="button" className="hc-ln" disabled={busy} onClick={() => void run(() => hide({ data: { id: r.review!.id, hidden: !r.review!.hidden } }), (r.review!.hidden ? REVIEW.shown : REVIEW.hidden)[lang])}>{(r.review.hidden ? REVIEW.show : REVIEW.hide)[lang]}</button> : null}</div>
          </div></div>
        </Row>
      ))}
      {list.length ? null : <Empty text={T.none[lang]} />}
    </>
  );
}

export function VoicesPanel() {
  const { lang } = useI18n();
  const q = useVoices(true), set = useServerFn(adminSetVoice), { busy, run } = useRun(lang, "voices");
  const [no, setNo] = useState("");
  if (!q.data) return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;
  if (!q.data.length) return <Empty text={T.voices[lang]} />;
  return q.data.map((v) => {
    const send = (approved: boolean, reason?: string) => void run(() => set({ data: { guide_id: v.guide_id, path: v.path, approved, reason } }), (approved ? T.taken : T.refused)[lang]).then((fine) => { if (fine) setNo(""); });
    return (
      <section className="ha-vo" key={v.path}>
        <div><h3>{v.name}</h3>{v.submitted_at ? <p>{stamp(v.submitted_at, lang)}</p> : null}</div>
        <audio controls preload="metadata" src={v.url ?? undefined} aria-label={v.name} />
        {v.now ? <label>{T.now[lang]}<audio controls preload="none" src={v.now} /></label> : null}
        {no === v.path ? <Why label={T.why[lang]} button={T.refuse[lang]} busy={busy} send={(why) => send(false, why)} back={() => setNo("")} lang={lang} />
          : <div className="ha-two"><button type="button" className="hh-btn" disabled={busy || !v.url} onClick={() => send(true)}>{T.take[lang]}</button><button type="button" className="hc-ln" disabled={busy} onClick={() => setNo(v.path)}>{T.refuse[lang]}</button></div>}
      </section>
    );
  });
}
