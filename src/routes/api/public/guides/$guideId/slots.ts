/**
 * Public: available booking slots for a guide (web + mobile).
 *
 * GET /api/public/guides/{guideId}/slots?from=YYYY-MM-DD&to=YYYY-MM-DD
 *   - from: optional, default = today (Tashkent)
 *   - to:   optional, default = from + 60 days
 * → { slots: [{ id, date, start_time, duration_minutes }] }, sorted, max 200.
 *
 * Left out: booked and past slots, time closed by the guide, anything within an
 * hour of another tour, and every slot of a guide who is hidden or not verified.
 */
import { createFileRoute } from '@tanstack/react-router'

const UUID_RE = /^[0-9a-f-]{36}$/i

export const Route = createFileRoute('/api/public/guides/$guideId/slots')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (!UUID_RE.test(params.guideId)) {
          return Response.json({ error: 'Invalid guide id' }, { status: 400 })
        }
        const { addDays, isDate, openGuideSlots, todayTashkent } = await import('@/lib/slot-rules.server')
        const url = new URL(request.url)
        const from = url.searchParams.get('from') ?? todayTashkent()
        if (!isDate(from)) return Response.json({ error: 'Invalid date (expected YYYY-MM-DD)' }, { status: 400 })
        const to = url.searchParams.get('to') ?? addDays(from, 60)
        if (!isDate(to)) return Response.json({ error: 'Invalid date (expected YYYY-MM-DD)' }, { status: 400 })
        if (from > to) return Response.json({ error: 'from must be <= to' }, { status: 400 })
        try {
          return Response.json({ slots: await openGuideSlots(params.guideId, from, to, 200) })
        } catch (e) {
          return Response.json({ error: (e as Error).message }, { status: 500 })
        }
      },
    },
  },
})
