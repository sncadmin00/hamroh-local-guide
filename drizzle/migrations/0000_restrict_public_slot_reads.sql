DROP POLICY IF EXISTS "Slots viewable by everyone" ON public.guide_availability_slots;

CREATE POLICY "Free upcoming slots are viewable"
ON public.guide_availability_slots
FOR SELECT
TO anon, authenticated
USING (is_booked = false AND date >= CURRENT_DATE);

REVOKE SELECT ON public.guide_availability_slots FROM anon;
GRANT SELECT (id, guide_id, date, start_time, duration_minutes, is_booked, created_at, updated_at)
  ON public.guide_availability_slots TO anon;