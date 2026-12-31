import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/lib/i18n";
import { adminDeleteReview, adminHideReview, adminListReviews, type AdminReview } from "@/lib/admin-reviews.functions";
import type { L } from "@/components/home/shared";
import { A, Empty, R, Row, stamp, Sure, Tabs, useOpen, useRun } from "./admin-parts";

const l = (ru: string, uz: string, en: string): L => ({ ru, uz, en });
export const REVIEW = {
  hide: l("Скрыть", "Yaşiriş", "Hide"), hidden: l("Отзыв скрыт", "Şarh yaşirildi", "Review hidden"), show: l("Показать на сайте", "Saytda körsatiş", "Show on the site"), shown: l("Отзыв снова на сайте", "Şarh yana saytda", "Review is back on the site"),
};
const T = {
  all: l("На сайте", "Saytda", "On the site"), off: l("Скрытые", "Yaşirilgan", "Hidden"), none: l("Отзывов нет", "Şarhlar yöq", "No reviews"), unnamed: l("Без имени", "Ismsiz", "No name"),
  tour: l("Тур", "Tur", "Tour"), guide: l("Гид", "Gid", "Guide"), text: l("Отзыв", "Şarh", "Review"), reply: l("Ответ гида", "Gid javobi", "Guide’s reply"), when: l("Когда", "Qaçon", "When"),
  sure: l("Удалить отзыв навсегда?", "Şarh butunlay öçirilsinmi?", "Delete this review forever?"), gone: l("Отзыв удалён", "Şarh öçirildi", "Review deleted"),
};

export function ReviewsPanel() {
  const { lang } = useI18n();
  const list = useServerFn(adminListReviews), q = useQuery({ queryKey: ["admin", "reviews"], queryFn: () => list() });
  const [tab, setTab] = useState<"on" | "off">("on"), o = useOpen();
  if (!q.data) return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;
  const some = q.data.filter((r) => r.hidden === (tab === "off"));
  return (
    <>
      <Tabs items={[["on", T.all[lang]], ["off", T.off[lang]]] as const} value={tab} pick={(k) => { setTab(k); o.close(); }} />
      {some.map((r) => (
        <Row key={r.id} plain open={o.open === r.id} toggle={() => o.toggle(r.id)} title={r.author || T.unnamed[lang]} sub={r.comment || r.tour} em={`${r.rating} ★`}>
          <Box r={r} close={o.close} />
        </Row>
      ))}
      {some.length ? null : <Empty text={T.none[lang]} />}
    </>
  );
}

function Box({ r, close }: { r: AdminReview; close: () => void }) {
  const { lang } = useI18n();
  const hide = useServerFn(adminHideReview), remove = useServerFn(adminDeleteReview), { busy, run } = useRun(lang, "reviews");
  const [sure, setSure] = useState(false);
  return (
    <div className="ha-bx one"><div>
      {r.tour ? <R k={T.tour[lang]}>{r.tour}</R> : null}
      {r.guide ? <R k={T.guide[lang]}>{r.guide}</R> : null}
      <R k={T.when[lang]}>{stamp(r.created_at, lang)}</R>
      {r.comment ? <R k={T.text[lang]}><span className="v">{r.comment}</span></R> : null}
      {r.photos.length ? <div className="ha-pics">{r.photos.map((p) => <a key={p} href={p} target="_blank" rel="noreferrer"><img src={p} alt="" /></a>)}</div> : null}
      {r.reply ? <R k={T.reply[lang]}><span className="v">{r.reply}</span></R> : null}
      {sure ? <Sure text={T.sure[lang]} busy={busy} lang={lang} back={() => setSure(false)} yes={() => void run(() => remove({ data: { id: r.id } }), T.gone[lang]).then((ok) => { if (ok) close(); })} />
        : (
          <div className="ha-two">
            <button type="button" className="hh-btn" disabled={busy} onClick={() => void run(() => hide({ data: { id: r.id, hidden: !r.hidden } }), (r.hidden ? REVIEW.shown : REVIEW.hidden)[lang], () => hide({ data: { id: r.id, hidden: r.hidden } }))}>{(r.hidden ? REVIEW.show : REVIEW.hide)[lang]}</button>
            <button type="button" className="hc-ln" disabled={busy} onClick={() => setSure(true)}>{A.del[lang]}</button>
          </div>
        )}
    </div></div>
  );
}
