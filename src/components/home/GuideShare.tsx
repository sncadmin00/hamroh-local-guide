import { useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { getTripLink, listGuideTexts, removeTripPhoto, saveGuideText, uploadTripPhoto, type GuideText } from "@/lib/guide-trip.functions";
import { T, at, dayName, hm, message, people, useRefresh, type Booking } from "./cabinet-parts";
import { Photo, type L } from "./shared";
import { inviteText, langOf, placeText, send, site, titleOf } from "./share";

export const S = {
  share: { en: "Share", ru: "Поделиться", uz: "Ulashish" },
  who: { en: "Send to whom?", ru: "Кому отправить?", uz: "Kimga yuboramiz?" },
  guest: { en: "The traveller", ru: "Туристу", uz: "Sayyohga" },
  guestText: { en: "Invitation: time, place, what to bring", ru: "Приглашение: время, место, что взять", uz: "Taklif: vaqt, joy, nima olish kerak" },
  driver: { en: "A driver or restaurant", ru: "Водителю или ресторану", uz: "Haydovchi yoki restoranga" },
  driverText: { en: "Without the price or traveller's contacts", ru: "Без цены и контактов туриста", uz: "Narx va sayyoh aloqasisiz" },
  bring: { en: "What to bring", ru: "Что взять с собой", uz: "Nima olish kerak" },
  bringHint: { en: "Comfortable shoes, some cash", ru: "Удобная обувь, немного наличных", uz: "Qulay poyabzal, ozroq naqd pul" },
  send: { en: "Send", ru: "Отправить", uz: "Yuborish" },
  meet: { en: "Meeting point", ru: "Встреча", uz: "Uchrashuv" },
  noMeet: { en: "The tour has no meeting point yet. Add it in «My tours».", ru: "В туре не указано место встречи. Добавьте его в «Моих турах».", uz: "Turda uchrashuv joyi yo'q. Uni «Turlarim»da qo'shing." },
  after: { en: "Page to remember the tour", ru: "Страница на память", uz: "Esdalik sahifasi" },
  photo: { en: "Add a group photo", ru: "Добавить общее фото", uz: "Umumiy surat qo'shish" },
  photoNew: { en: "Change photo", ru: "Заменить фото", uz: "Suratni almashtirish" },
  photoDel: { en: "Remove", ru: "Убрать", uz: "Olib tashlash" },
  photoText: { en: "Only people with the link will see it", ru: "Увидят только те, у кого есть ссылка", uz: "Faqat havolasi borlar ko'radi" },
  photoBad: { en: "Could not open this photo. Try another one.", ru: "Не удалось открыть фото. Попробуйте другое.", uz: "Suratni ochib bo'lmadi. Boshqasini tanlang." },
  words: { en: "A few words from you", ru: "Пара слов от вас", uz: "Sizdan bir-ikki so'z" },
  wordsText: { en: "Here are our photo and a few words about the tour:", ru: "Наше фото и пара слов о туре:", uz: "Suratimiz va tur haqida bir-ikki so'z:" },
} satisfies Record<string, L>;

export const endOf = (b: Booking) => (b.start_time ? Date.parse(`${b.date}T${hm(b.start_time)}:00+05:00`) + Number(b.duration_minutes ?? 120) * 60000 : at(b.date) + 86400000);
export const isOver = (b: Booking) => b.status === "completed" || (b.status === "confirmed" && endOf(b) < Date.now());

export function useTexts(owner: string) {
  const fn = useServerFn(listGuideTexts), save = useServerFn(saveGuideText), refresh = useRefresh();
  const q = useQuery({ queryKey: ["cabinet", owner, "texts"], queryFn: () => fn() });
  return {
    ready: q.data !== undefined,
    failed: q.isError,
    get: (kind: GuideText["kind"], key: string) => q.data?.find((t) => t.kind === kind && t.key === key)?.text ?? "",
    save: async (kind: GuideText["kind"], key: string, text: string) => {
      try { await save({ data: { kind, key, text: text.trim() } }); await refresh(); return true; }
      catch (e) { toast.error(message(e)); return false; }
    },
  };
}
export type Texts = ReturnType<typeof useTexts>;

function useLink(b: Booking) {
  const fn = useServerFn(getTripLink);
  return useQuery({ queryKey: ["cabinet", "link", b.id], queryFn: () => fn({ data: { booking_id: b.id } }), staleTime: 3600000 });
}
/** Forms open only over loaded texts: an empty field saved too early would erase what the guide wrote. */
export function WithTexts({ texts, children }: { texts: Texts; children: () => ReactNode }) {
  const { lang } = useI18n();
  return texts.ready ? <>{children()}</> : texts.failed ? <p role="alert" className="gs-er">{T.failed[lang]}</p> : null;
}
const Failed = ({ e }: { e: unknown }) => (e ? <p role="alert" className="gs-er">{message(e)}</p> : null);

/** Before the tour: an invitation for the traveller, or just the facts for a driver. */
export const ShareBooking = (p: { b: Booking; texts: Texts; back: () => void }) => <WithTexts texts={p.texts}>{() => <ShareForm {...p} />}</WithTexts>;
function ShareForm({ b, texts, back }: { b: Booking; texts: Texts; back: () => void }) {
  const { lang } = useI18n();
  const [to, setTo] = useState<"guest" | "driver" | null>(null);
  const link = useLink(b);
  const [bring, setBring] = useState(() => texts.get("bring", b.id));
  const url = link.data ? `${site()}/trip/${link.data.code}` : "";
  const theirs = langOf(b.language);

  if (!to) {
    return (
      <div className="gs">
        <b>{S.who[lang]}</b>
        <button type="button" className="gs-to" onClick={() => setTo("guest")}><b>{S.guest[lang]}</b>{S.guestText[lang]}</button>
        <button type="button" className="gs-to" onClick={() => setTo("driver")}><b>{S.driver[lang]}</b>{S.driverText[lang]}</button>
        <button type="button" className="hc-ln" onClick={back}>{T.back[lang]}</button>
      </div>
    );
  }
  const go = async () => {
    // Saved alongside: waiting for it first would make phones refuse the share sheet.
    if (to === "guest" && bring.trim() !== texts.get("bring", b.id)) void texts.save("bring", b.id, bring);
    if (await send(lang, to === "guest" ? { text: inviteText(b, theirs), url } : { text: placeText(b, lang) })) back();
  };
  return (
    <div className="gs">
      <div className="gs-msg">
        {to === "guest" ? (
          <>
            <div className="gs-inv"><Photo src={b.tours?.cover_url} name={b.experience} /><p>{b.customer_name.trim().split(/\s+/)[0]}<b>{dayName(b.date, theirs)}{b.start_time ? `, ${hm(b.start_time)}` : ""}</b></p></div>
            <p>{titleOf(b.tours, theirs, b.experience)}</p>
          </>
        ) : (
          <p><b>{dayName(b.date, lang)}{b.start_time ? `, ${hm(b.start_time)}` : ""}</b><br />{people(b.guests, lang)}{b.tours?.meeting_point ? <><br />{S.meet[lang]}: {b.tours.meeting_point}</> : null}</p>
        )}
      </div>
      {b.tours && !b.tours.meeting_point ? <p className="gs-er">{S.noMeet[lang]}</p> : null}
      {to === "guest" ? <label className="gs-l">{S.bring[lang]}<textarea rows={2} maxLength={500} placeholder={S.bringHint[lang]} value={bring} onChange={(e) => setBring(e.target.value)} /></label> : null}
      <Failed e={to === "guest" ? link.error : null} />
      <button type="button" className="hh-btn" disabled={to === "guest" && !url} onClick={go}>{S.send[lang]}</button>
      <button type="button" className="hc-ln" onClick={() => setTo(null)}>{T.back[lang]}</button>
    </div>
  );
}

/** After the tour: group photo, a few words, link to the page. */
export const AfterTour = (p: { b: Booking; texts: Texts; back?: () => void }) => <WithTexts texts={p.texts}>{() => <AfterForm {...p} />}</WithTexts>;
function AfterForm({ b, texts, back }: { b: Booking; texts: Texts; back?: () => void }) {
  const { lang } = useI18n();
  const link = useLink(b);
  const [words, setWords] = useState(() => texts.get("words", b.id));
  const client = useQueryClient();
  const setPhoto = (photo: string | null) => client.setQueryData(["cabinet", "link", b.id], (o: { code: string } | undefined) => (o ? { ...o, photo } : o));
  const [busy, setBusy] = useState(false);
  const upload = useServerFn(uploadTripPhoto), remove = useServerFn(removeTripPhoto);
  const shown = link.data?.photo ?? null;
  const url = link.data ? `${site()}/trip/${link.data.code}` : "";
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(message(e)); } finally { setBusy(false); }
  };
  const pick = (f: File | undefined) => f && run(async () => {
    const { shrink } = await import("./cards");
    const jpeg = await shrink(f).catch(() => { throw new Error(S.photoBad[lang]); });
    setPhoto((await upload({ data: { booking_id: b.id, jpeg } })).photo);
  });
  const go = async () => {
    if (words.trim() !== texts.get("words", b.id)) void texts.save("words", b.id, words);
    const theirs = langOf(b.language);
    if (await send(lang, { text: S.wordsText[theirs], url })) back?.();
  };
  return (
    <div className="gs">
      {shown ? <img className="gs-ph" src={shown} alt="" /> : null}
      <div className={shown ? "gs-2" : undefined}>
        <label className={`gs-file${shown ? " s" : ""}`} aria-busy={busy}>
          <input type="file" accept="image/*" disabled={busy || !link.data} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
          <b>{shown ? S.photoNew[lang] : S.photo[lang]}</b>{shown ? null : S.photoText[lang]}
        </label>
        {shown ? <button type="button" className="hc-ln" disabled={busy} onClick={() => run(async () => { await remove({ data: { code: link.data!.code } }); setPhoto(null); })}>{S.photoDel[lang]}</button> : null}
      </div>
      <label className="gs-l">{S.words[lang]}<textarea rows={3} maxLength={500} value={words} onChange={(e) => setWords(e.target.value)} /></label>
      <Failed e={link.error} />
      <button type="button" className="hh-btn" disabled={!url || busy} onClick={go}>{S.send[lang]}</button>
      {back ? <button type="button" className="hc-ln" onClick={back}>{T.back[lang]}</button> : null}
    </div>
  );
}
