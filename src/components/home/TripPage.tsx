import { meetingPlace } from "@/lib/meeting-place";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ReviewForm } from "@/components/ReviewForm";
import { supabase } from "@/integrations/supabase/client";
import { removeTripPhoto, type Trip } from "@/lib/guide-trip.functions";
import { useI18n, type Lang } from "@/lib/i18n";
import { dayName, message, people, today } from "./cabinet-parts";
import { languageName } from "./detail-shared";
import { MeetMap } from "./MeetMap";
import { CITY, Photo, firstName, plain, type L } from "./shared";
import { download, langOf, send, site, titleOf } from "./share";
import "./trip.css";

export const T = {
  invites: { en: "your guide is", ru: "ваш гид", uz: "gidingiz" },
  today: { en: "Today", ru: "Сегодня", uz: "Bugun" },
  tomorrow: { en: "Tomorrow", ru: "Уже завтра", uz: "Ertaga" },
  iam: { en: "I am", ru: "Меня зовут", uz: "Ismim" },
  speak: { en: "We will speak", ru: "Язык тура:", uz: "Tur tili:" },
  meet: { en: "Where we meet", ru: "Где встречаемся", uz: "Qayerda uçraşamiz" },
  bring: { en: "What to bring", ru: "Что взять с собой", uz: "Nima oliş kerak" },
  wear: { en: "What to wear", ru: "Что надеть", uz: "Nima kiyiş kerak" },
  near: { en: "Near the tour", ru: "Рядом с туром", uz: "Tur yaqinida" },
  ics: { en: "Add to calendar", ru: "Добавить в календарь", uz: "Taqvimga qöşiş" },
  write: { en: "Message the guide", ru: "Написать гиду", uz: "Gidga yoziş" },
  your: { en: "your guide", ru: "ваш гид", uz: "gidingiz" },
  and: { en: "and", ru: "и", uz: "va" },
  saw: { en: "What the tour was about", ru: "Что было на туре", uz: "Turda nimalar böldi" },
  friends: { en: "Send to friends", ru: "Отправить друзьям", uz: "Döstlarga yuboriş" },
  story: { en: "Picture for stories", ru: "Открытка для сториз", uz: "Storis uçun surat" },
  drop: { en: "Remove the photo", ru: "Убрать фото", uz: "Suratni olib taşlaş" },
  dropAsk: { en: "Remove the photo for everyone who has this link?", ru: "Убрать фото у всех, у кого есть эта ссылка?", uz: "Surat havolasi bor hamma uçun olib taşlansinmi?" },
  dropped: { en: "Photo removed", ru: "Фото убрано", uz: "Surat olib taşlandi" },
  how: { en: "How was the tour?", ru: "Как прошёл тур?", uz: "Tur qanday ötdi?" },
  login: { en: "Sign in to leave a review", ru: "Войти и оставить отзыв", uz: "Kirib şarh qoldiriş" },
  off: { en: "This tour was cancelled", ru: "Этот тур отменён", uz: "Bu tur bekor qilingan" },
  moving: { en: "The guide suggested another time. Once you agree, the new time will appear here.", ru: "Гид предложил другое время. Когда вы согласитесь, оно появится здесь.", uz: "Gid boşqa vaqt taklif qildi. Rozi bölsangiz, yangi vaqt şu yerda körinadi." },
  none: { en: "The page was not found", ru: "Страница не найдена", uz: "Sahifa topilmadi" },
  more: { en: "See other tours", ru: "Посмотреть другие туры", uz: "Boşqa turlarni köriş" },
  home: { en: "Local guides of Uzbekistan", ru: "Местные гиды Узбекистана", uz: "Özbekistonning mahalliy gidlari" },
} satisfies Record<string, L>;

const left = (date: string, lang: Lang) => {
  const n = Math.round((Date.parse(date) - Date.parse(today())) / 86400000);
  if (n <= 0) return T.today[lang];
  if (n === 1) return T.tomorrow[lang];
  const ru = n % 10 === 1 && n % 100 !== 11 ? `Остался ${n} день` : `Осталось ${n} ${n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? "дня" : "дней"}`;
  return { ru, uz: `${n} kun qoldi`, en: `In ${n} days` }[lang];
};

const ics = (t: Trip, title: string, lang: Lang) => {
  const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n"), z = (ms: number) => `${new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
  const s = Date.parse(`${t.date}T${t.time ?? "00:00"}:00+05:00`), d = t.date.replace(/-/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hamroh//Trip", "BEGIN:VEVENT", `UID:${t.id}@hamrohim.com`, `DTSTAMP:${z(Date.now())}`,
    ...(t.time ? [`DTSTART:${z(s)}`, `DTEND:${z(s + t.minutes * 60000)}`] : [`DTSTART;VALUE=DATE:${d}`]),
    `SUMMARY:${esc(title)}`, ...(t.tour?.meeting_point ? [`LOCATION:${esc(meetingPlace(t.tour, lang))}`] : []), `DESCRIPTION:${esc(`${firstName(t.guide.name)}, Hamroh`)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
};

/** White over a photo, teal on the light parts. */
const Logo = ({ dark }: { dark?: boolean }) => <Link to="/" className="tp-logo">{dark ? <picture><source media="(max-width:800px)" srcSet="/hm/logo-w.svg" /><img src="/hm/logo-t.svg" alt="Hamroh" /></picture> : <img src="/hm/logo-t.svg" alt="Hamroh" />}</Link>;
const Foot = ({ lang }: { lang: Lang }) => <footer><Logo /><span>{T.home[lang]}</span></footer>;

export function TripPage({ trip, code }: { trip: Trip | null; code: string }) {
  const { lang: chosen } = useI18n();
  const [saved, setSaved] = useState(false);
  useEffect(() => { try { setSaved(!!localStorage.getItem("lang")); } catch { /* private mode */ } }, []);
  // The tour's language, unless the visitor has picked another one on the site.
  const lang = saved || !trip ? chosen : langOf(trip.language);
  if (!trip || trip.state === "cancelled" || trip.state === "moving") {
    return (
      <div className="tp">
        <header className="tp-hero no"><Logo /><div><h1 className={trip?.state === "moving" ? "s" : undefined}>{!trip ? T.none[lang] : trip.state === "moving" ? T.moving[lang] : T.off[lang]}</h1>{trip?.state === "moving" ? null : <Link to="/tours" className="tp-btn">{T.more[lang]}</Link>}</div></header>
      </div>
    );
  }
  return <div className="tp" lang={lang}>{trip.state === "before" ? <Before t={trip} lang={lang} /> : <After t={trip} lang={lang} code={code} />}<Foot lang={lang} /></div>;
}

function Before({ t, lang }: { t: Trip; lang: Lang }) {
  const title = titleOf(t.tour, lang, t.experience), name = firstName(t.guide.name);
  const wear = t.tour?.[`wear_${lang}`] || t.tour?.wear;
  return (
    <>
      <header className="tp-hero">
        <img className="p" src={t.tour?.cover_url || CITY[t.city]?.img || CITY.tashkent!.img} alt="" />
        <Link to="/" className="tp-logo"><img src="/hm/logo-w.svg" alt="Hamroh" /></Link>
        <div><p className="tp-who">{t.guest}, {T.invites[lang]} {name}</p><h1>{title}</h1><p className="tp-when"><span>{dayName(t.date, lang)}{t.time ? `, ${t.time}` : ""}</span><em>{left(t.date, lang)}</em></p></div>
      </header>
      <main>
        <section className="tp-g"><Photo src={t.guide.photo_url} name={t.guide.name} /><div><h2>{T.iam[lang]} {name}</h2><p>{people(t.guests, lang)}{t.language ? `. ${T.speak[lang]} ${languageName(t.language, lang)}` : ""}</p></div></section>
        <div>
          {t.tour?.meeting_point || t.tour?.meeting_lat ? <section className="tp-r"><h2>{T.meet[lang]}</h2>{t.tour.meeting_point ? <p>{meetingPlace(t.tour, lang)}</p> : null}<MeetMap lat={t.tour?.meeting_lat} lng={t.tour?.meeting_lng} lang={lang} /></section> : null}
          {wear ? <section className="tp-r"><h2>{T.wear[lang]}</h2><p>{wear}</p></section> : null}
          {t.bring ? <section className="tp-r"><h2>{T.bring[lang]}</h2><p>{t.bring}</p></section> : null}
          <div className="tp-b">
            <button type="button" className="tp-btn" onClick={() => download(new Blob([ics(t, title, lang)], { type: "text/calendar;charset=utf-8" }), "hamroh.ics")}>{T.ics[lang]}</button>
            {t.account ? <Link to="/messages/$bookingId" params={{ bookingId: t.id }} className="tp-btn ln">{T.write[lang]}</Link> : null}
          </div>
        </div>
      </main>
    </>
  );
}

/** Only the traveller who booked can review; everybody else simply doesn't see the form. */
function useReviewer(t: Trip) {
  const [who, setWho] = useState<"owner" | "guest" | null>(null);
  useEffect(() => {
    let on = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return on && setWho(t.account ? "guest" : null);
      const { data: mine } = await supabase.from("bookings").select("id").eq("id", t.id).eq("user_id", uid).maybeSingle();
      if (on) setWho(mine ? "owner" : null);
    })().catch(() => {});
    return () => { on = false; };
  }, [t.id, t.account]);
  return who;
}

function After({ t, lang, code }: { t: Trip; lang: Lang; code: string }) {
  const title = titleOf(t.tour, lang, t.experience), name = firstName(t.guide.name);
  const remove = useServerFn(removeTripPhoto);
  const [photo, setPhoto] = useState(t.photo), [busy, setBusy] = useState(false);
  const who = useReviewer(t);
  const h = t.tour?.[`highlights_${lang}`], saw = (h?.length ? h : t.tour?.highlights ?? []).map((s) => plain(s).replace(/^[\s\-–•]+/, "")).filter(Boolean);
  const date = `${dayName(t.date, lang)} ${t.date.slice(0, 4)}`, names = `${t.guest} ${T.and[lang]} ${name}`, place = CITY[t.city]?.name[lang];
  const story = async () => {
    setBusy(true);
    try { const { storyCard } = await import("./cards"); download(await storyCard({ photo: photo ?? t.tour?.cover_url ?? null, title, date: [place, date].filter(Boolean).join(", "), names }), "hamroh.jpg"); }
    catch (e) { toast.error(message(e)); } finally { setBusy(false); }
  };
  const drop = async () => {
    if (!window.confirm(T.dropAsk[lang])) return;
    try { await remove({ data: { code } }); setPhoto(null); toast.success(T.dropped[lang]); } catch (e) { toast.error(message(e)); }
  };
  return (
    <>
      <header className={`tp-hero af${photo ? "" : " bare"}`}>
        <img className="p" src={photo ?? (t.tour?.cover_url || CITY[t.city]?.img || CITY.tashkent!.img)} alt="" ref={(e) => { if (photo && e?.complete && !e.naturalWidth) setPhoto(null); }} onError={() => setPhoto(null)} />
        <Logo dark />
        <div><p className="tp-who">{[place, date].filter(Boolean).join(", ")}</p><h1>{title}</h1><p className="tp-w">{names}</p></div>
      </header>
      {t.words ? <section className="tp-say"><Photo src={t.guide.photo_url} name={t.guide.name} /><div><p>«{t.words}»</p><span>{name}, {T.your[lang]}</span></div></section> : null}
      {saw.length ? <section className="tp-saw"><h2>{T.saw[lang]}</h2><ul>{saw.map((s) => <li key={s}>{s}</li>)}</ul></section> : null}
      {t.near.length ? <section className="tp-near"><h2>{T.near[lang]}</h2><div>{t.near.map((p) => <figure key={p.photo}><img src={p.photo} alt="" loading="lazy" style={{ objectPosition: p.pos || undefined }} /><figcaption>{p.name[lang] || p.name.ru}</figcaption></figure>)}</div></section> : null}
      <div className="tp-sh">
        <button type="button" className="tp-btn" onClick={() => void send(lang, { text: title, url: `${site()}/trip/${code}` })}>{T.friends[lang]}</button>
        <button type="button" className="tp-btn ln" disabled={busy} onClick={() => void story()}>{T.story[lang]}</button>
        {photo ? <button type="button" className="tp-x" onClick={() => void drop()}>{T.drop[lang]}</button> : null}
      </div>
      {who ? <section className="tp-rv"><h2>{T.how[lang]}</h2>{who === "owner" ? <ReviewForm bookingId={t.id} guideName={name} lang={lang} /> : <Link to="/login" search={{ redirect: `/trip/${code}` } as never} className="tp-btn ln">{T.login[lang]}</Link>}</section> : null}
    </>
  );
}
