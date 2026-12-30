import {
  Body, Button, Container, Head, Heading, Html, Img, Preview, Section, Text,
} from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BRAND, styles } from './_brand'
import { normalizeLocale, pick, type Locale } from './_i18n'

type Status = 'confirmed' | 'declined' | 'cancelled' | 'rescheduled'

interface Props {
  customerName?: string
  guideName?: string
  experience?: string
  date?: string
  startTime?: string
  newDate?: string
  newStartTime?: string
  reason?: string
  bookingUrl?: string
  pdfUrl?: string
  status: Status
  /** Hamroh cancelled, not the guide. */
  byHamroh?: boolean
  locale?: Locale | string
}

const T = {
  preview: {
    confirmed: { ru: 'Гид подтвердил ваше бронирование', uz: 'Gid bronni tasdiqladi', en: 'Your booking has been confirmed' },
    declined: { ru: 'Гид отклонил вашу заявку', uz: 'Gid arizani rad etdi', en: 'Your request was declined' },
    cancelled: { ru: 'Гид отменил бронирование', uz: 'Gid bronni bekor qildi', en: 'Your booking was cancelled' },
    rescheduled: { ru: 'Гид предлагает другое время экскурсии', uz: 'Gid boşqa vaqt taklif qilmoqda', en: 'Your guide proposes another time' },
  },
  byHamroh: { ru: 'Hamroh отменил ваше бронирование.', uz: 'Hamroh broningizni bekor qildi.', en: 'Hamroh cancelled this booking.' },
  heading: {
    confirmed: { ru: 'Бронирование подтверждено', uz: 'Bron tasdiqlandi', en: 'Booking confirmed' },
    declined: { ru: 'Заявка отклонена', uz: 'Ariza rad etildi', en: 'Request declined' },
    cancelled: { ru: 'Бронирование отменено', uz: 'Bron bekor qilindi', en: 'Booking cancelled' },
    rescheduled: { ru: 'Гид предлагает другое время', uz: 'Boşqa vaqt taklifi', en: 'Another time proposed' },
  },
  intro: {
    confirmed: { ru: (g?: string) => `${g ?? 'Гид'} подтвердил ваше бронирование. До встречи!`, uz: (g?: string) => `${g ?? 'Gid'} bronni tasdiqladi. Körişgunça!`, en: (g?: string) => `${g ?? 'Your guide'} confirmed your booking. See you soon!` },
    declined: { ru: (g?: string) => `К сожалению, ${g ?? 'гид'} не смог принять заявку. Попробуйте другого гида или другую дату.`, uz: (g?: string) => `Afsus, ${g ?? 'gid'} arizangizni qabul qila olmadi. Boşqa gid yoki sanani sinab köring.`, en: (g?: string) => `Unfortunately ${g ?? 'the guide'} can’t take this request. Please try a different guide or date.` },
    cancelled: { ru: (g?: string) => `${g ?? 'Гид'} был вынужден отменить ваше бронирование.`, uz: (g?: string) => `${g ?? 'Gid'} bronni bekor qilişga majbur böldi.`, en: (g?: string) => `${g ?? 'Your guide'} had to cancel this booking.` },
    rescheduled: { ru: (g?: string) => `${g ?? 'Гид'} предлагает новое время — ответьте в разделе «Мои брони».`, uz: (g?: string) => `${g ?? 'Gid'} yangi vaqt taklif qilmoqda — bronlaringiz bölimida javob bering.`, en: (g?: string) => `${g ?? 'Your guide'} proposes a new time — please answer in your bookings.` },
  },
  greet: { ru: (n?: string) => n ? `Здравствуйте, ${n}!` : 'Здравствуйте!', uz: (n?: string) => n ? `Assalomu alaykum, ${n}!` : 'Assalomu alaykum!', en: (n?: string) => n ? `Hi ${n},` : 'Hi,' },
  experience: { ru: 'Опыт', uz: 'Sayohat', en: 'Experience' },
  date: { ru: 'Дата', uz: 'Sana', en: 'Date' },
  newDate: { ru: 'Новая дата', uz: 'Yangi sana', en: 'New date' },
  at: { ru: 'в', uz: 'soat', en: 'at' },
  reason: { ru: 'Причина', uz: 'Sabab', en: 'Reason' },
  ctaOpen: { ru: 'Открыть бронирование', uz: 'Bronni oçiş', en: 'Open booking' },
  ctaBrowse: { ru: 'Найти другого гида', uz: 'Boşqa gid topiş', en: 'Find another guide' },
  ctaPdf: { ru: 'Скачать PDF-подтверждение', uz: 'PDF tasdiqni yuklab oliş', en: 'Download PDF confirmation' },
  thanks: { ru: 'Спасибо, что пользуетесь Hamroh.', uz: 'Hamrohdan foydalanganingiz uçun rahmat.', en: 'Thanks for using Hamroh.' },
  subject: {
    confirmed: { ru: 'Бронирование подтверждено — Hamroh', uz: 'Bron tasdiqlandi — Hamroh', en: 'Booking confirmed — Hamroh' },
    declined: { ru: 'Заявка отклонена — Hamroh', uz: 'Ariza rad etildi — Hamroh', en: 'Request declined — Hamroh' },
    cancelled: { ru: 'Бронирование отменено — Hamroh', uz: 'Bron bekor qilindi — Hamroh', en: 'Booking cancelled — Hamroh' },
    rescheduled: { ru: 'Гид предлагает другое время — Hamroh', uz: 'Gid boşqa vaqt taklif qilmoqda — Hamroh', en: 'Your guide proposes another time — Hamroh' },
  },
}

const Email = ({
  customerName, guideName, experience, date, startTime,
  newDate, newStartTime, reason, bookingUrl, pdfUrl, status, byHamroh, locale,
}: Props) => {
  const L = normalizeLocale(locale)
  const ours = byHamroh && status === 'cancelled'
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{pick(ours ? T.byHamroh : T.preview[status], L)}</Preview>
      <Body style={styles.main}>
        <Container style={styles.container}>
          <Img src={BRAND.logoUrl} alt="Hamroh" style={styles.logo} />
          <Heading style={styles.h1}>{pick(T.heading[status], L)}</Heading>
          <Text style={styles.text}>
            {pick(T.greet, L)(customerName)} {ours ? pick(T.byHamroh, L) : pick(T.intro[status], L)(guideName)}
          </Text>
          <Section style={card}>
            {experience && <Text style={row}><b>{pick(T.experience, L)}:</b> {experience}</Text>}
            {date && <Text style={row}><b>{pick(T.date, L)}:</b> {date}{startTime ? ` ${pick(T.at, L)} ${startTime}` : ''}</Text>}
            {newDate && status === 'rescheduled' && (
              <Text style={row}><b>{pick(T.newDate, L)}:</b> {newDate}{newStartTime ? ` ${pick(T.at, L)} ${newStartTime}` : ''}</Text>
            )}
            {reason && <Text style={row}><b>{pick(T.reason, L)}:</b> {reason}</Text>}
          </Section>
          {bookingUrl && (
            <Section style={{ textAlign: 'center' }}>
              <Button href={bookingUrl} style={styles.button}>
                {pick(status === 'declined' || status === 'cancelled' ? T.ctaBrowse : T.ctaOpen, L)}
              </Button>
            </Section>
          )}
          {pdfUrl && status === 'confirmed' && (
            <Section style={{ textAlign: 'center', marginTop: '12px' }}>
              <Button href={pdfUrl} style={{ ...styles.button, background: '#ffffff', color: BRAND.text, border: `1px solid ${BRAND.border}` }}>
                {pick(T.ctaPdf, L)}
              </Button>
            </Section>
          )}
          <Text style={styles.footer}>{pick(T.thanks, L)}</Text>
        </Container>
      </Body>
    </Html>
  )
}

const card = { ...styles.text, background: '#ffffff', border: `1px solid ${BRAND.border}`, borderRadius: '10px', padding: '16px 20px', margin: '8px 0 24px' } as const
const row = { margin: '4px 0', fontSize: '14px', color: BRAND.text, lineHeight: '1.6' } as const

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => {
    const L = normalizeLocale(d?.locale)
    const status = (d?.status as Status) ?? 'confirmed'
    return pick(T.subject[status], L)
  },
  displayName: 'Booking status update (client)',
  previewData: {
    customerName: 'Алексей', guideName: 'Мария',
    experience: 'Прогулка по Старому городу', date: '2026-06-15', startTime: '10:00',
    bookingUrl: 'https://hamrohim.com/my-bookings', status: 'confirmed', locale: 'ru',
  },
} satisfies TemplateEntry
