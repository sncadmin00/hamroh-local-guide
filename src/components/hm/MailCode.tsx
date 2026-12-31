import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { realEmail } from "@/lib/real-email";
import { hook } from "./guide-data";
import { useInfoWords, type InfoWord } from "./info-words";

const WHY: Record<string, InfoWord> = { BAD_CODE: "Код не подошёл", TOO_SOON: "Подождите минуту", TAKEN: "У этой почты уже есть аккаунт", InvalidInput: "Проверьте адрес" };

/** A real address instead of a technical or hidden one: the address, then the code from the letter. */
export function MailCode({ first = "", done }: { first?: string; done: (email: string) => void }) {
  const { lang, t } = useInfoWords();
  const [mail, setMail] = useState(realEmail(first)), [id, setId] = useState(""), [code, setCode] = useState(""), [busy, setBusy] = useState(false);
  const ready = id ? /^\d{6}$/.test(code) : /^\S+@\S+\.\S+$/.test(mail.trim());
  const go = async (again = false) => {
    if (busy || !ready && !again) return;
    setBusy(true);
    try {
      const r = await hook("my-contact-email", { email: mail.trim(), locale: lang, ...(id && !again ? { id, code } : {}) });
      if (r.json?.ok || r.json?.error === "ALREADY") {
        const { data } = await supabase.auth.refreshSession();
        toast(t("Почта подтверждена")); done(r.json.email ?? data.user?.email ?? mail.trim()); return;
      }
      if (r.json?.id) { setId(r.json.id); setCode(""); toast(t("Код отправлен на почту")); }
      else toast.error(t(WHY[r.json?.error] ?? "Не получилось. Попробуйте ещё раз."));
    } catch { toast.error(t("Не получилось. Попробуйте ещё раз.")); } finally { setBusy(false); }
  };
  // Lives inside another form, so Enter must not send that one.
  const enter = (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); void go(); } };
  return (
    <>
      <label>{t("Почта")}<input type="email" inputMode="email" autoComplete="email" maxLength={200} value={mail} readOnly={!!id} onKeyDown={enter} onChange={(e) => setMail(e.target.value)} /></label>
      {id ? <label>{t("Код из письма")}<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onKeyDown={enter} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></label> : null}
      <button type="button" className="bt" disabled={busy || !ready} onClick={() => void go()}>{t(id ? "Подтвердить" : "Получить код")}</button>
      {id ? <button type="button" className="g_m" disabled={busy} onClick={() => void go(true)}>{t("Отправить ещё раз")}</button> : null}
      {id ? <button type="button" className="g_m" disabled={busy} onClick={() => setId("")}>{t("Другая почта")}</button> : null}
    </>
  );
}
