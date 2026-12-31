import { supabaseAdmin } from '@/integrations/supabase/client.server'
import { enqueueTransactionalEmail } from './enqueue.server'

/** Accounts created through Telegram have a technical address nobody reads. */
const real = (email: string | null | undefined) => (email && !email.endsWith('@telegram.hamrohim.com') ? email : null)

/** The address of the account itself. Codes for money go only here. */
export async function accountEmail(userId: string) {
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId)
  return real(data?.user?.email)
}

export interface Notice {
  title: string
  lines?: (string | null | undefined)[]
  code?: string
  url?: string
  locale?: string | null
  /** The same key is never sent twice. */
  key: string
}

export const sendNotice = (to: string, { key, lines, ...data }: Notice) =>
  enqueueTransactionalEmail({
    supabase: supabaseAdmin,
    templateName: 'notice',
    recipientEmail: to,
    templateData: { ...data, lines: (lines ?? []).filter(Boolean) },
    idempotencyKey: key,
  })

/** Writes to a guide: the address for notices if there is one, otherwise the account. Never throws. */
export async function emailGuide(userId: string, notice: Notice): Promise<boolean> {
  try {
    const { data } = await supabaseAdmin.from('guides').select('notification_email').eq('user_id', userId).maybeSingle()
    let to = real(data?.notification_email) ?? (await accountEmail(userId))
    if (!to) {
      // Signed up through Telegram: the address is in the guide application.
      const { data: a } = await supabaseAdmin.from('guide_applications').select('email').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle()
      to = real(a?.email)
    }
    return to ? await sendNotice(to, notice) : false
  } catch (e) {
    console.error('notice email failed', e)
    return false
  }
}

/** "31.12.2026, 10:00" */
export const dayTime = (date: string, time?: string | null) =>
  [date.split('-').reverse().join('.'), time?.slice(0, 5)].filter(Boolean).join(', ')
