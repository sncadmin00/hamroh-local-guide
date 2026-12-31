import {
  Body, Button, Container, Head, Heading, Html, Img, Preview, Section, Text,
} from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BRAND, styles } from './_brand'
import { normalizeLocale, pick, type Locale } from './_i18n'

type Status = 'approved' | 'rejected' | 'certificate'

interface Props {
  fullName?: string
  status?: Status | string
  portalUrl?: string
  reason?: string
  locale?: Locale | string
}

const T = {
  certificate: {
    ru: 'Пришлите сертификат гида',
    uz: 'Gid sertifikatini yuboring',
    en: 'Please send your guide certificate',
  },
  bodyCertificate: {
    ru: 'Без сертификата мы не можем принять вашу заявку. Добавьте фото или PDF, анкету заново заполнять не нужно.',
    uz: 'Sertifikatsiz arizangizni qabul qila olmaymiz. Surat yoki PDF qöşing, anketani qayta töldiriş şart emas.',
    en: 'We cannot accept your application without it. Add a photo or PDF, there is no need to fill in the form again.',
  },
  ctaCertificate: { ru: 'Добавить сертификат', uz: 'Sertifikat qöşiş', en: 'Add the certificate' },
  reason: { ru: 'Причина', uz: 'Sababi', en: 'Reason' },
  previewApproved: {
    ru: 'Ваша заявка гида одобрена',
    uz: 'Gid arizangiz tasdiqlandi',
    en: 'Your guide application is approved',
  },
  previewRejected: {
    ru: 'Решение по вашей заявке гида',
    uz: 'Gid arizangiz böyiça qaror',
    en: 'Update on your guide application',
  },
  headingApproved: {
    ru: 'Поздравляем — заявка одобрена!',
    uz: 'Tabriklaymiz — arizangiz tasdiqlandi!',
    en: 'Congrats — you’re approved!',
  },
  headingRejected: {
    ru: 'К сожалению, в этот раз не подошло',
    uz: 'Afsuski, bu safar mos kelmadi',
    en: 'Not a fit this time',
  },
  greet: {
    ru: (n?: string) => (n ? `Здравствуйте, ${n}!` : 'Здравствуйте!'),
    uz: (n?: string) => (n ? `Assalomu alaykum, ${n}!` : 'Assalomu alaykum!'),
    en: (n?: string) => (n ? `Hi ${n},` : 'Hi,'),
  },
  bodyApproved: {
    ru: 'Документы проверены, вы проверенный гид. Заполните профиль, добавьте первый тур и свободные дни. Туристы увидят вас, когда мы одобрим первый тур.',
    uz: 'Hujjatlaringiz tekşirildi, siz tekşirilgan gidsiz. Profilni töldiring, birinçi tur va boş kunlarni qöşing. Birinçi turingizni tasdiqlaganimizdan keyin sayyohlar sizni köradi.',
    en: 'Your documents are checked, you are a Verified guide. Complete your profile, add your first tour and free days. Travellers will see you once we approve your first tour.',
  },
  bodyRejected: {
    ru: 'Спасибо за интерес к Hamroh. К сожалению, на этом этапе мы не можем одобрить вашу заявку. Вы можете обновить анкету (опыт, портфолио) и отправить её повторно — мы будем рады пересмотреть.',
    uz: 'Hamrohga qiziqqaningiz uçun rahmat. Afsuski, hozirça arizangizni tasdiqlay olmadik. Anketani (tajriba, portfolio) yangilab, qayta yuborişingiz mumkin — biz qayta körib çiqamiz.',
    en: 'Thanks for your interest in Hamroh. We’re unable to approve your application right now. Feel free to update your profile (experience, portfolio) and resubmit — we’ll happily review again.',
  },
  ctaApproved: { ru: 'Открыть кабинет гида', uz: 'Gid kabineti', en: 'Open guide portal' },
  ctaRejected: { ru: 'Обновить заявку', uz: 'Arizani yangilaş', en: 'Update application' },
  footer: { ru: 'Команда Hamroh', uz: 'Hamroh jamoasi', en: 'The Hamroh team' },
  subjectApproved: {
    ru: 'Ваша заявка гида одобрена — Hamroh',
    uz: 'Gid arizangiz tasdiqlandi — Hamroh',
    en: 'Your guide application is approved — Hamroh',
  },
  subjectRejected: {
    ru: 'Решение по вашей заявке гида — Hamroh',
    uz: 'Gid arizangiz böyiça qaror — Hamroh',
    en: 'Update on your guide application — Hamroh',
  },
}

const Email = ({ fullName, status, portalUrl, reason, locale }: Props) => {
  const L = normalizeLocale(locale)
  const approved = status === 'approved'
  const cert = status === 'certificate'
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{pick(cert ? T.certificate : approved ? T.previewApproved : T.previewRejected, L)}</Preview>
      <Body style={styles.main}>
        <Container style={styles.container}>
          <Img src={BRAND.logoUrl} alt="Hamroh" style={styles.logo} />
          <Heading style={styles.h1}>
            {pick(cert ? T.certificate : approved ? T.headingApproved : T.headingRejected, L)}
          </Heading>
          <Text style={styles.text}>{pick(T.greet, L)(fullName)}</Text>
          <Text style={styles.text}>
            {pick(cert ? T.bodyCertificate : approved ? T.bodyApproved : T.bodyRejected, L)}
          </Text>
          {status === 'rejected' && reason && (
            <Text style={styles.text}><b>{pick(T.reason, L)}:</b> {reason}</Text>
          )}
          {portalUrl && (
            <Section style={{ textAlign: 'center' }}>
              <Button href={portalUrl} style={styles.button}>
                {pick(cert ? T.ctaCertificate : approved ? T.ctaApproved : T.ctaRejected, L)}
              </Button>
            </Section>
          )}
          <Text style={styles.footer}>{pick(T.footer, L)}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: Email,
  subject: (d: Record<string, any>) =>
    pick(
      d?.status === 'certificate' ? T.certificate : d?.status === 'approved' ? T.subjectApproved : T.subjectRejected,
      normalizeLocale(d?.locale),
    ),
  displayName: 'Guide application status',
  previewData: {
    fullName: 'Мария Каримова',
    status: 'approved',
    portalUrl: 'https://hamrohim.com/guide',
    locale: 'ru',
  },
} satisfies TemplateEntry
