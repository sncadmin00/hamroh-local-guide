/**
 * Public: available booking slots for a specific tour.
 * Preferred endpoint for tour booking screens (web + mobile).
 *
 * GET /api/public/tours/{tourId}/slots?from=YYYY-MM-DD&to=YYYY-MM-DD
 *   - from: optional, default = today (Tashkent)
 *   - to:   optional, default and max = from + 180 days
 *
 * → { slots: [{ date, start_time, duration_minutes, source: 'schedule' }] }
 *   Times are the guide's local time, 'HH:MM:SS'. Sorted, max 1500.
 *
 * Slots come from tour_schedules (weekday + time) expanded into dates.
 * Left out: past times, time closed by the guide, anything within an hour of
 * another tour, and every slot of a guide who is hidden or not verified.
 */
import { createFileRoute } from '@tanstack/react-router'

const UUID_RE = /^[0-9a-f-]{36}$/i

export const Route = createFileRoute('/api/public/tours/$tourId/slots')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (!UUID_RE.test(params.tourId)) {
          return Response.json({ error: 'Invalid tour id' }, { status: 400 })
        }
        const { addDays, freeStarts, isDate, isPublicGuide, loadGuideTime, todayTashkent } = await import('@/lib/slot-rules.server')
        const url = new URL(request.url)
        const from = url.searchParams.get('from') ?? todayTashkent()
        if (!isDate(from)) return Response.json({ error: 'Invalid date (expected YYYY-MM-DD)' }, { status: 400 })
        const last = addDays(from, 180)
        let to = url.searchParams.get('to') ?? last
        if (!isDate(to)) return Response.json({ error: 'Invalid date (expected YYYY-MM-DD)' }, { status: 400 })
        if (from > to) return Response.json({ error: 'from must be <= to' }, { status: 400 })
        if (to > last) to = last

        const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
        const { data: tour, error: tourErr } = await supabaseAdmin
          .from('tours')
          .select('id, guide_id, duration_hours, published')
          .eq('id', params.tourId)
          .maybeSingle()
        if (tourErr) return Response.json({ error: tourErr.message }, { status: 500 })
        if (!tour) return Response.json({ error: 'Tour not found' }, { status: 404 })

        try {
          if (!tour.published || !(await isPublicGuide(tour.guide_id))) return Response.json({ slots: [] })
          const [schedule, time] = await Promise.all([
            supabaseAdmin.from('tour_schedules').select('weekday, start_time').eq('tour_id', tour.id).eq('is_active', true),
            loadGuideTime(tour.guide_id, from, to),
          ])
          if (schedule.error) throw new Error(schedule.error.message)

          const slots = freeStarts(schedule.data ?? [], time, Number(tour.duration_hours ?? 2), from, to).slice(0, 1500)
          return Response.json({ slots: slots.map((s) => ({ ...s, source: 'schedule' })) })
        } catch (e) {
          return Response.json({ error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
