/**
 * Server functions for manual guide time blocks (public.guide_time_blocks).
 * A block subtracts time from the guide's availability regardless of tour
 * schedules or existing bookings. Used for vacations, sick days, ad-hoc
 * "don't book me" windows, and later by the AI schedule assistant.
 *
 * All writes go through the user's Supabase client; RLS restricts them to
 * the guide-owner of the guide_id (or an admin).
 */
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware'

const UUID = z.string().uuid()
const ISO_DT = z.string().datetime({ offset: true })

export type GuideBlock = {
  id: string
  guide_id: string
  starts_at: string
  ends_at: string
  reason: string | null
  source: 'manual' | 'ai'
  created_at: string
}

async function resolveGuideId(supabase: any, userId: string): Promise<string> {
  const { data, error } = await supabase.from('guides').select('id').eq('user_id', userId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data?.id) throw new Error('Not a guide')
  return data.id as string
}

/** List blocks for the calling guide in [from, to] (both timestamptz). */
export const listGuideBlocks = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { from?: string; to?: string }) =>
    z.object({ from: ISO_DT.optional(), to: ISO_DT.optional() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<GuideBlock[]> => {
    const { supabase, userId } = context
    const guideId = await resolveGuideId(supabase, userId)

    let q = supabase
      .from('guide_time_blocks')
      .select('id, guide_id, starts_at, ends_at, reason, source, created_at')
      .eq('guide_id', guideId)
      .order('starts_at', { ascending: true })
      .limit(200)
    if (data.from) q = q.gte('ends_at', data.from)
    if (data.to) q = q.lte('starts_at', data.to)

    const { data: rows, error } = await q
    if (error) throw new Error(error.message)
    return (rows ?? []) as GuideBlock[]
  })

/**
 * Create a manual block. Returns the created row. `starts_at`/`ends_at` are
 * full ISO timestamps with offset; the caller is responsible for translating
 * a user-friendly "12 июля 12:00–17:00" into the guide's local timezone.
 */
export const blockTime = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { starts_at: string; ends_at: string; reason?: string | null; source?: 'manual' | 'ai' }) =>
    z
      .object({
        starts_at: ISO_DT,
        ends_at: ISO_DT,
        reason: z.string().max(500).nullable().optional(),
        source: z.enum(['manual', 'ai']).optional(),
      })
      .refine((v) => new Date(v.ends_at) > new Date(v.starts_at), {
        message: 'ends_at must be after starts_at',
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<GuideBlock> => {
    const { supabase, userId } = context
    const guideId = await resolveGuideId(supabase, userId)

    // Reject when the requested window overlaps an active booking of this guide.
    // We check pending + confirmed; cancelled/declined/completed don't block time off.
    const startDate = data.starts_at.slice(0, 10)
    const endDate = data.ends_at.slice(0, 10)
    const { data: candidates, error: bkErr } = await supabase
      .from('bookings')
      .select('id, date, start_time, duration_minutes, customer_name, experience, status')
      .eq('guide_id', guideId)
      .in('status', ['pending', 'confirmed'])
      .gte('date', startDate)
      .lte('date', endDate)
      .not('start_time', 'is', null)
      .limit(50)
    if (bkErr) throw new Error(bkErr.message)

    const blockStart = new Date(data.starts_at).getTime()
    const blockEnd = new Date(data.ends_at).getTime()
    const conflicts = (candidates ?? []).filter((b: any) => {
      // Booking date/time is Tashkent local time (UTC+5, no DST).
      const bs = new Date(`${b.date}T${b.start_time}+05:00`).getTime()
      const be = bs + ((b.duration_minutes ?? 120) as number) * 60000
      return bs < blockEnd && be > blockStart
    })
    if (conflicts.length > 0) {
      const first = conflicts[0] as any
      const label = `${first.date} ${String(first.start_time).slice(0, 5)} · ${first.customer_name ?? ''}${first.experience ? ` (${first.experience})` : ''}`.trim()
      const extra = conflicts.length > 1 ? ` +${conflicts.length - 1}` : ''
      throw new Error(`BOOKING_CONFLICT: ${label}${extra}`)
    }

    const { data: row, error } = await supabase
      .from('guide_time_blocks')
      .insert({
        guide_id: guideId,
        starts_at: data.starts_at,
        ends_at: data.ends_at,
        reason: data.reason ?? null,
        source: data.source ?? 'manual',
        created_by: userId,
      })
      .select('id, guide_id, starts_at, ends_at, reason, source, created_at')
      .single()
    if (error) throw new Error(error.message)
    return row as GuideBlock
  })

/** Delete a specific block by id (RLS enforces ownership). */
export const unblockTime = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => z.object({ id: UUID }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true; deleted: number }> => {
    const { supabase, userId } = context
    const guideId = await resolveGuideId(supabase, userId)

    const { error, count } = await supabase
      .from('guide_time_blocks')
      .delete({ count: 'exact' })
      .eq('id', data.id)
      .eq('guide_id', guideId)
    if (error) throw new Error(error.message)
    return { ok: true, deleted: count ?? 0 }
  })

/**
 * Delete all blocks of the calling guide that overlap [from, to].
 * Convenience for AI "open day" / "open range" intents.
 */
export const unblockRange = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { from: string; to: string }) =>
    z
      .object({ from: ISO_DT, to: ISO_DT })
      .refine((v) => new Date(v.to) > new Date(v.from), { message: 'to must be after from' })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true; deleted: number }> => {
    const { supabase, userId } = context
    const guideId = await resolveGuideId(supabase, userId)

    const { error, count } = await supabase
      .from('guide_time_blocks')
      .delete({ count: 'exact' })
      .eq('guide_id', guideId)
      .lt('starts_at', data.to)
      .gt('ends_at', data.from)
    if (error) throw new Error(error.message)
    return { ok: true, deleted: count ?? 0 }
  })
