import { isCron } from '@/lib/cron-auth.server'
import { createClient } from '@supabase/supabase-js'
import { createFileRoute } from '@tanstack/react-router'
import { enqueueTransactionalEmail } from '@/lib/email/enqueue.server'
import { sendTelegramMessage } from '@/lib/telegram-notifications.server'

const APP_BASE_URL = 'https://hamrohim.com'

const goneText = (locale: string | null, tour: string, date: string) => {
  const d = date.split('-').reverse().join('.')
  const url = `${APP_BASE_URL}/my-bookings`
  if (locale === 'en') return `The guide did not answer your request in time: ${tour}, ${d}. You can choose another tour: ${url}`
  if (locale === 'uz') return `Hamroh so'rovingizga o'z vaqtida javob bermadi: ${tour}, ${d}. Boshqa turni tanlashingiz mumkin: ${url}`
  return `Гид не ответил на вашу заявку вовремя: ${tour}, ${d}. Можно выбрать другой тур: ${url}`
}

export const Route = createFileRoute('/api/public/hooks/expire-bookings')({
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

        const nowIso = new Date().toISOString()

        // A confirmed tour whose end time has passed took place. Only completed tours reach
        // the monthly statement, so this must not depend on the tourist leaving a review.
        const todayUz = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10)
        const { data: held, error: heldErr } = await supabase
          .from('bookings')
          .select('id, date, start_time, duration_minutes')
          .eq('status', 'confirmed')
          .lte('date', todayUz)
          .order('date', { ascending: true })
          .limit(500)
        if (heldErr) console.error('completion query failed', heldErr)
        let completed = 0
        for (const b of held ?? []) {
          const start = Date.parse(`${b.date}T${b.start_time ? String(b.start_time).slice(0, 5) : '23:59'}:00+05:00`)
          const end = start + (b.start_time ? Number(b.duration_minutes ?? 120) : 0) * 60000
          if (!(end < Date.now())) continue
          const { error: doneErr } = await supabase
            .from('bookings').update({ status: 'completed' }).eq('id', b.id).eq('status', 'confirmed')
          if (doneErr) console.error('completion failed', b.id, doneErr)
          else completed++
        }

        const { data: bookings, error } = await supabase
          .from('bookings')
          .select('id, guide_id, customer_name, customer_email, customer_telegram_chat_id, experience, date, start_time, locale, slot_id, user_id')
          .eq('status', 'pending')
          .not('expires_at', 'is', null)
          .lte('expires_at', nowIso)
          .limit(100)

        if (error) {
          console.error('expire query failed', error)
          return Response.json({ error: 'Query failed' }, { status: 500 })
        }
        if (!bookings?.length) return Response.json({ expired: 0, completed })

        let expired = 0
        for (const b of bookings) {
          try {
            const { error: updErr } = await supabase
              .from('bookings')
              .update({
                status: 'expired',
                expired_at: nowIso,
                cancellation_reason: 'Guide did not respond in time',
              })
              .eq('id', b.id)
              .eq('status', 'pending')
            if (updErr) {
              console.error('expire update failed', b.id, updErr)
              continue
            }
            // Free up slot if any
            if (b.slot_id) {
              await supabase
                .from('guide_availability_slots')
                .update({ is_booked: false, booking_id: null })
                .eq('id', b.slot_id as string)
            }
            expired++

            // Notify client by email
            if (b.customer_email) {
              try {
                await enqueueTransactionalEmail({
                  supabase,
                  templateName: 'booking-expired-client',
                  recipientEmail: b.customer_email as string,
                  templateData: {
                    customerName: b.customer_name,
                    experience: b.experience,
                    date: b.date,
                    startTime: b.start_time,
                    bookingUrl: `${APP_BASE_URL}/my-bookings`,
                    locale: (b.locale as string) ?? 'ru',
                  },
                  idempotencyKey: `booking-expired-${b.id}`,
                })
              } catch (e) {
                console.error('expire email enqueue failed', b.id, e)
              }
            }

            // Telegram ping to client
            if (b.customer_telegram_chat_id) {
              try {
                await sendTelegramMessage(
                  Number(b.customer_telegram_chat_id),
                  goneText(b.locale as string | null, b.experience as string, b.date as string),
                )
              } catch (e) {
                console.error('expire telegram failed', b.id, e)
              }
            }
          } catch (e) {
            console.error('expire loop error', b.id, e)
          }
        }

        return Response.json({ expired, completed })
      },
    },
  },
})
