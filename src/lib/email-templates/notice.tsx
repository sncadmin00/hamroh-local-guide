import {
  Body, Button, Container, Head, Heading, Html, Img, Preview, Section, Text,
} from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BRAND, styles } from './_brand'
import { normalizeLocale, pick, type Locale } from './_i18n'

/** One short letter for every notice that has no template of its own. */
interface Props {
  title?: string
  lines?: string[]
  code?: string
  url?: string
  locale?: Locale | string
}

const T = {
  open: { ru: 'Открыть', uz: 'Ochish', en: 'Open' },
  footer: { ru: 'Команда Hamroh', uz: 'Hamroh jamoasi', en: 'The Hamroh team' },
}

const Email = ({ title, lines = [], code, url, locale }: Props) => {
  const L = normalizeLocale(locale)
  return (
    <Html lang={L} dir="ltr">
      <Head />
      <Preview>{lines[0] ?? title ?? 'Hamroh'}</Preview>
      <Body style={styles.main}>
        <Container style={styles.container}>
          <Img src={BRAND.logoUrl} alt="Hamroh" style={styles.logo} />
          <Heading style={styles.h1}>{title}</Heading>
          {code && <Text style={styles.code}>{code}</Text>}
          {lines.map((x, i) => <Text key={i} style={styles.text}>{x}</Text>)}
          {url && (
            <Section style={{ textAlign: 'center' }}>
              <Button href={url} style={styles.button}>{pick(T.open, L)}</Button>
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
  subject: (d: Record<string, any>) => `${d?.title ?? 'Hamroh'} — Hamroh`,
  displayName: 'Notice',
  previewData: { title: 'Тур опубликован', lines: ['Самарканд за один день'], url: 'https://hamrohim.com/guide', locale: 'ru' },
} satisfies TemplateEntry
