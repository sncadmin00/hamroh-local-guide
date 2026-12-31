import { isCron } from '@/lib/cron-auth.server'
import { createClient } from '@supabase/supabase-js'
import { createFileRoute } from '@tanstack/react-router'
import { TEMPLATES } from '@/lib/email-templates/registry'
import { enqueueTransactionalEmail } from '@/lib/email/enqueue.server'
import { deletePassports, publishGuidePhotos, tellPeopleAboutSupport, tellTeamAboutApplications, tellTeamAboutSupport } from '@/lib/email/team.server'
import { sendTelegramMessage } from '@/lib/telegram-notifications.server'

const APP_BASE_URL = 'https://hamrohim.com'
const TEMPLATE_NAME = 'unread-chat-message'
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cut = (s: string) => (s.length > 180 ? s.slice(0, 180) + '…' : s)
const telegramText = (from: string | undefined, body: string, url: string, locale: string) => {
  const l = locale.slice(0, 2)
  const title = l === 'en' ? 'New message' : l === 'uz' ? 'Yangi xabar' : 'Новое сообщение'
  const answer = l === 'en' ? 'Reply' : l === 'uz' ? 'Javob beriş' : 'Ответить'
  return `<b>${title}${from ? `: ${esc(from)}` : ''}</b>\n${esc(cut(body))}\n${answer}: ${url}`
}

export const Route = createFileRoute('/api/public/hooks/chat-notifications')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await isCron(request))) return Response.json({ error: 'Forbidden' }, { status: 403 })

        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
        if (!supabaseUrl || !serviceKey) {
          return Response.json({ error: 'Server misconfigured' }, { status: 500 })
        }

        const supabase = createClient(supabaseUrl, serviceKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        })

        // A moved meeting point becomes one chat line per booked tourist; the lines are notified below like any other.
        const { error: moveError } = await supabase.rpc('send_meeting_changes')
        if (moveError) console.error('Meeting point changes not sent', moveError)

        await tellTeamAboutSupport()
        await tellPeopleAboutSupport()
        await tellTeamAboutApplications()
        await publishGuidePhotos()
        await deletePassports()

        // Find unread messages older than 1 minute that haven't been notified yet
        const cutoff = new Date(Date.now() - 60 * 1000).toISOString()
        const { data: messages, error } = await supabase
          .from('booking_messages')
          .select('id, booking_id, sender_id, sender_role, body, created_at')
          .is('read_at', null)
          .is('notification_sent_at', null)
          .lte('created_at', cutoff)
          .order('created_at', { ascending: true })
          .limit(50)

        if (error) {
          console.error('Failed to load unread messages', error)
          return Response.json({ error: 'Query failed' }, { status: 500 })
        }

        if (!messages || messages.length === 0) {
          return Response.json({ processed: 0 })
        }

        const tpl = TEMPLATES[TEMPLATE_NAME]
        let queued = 0
        let skipped = 0

        for (const msg of messages) {
          try {
            // Load booking + guide info
            const { data: booking } = await supabase
              .from('bookings')
              .select('id, guide_id, user_id, customer_email, customer_name, experience, locale')
              .eq('id', msg.booking_id)
              .maybeSingle()

            if (!booking) {
              await supabase
                .from('booking_messages')
                .update({ notification_sent_at: new Date().toISOString() })
                .eq('id', msg.id)
              skipped++
              continue
            }

            // Resolve recipient (the other party) + sender name + recipient locale
            let recipientEmail: string | null = null
            let recipientName: string | undefined
            let senderName: string | undefined
            let recipientLocale = 'ru'
            let recipientUserId: string | null = null

            if (msg.sender_role === 'client') {
              // notify guide → use guide.locale
              const { data: guide } = await supabase
                .from('guides')
                .select('user_id, name, locale, notification_email')
                .eq('id', booking.guide_id)
                .maybeSingle()
              if (guide?.user_id) {
                recipientUserId = guide.user_id as string
                const customEmail = (guide as any).notification_email as string | null
                if (customEmail) {
                  recipientEmail = customEmail
                } else {
                  const { data: userRes } = await supabase.auth.admin.getUserById(
                    guide.user_id as string,
                  )
                  recipientEmail = userRes?.user?.email ?? null
                }
                recipientName = (guide.name as string) || undefined
                recipientLocale = (guide.locale as string) || 'ru'
              }
              senderName = booking.customer_name as string | undefined
            } else {
              // sender is guide → notify client, use booking.locale
              recipientEmail = booking.customer_email as string | null
              recipientName = booking.customer_name as string | undefined
              recipientLocale = (booking.locale as string) || 'ru'
              recipientUserId = (booking.user_id as string | null) ?? null
              const { data: guide } = await supabase
                .from('guides')
                .select('name')
                .eq('id', booking.guide_id)
                .maybeSingle()
              senderName = (guide?.name as string) || 'Your guide'
            }

            // In-app notification — independent of email deliverability.
            // entity=booking so mobile opens MyBookings by booking.id;
            // when the dedicated chat screen ships this same tap opens it.
            if (recipientUserId) {
              const preview = (msg.body as string).length > 140
                ? (msg.body as string).slice(0, 140) + '…'
                : (msg.body as string)
              try {
                await supabase.from('notifications').insert({
                  user_id: recipientUserId,
                  type: 'chat_message',
                  entity_id: booking.id,
                  entity_type: 'booking',
                  title: `${recipientLocale === 'en' ? 'New message' : recipientLocale === 'uz' ? 'Yangi xabar' : 'Новое сообщение'}${senderName ? `, ${senderName}` : ''}`,
                  body: preview,
                  icon: '💬',
                  link: `/messages/${booking.id}`,
                  category: 'bookings',
                })
              } catch (e) {
                console.error('chat_message notification insert failed', e)
              }
            }


            // The chat is the only way for a guide and a traveller to talk, so it also reaches Telegram.
            let chatId: number | null = null
            if (recipientUserId) {
              const { data: tg } = await supabase
                .from('telegram_accounts')
                .select('telegram_chat_id')
                .eq('user_id', recipientUserId)
                .maybeSingle()
              chatId = (tg?.telegram_chat_id as number | null) ?? null
            }
            const tellTelegram = () =>
              sendTelegramMessage(chatId, telegramText(senderName, msg.body as string, `${APP_BASE_URL}/messages/${booking.id}`, recipientLocale))

            // Accounts created through Telegram have a technical address nobody reads.
            if (!recipientEmail || recipientEmail.endsWith('@telegram.hamrohim.com')) {
              const told = await tellTelegram()
              await supabase
                .from('booking_messages')
                .update({ notification_sent_at: new Date().toISOString() })
                .eq('id', msg.id)
              if (told) queued++
              else skipped++
              continue
            }


            const preview =
              (msg.body as string).length > 180
                ? (msg.body as string).slice(0, 180) + '…'
                : (msg.body as string)

            const templateData = {
              recipientName,
              senderName,
              messagePreview: preview,
              bookingExperience: booking.experience as string,
              bookingUrl: `${APP_BASE_URL}/messages/${booking.id}`,
              locale: recipientLocale,
            }

            const ok = await enqueueTransactionalEmail({
              supabase,
              templateName: TEMPLATE_NAME,
              recipientEmail,
              templateData,
              idempotencyKey: `chat-msg-${msg.id}`,
            })

            const told = await tellTelegram()
            if (!ok && !told) {
              await supabase
                .from('booking_messages')
                .update({ notification_sent_at: new Date().toISOString() })
                .eq('id', msg.id)
              skipped++
              continue
            }

            await supabase
              .from('booking_messages')
              .update({ notification_sent_at: new Date().toISOString() })
              .eq('id', msg.id)

            queued++
          } catch (err) {
            console.error('Error processing message', msg.id, err)
          }
        }

        return Response.json({ processed: messages.length, queued, skipped })
      },
    },
  },
})
