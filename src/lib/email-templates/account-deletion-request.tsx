import {
  Body, Container, Head, Heading, Html, Img, Preview, Section, Text,
} from '@react-email/components'
import type { TemplateEntry } from './registry'
import { BRAND, styles } from './_brand'

interface Props {
  email?: string
  reason?: string
  requestedAt?: string
}

const Email = ({ email, reason, requestedAt }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Account deletion request from the Hamroh website</Preview>
    <Body style={styles.main}>
      <Container style={styles.container}>
        <Img src={BRAND.logoUrl} alt="Hamroh" style={styles.logo} />
        <Heading style={styles.h1}>Account deletion request</Heading>
        <Text style={styles.text}>
          Someone asked to delete their Hamroh account through the form on hamrohim.com/delete-account.
          Confirm that the request comes from the account owner, then delete the account within 30 days.
        </Text>
        <Section style={card}>
          <Text style={row}><b>Email:</b> {email || 'not provided'}</Text>
          <Text style={row}><b>Reason:</b> {reason || 'not provided'}</Text>
          {requestedAt && <Text style={row}><b>Requested:</b> {requestedAt}</Text>}
        </Section>
        <Text style={styles.footer}>Hamroh</Text>
      </Container>
    </Body>
  </Html>
)

const card = { ...styles.text, background: '#ffffff', border: `1px solid ${BRAND.border}`, borderRadius: '10px', padding: '16px 20px', margin: '8px 0 24px' } as const
const row = { margin: '4px 0', fontSize: '14px', color: BRAND.text, lineHeight: '1.6' } as const

export const template = {
  component: Email,
  subject: 'Account deletion request — Hamroh',
  displayName: 'Account deletion request (admin)',
  to: 'admin@runonark.com',
  previewData: {
    email: 'traveler@example.com',
    reason: 'I no longer use the app.',
    requestedAt: '2026-12-18 20:45 UTC',
  },
} satisfies TemplateEntry
