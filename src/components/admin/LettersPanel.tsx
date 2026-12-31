import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import type { L } from "@/components/home/shared";
import { A, Empty, R, Row, stamp, Sure, Tabs, useOpen, useRun } from "./admin-parts";

const l = (ru: string, uz: string, en: string): L => ({ ru, uz, en });
const T = {
  open: l("Новые", "Yangilar", "New"), done: l("Закрытые", "Yopilganlar", "Closed"), none: l("Писем нет", "Xatlar yöq", "No letters"), mail: l("Почта", "Poçta", "Email"), page: l("Страница", "Sahifa", "Page"), text: l("Письмо", "Xat", "Letter"),
  answer: l("Ответить", "Javob beriş", "Reply"), close: l("Закрыть", "Yopiş", "Close"), closed: l("Закрыто", "Yopildi", "Closed"), again: l("Открыть снова", "Qayta oçiş", "Reopen"), opened: l("Открыто снова", "Qayta oçildi", "Reopened"),
  sure: l("Удалить письмо навсегда?", "Xat butunlay öçirilsinmi?", "Delete this letter forever?"), gone: l("Письмо удалено", "Xat öçirildi", "Letter deleted"),
};

export function useLetters(enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "letters"], enabled, refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("feedback").select("id,name,email,message,page,created_at,closed_at").order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

/** What people wrote through the form on the site. The answer goes by email. */
export function LettersPanel() {
  const { lang } = useI18n();
  const q = useLetters(true), o = useOpen(), { busy, run } = useRun(lang, "letters");
  const [tab, setTab] = useState<"open" | "done">("open");
  if (!q.data) return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;
  const list = q.data.filter((x) => !!x.closed_at === (tab === "done"));
  const close = async (id: string, closed_at: string | null) => { const { error } = await supabase.from("feedback").update({ closed_at }).eq("id", id); if (error) throw error; };
  return (
    <>
      <Tabs items={[["open", T.open[lang]], ["done", T.done[lang]]] as const} value={tab} pick={(k) => { setTab(k); o.close(); }} />
      {list.map((x) => (
        <Row key={x.id} plain open={o.open === x.id} toggle={() => o.toggle(x.id)} title={x.name} sub={x.message} em={stamp(x.created_at, lang)}>
          <div className="ha-bx one"><div>
            <R k={T.mail[lang]}><a href={`mailto:${x.email}`}>{x.email}</a></R>
            {x.page ? <R k={T.page[lang]}>{x.page}</R> : null}
            <R k={T.text[lang]}><span className="v">{x.message}</span></R>
            {o.form ? <Sure text={T.sure[lang]} busy={busy} lang={lang} back={() => o.setForm(false)} yes={() => void run(async () => { const { error } = await supabase.from("feedback").delete().eq("id", x.id); if (error) throw error; }, T.gone[lang]).then((ok) => { if (ok) o.close(); })} />
              : (
                <div className="ha-two">
                  <a className="hh-btn w" href={`mailto:${x.email}?subject=${encodeURIComponent("Hamroh")}`}>{T.answer[lang]}</a>
                  <button type="button" className="hc-ln" disabled={busy} onClick={() => void run(() => close(x.id, x.closed_at ? null : new Date().toISOString()), (x.closed_at ? T.opened : T.closed)[lang], () => close(x.id, x.closed_at))}>{(x.closed_at ? T.again : T.close)[lang]}</button>
                  <button type="button" className="hc-ln" disabled={busy} onClick={() => o.setForm(true)}>{A.del[lang]}</button>
                </div>
              )}
          </div></div>
        </Row>
      ))}
      {list.length ? null : <Empty text={T.none[lang]} />}
    </>
  );
}
