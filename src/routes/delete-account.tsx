import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { requestAccountDeletion } from "@/lib/account-deletion.functions";
import { useI18n } from "@/lib/i18n";

const URL = "https://hamrohim.com/delete-account";
const TITLE = "Delete your account — Hamroh";
const DESCRIPTION =
  "How to delete your Hamroh: Guides & Tours account, what data is removed, what is kept by law, and how to request deletion by email.";

export const Route = createFileRoute("/delete-account")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: URL },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
  component: DeleteAccountPage,
});

const COPY = {
  en: {
    h: "Delete your Hamroh account",
    intro:
      "This page explains how to delete your account in Hamroh: Guides & Tours (by Ark Labs MChJ) and the data linked to it.",
    appH: "Delete it in the app",
    appSteps: [
      "Open the Hamroh app and sign in.",
      "Go to Profile.",
      "Tap Delete account and confirm.",
    ],
    formH: "Or send a request",
    formSub:
      "If you can't open the app, fill in this form. Use the email address of your Hamroh account so we can find it.",
    email: "Account email",
    reason: "Reason (optional)",
    send: "Request deletion",
    sent: "Your request has been sent. We will delete the account within 30 days.",
    failed: "Could not send the request. Please try again.",
    deletedH: "What is deleted",
    deleted: [
      "Your profile (name, email, phone, photo)",
      "Your messages",
      "Your bookings",
      "Photos you uploaded",
    ],
    keptH: "What is kept",
    kept: "Payment records are kept for as long as the law requires for accounting and tax purposes. They are not used for anything else.",
    timeH: "How long it takes",
    time: "Your account and the data listed above are deleted within 30 days of your request.",
  },
  ru: {
    h: "Удаление аккаунта Hamroh",
    intro:
      "На этой странице описано, как удалить аккаунт в приложении Hamroh: Guides & Tours (Ark Labs MChJ) и связанные с ним данные.",
    appH: "Удалить в приложении",
    appSteps: [
      "Откройте приложение Hamroh и войдите в аккаунт.",
      "Перейдите в Профиль.",
      "Нажмите «Удалить аккаунт» и подтвердите.",
    ],
    formH: "Или отправьте запрос",
    formSub:
      "Если вы не можете открыть приложение, заполните форму. Укажите email вашего аккаунта Hamroh, чтобы мы могли его найти.",
    email: "Email аккаунта",
    reason: "Причина (необязательно)",
    send: "Запросить удаление",
    sent: "Запрос отправлен. Мы удалим аккаунт в течение 30 дней.",
    failed: "Не удалось отправить запрос. Попробуйте ещё раз.",
    deletedH: "Что удаляется",
    deleted: [
      "Профиль (имя, email, телефон, фото)",
      "Сообщения",
      "Бронирования",
      "Загруженные вами фото",
    ],
    keptH: "Что сохраняется",
    kept: "Платёжные записи хранятся столько, сколько требует закон для бухгалтерского и налогового учёта. Для других целей они не используются.",
    timeH: "Срок удаления",
    time: "Аккаунт и перечисленные выше данные удаляются в течение 30 дней с момента запроса.",
  },
  uz: {
    h: "Hamroh hisobini o'chirish",
    intro:
      "Bu sahifada Hamroh: Guides & Tours (Ark Labs MChJ) ilovasidagi hisobingizni va unga bog'liq ma'lumotlarni qanday o'chirish tushuntirilgan.",
    appH: "Ilovada o'chirish",
    appSteps: [
      "Hamroh ilovasini oching va hisobingizga kiring.",
      "Profil bo'limiga o'ting.",
      "«Hisobni o'chirish» tugmasini bosing va tasdiqlang.",
    ],
    formH: "Yoki so'rov yuboring",
    formSub:
      "Agar ilovani ocha olmasangiz, shu shaklni to'ldiring. Hisobingizni topishimiz uchun Hamroh hisobingizning email manzilini kiriting.",
    email: "Hisob emaili",
    reason: "Sabab (ixtiyoriy)",
    send: "O'chirishni so'rash",
    sent: "So'rovingiz yuborildi. Hisobni 30 kun ichida o'chiramiz.",
    failed: "So'rovni yuborib bo'lmadi. Qayta urinib ko'ring.",
    deletedH: "Nima o'chiriladi",
    deleted: [
      "Profil (ism, email, telefon, rasm)",
      "Xabarlar",
      "Bronlar",
      "Siz yuklagan rasmlar",
    ],
    keptH: "Nima saqlanadi",
    kept: "To'lov yozuvlari buxgalteriya va soliq hisobi uchun qonun talab qilgan muddat davomida saqlanadi. Ular boshqa maqsadlarda ishlatilmaydi.",
    timeH: "O'chirish muddati",
    time: "Hisob va yuqorida sanab o'tilgan ma'lumotlar so'rov yuborilgan kundan boshlab 30 kun ichida o'chiriladi.",
  },
} as const;

function DeleteAccountPage() {
  const { lang } = useI18n();
  const t = COPY[lang] ?? COPY.en;
  const submit = useServerFn(requestAccountDeletion);
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    try {
      const trimmed = reason.trim();
      await submit({ data: { email, ...(trimmed ? { reason: trimmed } : {}) } });
      setSent(true);
      setEmail("");
      setReason("");
    } catch {
      toast.error(t.failed);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 container mx-auto max-w-3xl px-4 py-12 md:py-16">
        <h1 className="font-display text-3xl md:text-4xl font-semibold">{t.h}</h1>
        <p className="mt-3 text-muted-foreground">{t.intro}</p>

        <div className="mt-8 space-y-8">
          <section>
            <h2 className="font-display text-lg font-semibold">{t.appH}</h2>
            <ol className="mt-2 list-decimal pl-5 space-y-1 text-foreground/80 leading-relaxed">
              {t.appSteps.map((s) => <li key={s}>{s}</li>)}
            </ol>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold">{t.formH}</h2>
            <p className="mt-2 text-foreground/80 leading-relaxed">{t.formSub}</p>
            {sent ? (
              <div role="status" className="mt-4 rounded-2xl bg-primary/10 p-6 text-primary">{t.sent}</div>
            ) : (
              <form onSubmit={onSubmit} className="mt-4 max-w-xl space-y-4">
                <input
                  required type="email" maxLength={255}
                  aria-label={t.email}
                  placeholder={t.email}
                  value={email} onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-12 rounded-xl border border-input bg-background px-4 text-sm"
                />
                <textarea
                  maxLength={1000} rows={4}
                  aria-label={t.reason}
                  placeholder={t.reason}
                  value={reason} onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm resize-none"
                />
                <button
                  type="submit" disabled={sending}
                  className="h-12 px-6 rounded-full bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
                >
                  {sending ? "…" : t.send}
                </button>
              </form>
            )}
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold">{t.deletedH}</h2>
            <ul className="mt-2 list-disc pl-5 space-y-1 text-foreground/80 leading-relaxed">
              {t.deleted.map((s) => <li key={s}>{s}</li>)}
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold">{t.keptH}</h2>
            <p className="mt-2 text-foreground/80 leading-relaxed">{t.kept}</p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold">{t.timeH}</h2>
            <p className="mt-2 text-foreground/80 leading-relaxed">{t.time}</p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
