import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { SiteHeader } from "@/components/SiteHeader";
import { supabase } from "@/integrations/supabase/client";
import { addMyCertificate, getMyCertificateState } from "@/lib/admin-desk.functions";
import { badUpload } from "@/lib/upload-check";
import { useI18n } from "@/lib/i18n";

const T = {
  title: { ru: "Сертификат гида", uz: "Gid sertifikati", en: "Guide certificate" },
  text: { ru: "Добавьте фото или PDF. Анкету заново заполнять не нужно.", uz: "Surat yoki PDF qo'shing. Anketani qayta to'ldirish shart emas.", en: "Add a photo or PDF. There is no need to fill in the form again." },
  pick: { ru: "Выбрать файл", uz: "Fayl tanlash", en: "Choose a file" },
  busy: { ru: "Отправляем…", uz: "Yuborilmoqda…", en: "Sending…" },
  sent: { ru: "Сертификат получили, проверяем.", uz: "Sertifikatni oldik, tekshiryapmiz.", en: "We have your certificate and are checking it." },
  again: { ru: "Заменить файл", uz: "Faylni almashtirish", en: "Replace the file" },
  none: { ru: "Открытой заявки нет.", uz: "Ochiq ariza yo'q.", en: "You have no open application." },
  apply: { ru: "Стать гидом", uz: "Gid bo'lish", en: "Become a guide" },
  login: { ru: "Войдите, чтобы добавить сертификат.", uz: "Sertifikat qo'shish uchun kiring.", en: "Sign in to add your certificate." },
  enter: { ru: "Войти", uz: "Kirish", en: "Sign in" },
  bad: { ru: "Нужен PDF или фото до 8 МБ.", uz: "8 MB gacha PDF yoki surat kerak.", en: "Use a PDF or photo up to 8 MB." },
  fail: { ru: "Не получилось. Попробуйте ещё раз.", uz: "Xatolik. Qayta urinib ko'ring.", en: "It did not work. Please try again." },
} as const;

/** Opened from the request for a certificate: adds the file to the application that was already sent. */
export function CertificatePage() {
  const { lang } = useI18n();
  const load = useServerFn(getMyCertificateState), add = useServerFn(addMyCertificate);
  const [signed, setSigned] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void supabase.auth.getSession().then(({ data }) => setSigned(!!data.session)); }, []);
  const state = useQuery({ queryKey: ["my-certificate"], queryFn: () => load(), enabled: signed === true });

  async function send(file: File | undefined) {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const bad = badUpload(file, lang, true);
    if (bad) { toast.error(bad); return; }
    setBusy(true);
    try {
      const path = `applications/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("guide-application-photos").upload(path, file, { contentType: file.type || undefined });
      if (error) throw error;
      await add({ data: { path } });
      await state.refetch();
    } catch (e) {
      console.error("certificate upload failed", e);
      toast.error(T.fail[lang]);
    } finally {
      setBusy(false);
    }
  }

  const btn = "inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-primary px-7 font-semibold text-primary-foreground focus-within:outline focus-within:outline-2 focus-within:outline-offset-2";
  const s = state.data;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-xl px-5 py-14">
        <h1 className="font-display text-4xl">{T.title[lang]}</h1>
        <div className="mt-5 space-y-6 text-base" aria-live="polite">
          {signed === false ? (
            <><p>{T.login[lang]}</p><Link to="/login" search={{ redirect: "/become-a-guide?certificate=1" } as never} className={btn}>{T.enter[lang]}</Link></>
          ) : state.isError ? <p>{T.fail[lang]}</p> : !s ? <p>…</p> : !s.pending ? (
            <><p>{T.none[lang]}</p><Link to="/become-a-guide" search={{}} className={btn}>{T.apply[lang]}</Link></>
          ) : (
            <>
              <p>{s.sent ? T.sent[lang] : T.text[lang]}</p>
              <label className={btn} aria-disabled={busy}>
                {busy ? T.busy[lang] : s.sent ? T.again[lang] : T.pick[lang]}
                <input type="file" accept=".pdf,image/*" className="sr-only" disabled={busy} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
