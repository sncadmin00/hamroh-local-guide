-- New home page: «Топ», «Новинки», booking counts and «Моя поездка» of a signed-in traveller.
-- Every statement can be run again. Safe for the published mobile app 1.0.1.

-- 1. First publication. moderated_at changes on every check, so an old tour would become new again.
ALTER TABLE public.tours ADD COLUMN IF NOT EXISTS published_at timestamptz;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.tours_set_published_at()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  -- Only the database sets this date, otherwise a guide could make a tour new again.
  NEW.published_at := CASE WHEN TG_OP = 'UPDATE' THEN OLD.published_at END;
  IF NEW.published AND NEW.published_at IS NULL THEN NEW.published_at := now(); END IF;
  RETURN NEW;
END;
$function$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS tours_set_published_at ON public.tours;
--> statement-breakpoint
-- Tours that are already public count from the day they were made, not from this release.
UPDATE public.tours SET published_at = created_at WHERE published AND published_at IS NULL;
--> statement-breakpoint
CREATE TRIGGER tours_set_published_at BEFORE INSERT OR UPDATE ON public.tours
  FOR EACH ROW EXECUTE FUNCTION public.tours_set_published_at();
--> statement-breakpoint

-- 2. Counts for public tours only. No people and no dates of trips. Fewer than five bookings are not shown.
CREATE OR REPLACE FUNCTION public.tour_stats()
 RETURNS TABLE (tour_id uuid, bookings integer, advance_bookings integer, published_at timestamptz)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT t.id,
         CASE WHEN count(b.id) >= 5 THEN count(b.id)::int END,
         (count(b.id) FILTER (WHERE b.date - (b.created_at AT TIME ZONE 'Asia/Tashkent')::date >= 3))::int,
         t.published_at
  FROM public.tours t
  JOIN public.guides g ON g.id = t.guide_id AND g.published AND g.verified
  LEFT JOIN public.bookings b ON b.tour_id = t.id AND b.status IN ('confirmed', 'completed')
  WHERE t.published
  GROUP BY t.id, t.published_at;
$function$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.tour_stats() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.tour_stats() TO anon, authenticated, service_role;
--> statement-breakpoint

-- 3. «Моя поездка»: { "<city id>": { "a": "2027-01-02", "b": "2027-01-04" } } or {} while there are no dates.
CREATE TABLE IF NOT EXISTS public.trip_plans (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cities jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_plans_cities_check CHECK (jsonb_typeof(cities) = 'object' AND pg_column_size(cities) < 8192)
);
--> statement-breakpoint
ALTER TABLE public.trip_plans ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "Users manage own trip plan" ON public.trip_plans;
--> statement-breakpoint
CREATE POLICY "Users manage own trip plan" ON public.trip_plans FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
REVOKE ALL ON public.trip_plans FROM anon;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trip_plans TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.trip_plans TO service_role;
