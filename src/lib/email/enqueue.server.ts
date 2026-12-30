import type { SupabaseClient } from '@supabase/supabase-js'
import { sendTemplateEmail } from '@/lib/email-templates/send-email'
import { normalizeLocale } from '@/lib/email-templates/_i18n'
import { bookingTitle } from '@/lib/booking-pdf-i18n'

export interface EnqueueOptions {
  supabase: SupabaseClient
  templateName: string
  recipientEmail: string
  templateData?: Record<string, any>
  idempotencyKey: string
  replyTo?: string
}

async function logSend(
  supabase: SupabaseClient,
  row: { template_name: string; recipient_email: string; status: 'sent' | 'suppressed' | 'failed'; error_message?: string },
) {
  const { error } = await supabase.from('email_send_log').insert({ message_id: null, ...row })
  if (error) console.error('email_send_log insert failed', { code: error.code, message: error.message })
}

/** Bookings keep "10:00:00" and "Tour (Russian)": a letter says 10:00 and names the language in the reader's own. */
function forReader(data: Record<string, any>): Record<string, any> {
  const l = normalizeLocale(data.locale)
  const out = { ...data }
  for (const k of ['startTime', 'newStartTime']) if (typeof out[k] === 'string') out[k] = out[k].slice(0, 5)
  for (const k of ['experience', 'bookingExperience']) if (typeof out[k] === 'string') out[k] = bookingTitle(out[k], l)
  if (Array.isArray(out.lines)) out.lines = out.lines.map((x) => (typeof x === 'string' ? bookingTitle(x, l) : x))
  return out
}

/**
 * Sends a registered app email through Lovable's managed delivery and records
 * the outcome in email_send_log. Returns true when the email was sent.
 */
export async function enqueueTransactionalEmail(opts: EnqueueOptions): Promise<boolean> {
  const { supabase, templateName, recipientEmail, idempotencyKey, replyTo } = opts
  const templateData = forReader(opts.templateData ?? {})
  try {
    const result = await sendTemplateEmail(templateName, recipientEmail, { templateData, idempotencyKey, ...(replyTo ? { replyTo } : {}) })
    if (!result.sent) {
      await logSend(supabase, { template_name: templateName, recipient_email: recipientEmail, status: 'suppressed' })
      return false
    }
    await logSend(supabase, { template_name: templateName, recipient_email: recipientEmail, status: 'sent' })
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('Failed to send email', templateName, message)
    await logSend(supabase, { template_name: templateName, recipient_email: recipientEmail, status: 'failed', error_message: message })
    return false
  }
}
