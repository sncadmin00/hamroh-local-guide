/**
 * Public: free start times of all public tours, for the home page, search and filters.
 *
 * GET /api/public/tours/availability?from=YYYY-MM-DD&to=YYYY-MM-DD[&city_id=uuid]
 *   - from: optional, default = today (Tashkent)
 *   - to:   optional, default = from + 60 days, max = from + 90 days
 *
 * → { "<tour id>": { times: ["10:00"], days: { "2027-01-02": ["10:00"] } } }
 *   times = the weekly timetable, days = starts that are really free.
 *   A tour without a timetable is left out: it is booked on request for any date.
 */
import { createFileRoute } from '@tanstack/react-router'

const UUID_RE = /^[0-9a-f-]{36}$/i

export const Route = createFileRoute('/api/public/tours/availability')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { addDays, freeStarts, isDate, loadGuideTime, todayTashkent } = await import('@/lib/slot-rules.server')
        const url = new URL(request.url)
        const bad = (error: string) => Response.json({ error }, { status: 400 })
        const from = url.searchParams.get('from') ?? todayTashkent()
        if (!isDate(from)) return bad('Invalid date (expected YYYY-MM-DD)')
        let to = url.searchParams.get('to') ?? addDays(from, 60)
        if (!isDate(to)) return bad('Invalid date (expected YYYY-MM-DD)')
        if (from > to) return bad('from must be <= to')
        if (to > addDays(from, 90)) to = addDays(from, 90)
        const city = url.searchParams.get('city_id')
        if (city && !UUID_RE.test(city)) return bad('Invalid city id')

        try {
          const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
          let query = supabaseAdmin.from('tours')
            .select('id, guide_id, duration_hours, guides!inner(published, verified), tour_schedules!inner(weekday, start_time)')
            .eq('published', true).eq('guides.published', true).eq('guides.verified', true).eq('tour_schedules.is_active', true)
          if (city) query = query.eq('city_id', city)
          const { data, error } = await query
          if (error) throw new Error(error.message)
          const tours = data ?? []
          const guides = [...new Set(tours.map((t) => t.guide_id))]
          const time = new Map(await Promise.all(guides.map(async (id) => [id, await loadGuideTime(id, from, to)] as const)))
          return Response.json(Object.fromEntries(tours.map((t) => {
            const days: Record<string, string[]> = {}
            for (const s of freeStarts(t.tour_schedules, time.get(t.guide_id)!, Number(t.duration_hours ?? 2), from, to)) (days[s.date] ??= []).push(s.start_time.slice(0, 5))
            return [t.id, { times: [...new Set(t.tour_schedules.map((s) => s.start_time.slice(0, 5)))].sort(), days }]
          })), { headers: { 'Cache-Control': 'public, max-age=60' } })
        } catch (e) {
          return Response.json({ error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
