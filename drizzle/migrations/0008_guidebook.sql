-- «Путеводитель». Texts are {ru, uz, en}; blocks are [{title, text, photo, photo_pos}].
-- Everybody reads published rows, only admins write.
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.guide_cities (
  slug text PRIMARY KEY,
  city_id uuid REFERENCES public.cities(id) ON DELETE SET NULL,
  name jsonb NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  photo text,
  photo_pos text,
  days jsonb,
  how_to_get jsonb,
  credit jsonb,
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  published boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
ALTER TABLE public.guide_cities ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.guide_cities FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.guide_cities TO anon, authenticated;
--> statement-breakpoint
GRANT INSERT, UPDATE, DELETE ON public.guide_cities TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.guide_cities TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Everyone reads guide_cities" ON public.guide_cities;
--> statement-breakpoint
CREATE POLICY "Everyone reads guide_cities" ON public.guide_cities FOR SELECT USING (published);
--> statement-breakpoint
DROP POLICY IF EXISTS "Admins manage guide_cities" ON public.guide_cities;
--> statement-breakpoint
CREATE POLICY "Admins manage guide_cities" ON public.guide_cities FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.guide_city_routes (
  from_slug text NOT NULL REFERENCES public.guide_cities(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  to_slug text NOT NULL REFERENCES public.guide_cities(slug) ON UPDATE CASCADE ON DELETE CASCADE,
  km integer NOT NULL CHECK (km > 0),
  car_min integer NOT NULL CHECK (car_min > 0),
  train_min integer CHECK (train_min > 0),
  flight_min integer CHECK (flight_min > 0),
  PRIMARY KEY (from_slug, to_slug)
);
--> statement-breakpoint
ALTER TABLE public.guide_city_routes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.guide_city_routes FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.guide_city_routes TO anon, authenticated;
--> statement-breakpoint
GRANT INSERT, UPDATE, DELETE ON public.guide_city_routes TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.guide_city_routes TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Everyone reads guide_city_routes" ON public.guide_city_routes;
--> statement-breakpoint
CREATE POLICY "Everyone reads guide_city_routes" ON public.guide_city_routes FOR SELECT USING (true);
--> statement-breakpoint
DROP POLICY IF EXISTS "Admins manage guide_city_routes" ON public.guide_city_routes;
--> statement-breakpoint
CREATE POLICY "Admins manage guide_city_routes" ON public.guide_city_routes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.guide_facts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  big jsonb NOT NULL,
  caption jsonb NOT NULL,
  text jsonb NOT NULL,
  source_name jsonb,
  source_url text CHECK (source_url ~ '^https://'),
  col integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
ALTER TABLE public.guide_facts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.guide_facts FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.guide_facts TO anon, authenticated;
--> statement-breakpoint
GRANT INSERT, UPDATE, DELETE ON public.guide_facts TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.guide_facts TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Everyone reads guide_facts" ON public.guide_facts;
--> statement-breakpoint
CREATE POLICY "Everyone reads guide_facts" ON public.guide_facts FOR SELECT USING (published);
--> statement-breakpoint
DROP POLICY IF EXISTS "Admins manage guide_facts" ON public.guide_facts;
--> statement-breakpoint
CREATE POLICY "Admins manage guide_facts" ON public.guide_facts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.guide_stories (
  slug text PRIMARY KEY,
  title jsonb NOT NULL,
  text jsonb NOT NULL,
  photo text,
  photo_pos text,
  credit jsonb,
  tour_ids uuid[] NOT NULL DEFAULT '{}',
  published boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
ALTER TABLE public.guide_stories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.guide_stories FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.guide_stories TO anon, authenticated;
--> statement-breakpoint
GRANT INSERT, UPDATE, DELETE ON public.guide_stories TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.guide_stories TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Everyone reads guide_stories" ON public.guide_stories;
--> statement-breakpoint
CREATE POLICY "Everyone reads guide_stories" ON public.guide_stories FOR SELECT USING (published);
--> statement-breakpoint
DROP POLICY IF EXISTS "Admins manage guide_stories" ON public.guide_stories;
--> statement-breakpoint
CREATE POLICY "Admins manage guide_stories" ON public.guide_stories FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.guide_questions (
  key text PRIMARY KEY,
  title jsonb NOT NULL,
  city_slugs text[] NOT NULL DEFAULT '{}',
  story_slugs text[] NOT NULL DEFAULT '{}',
  tour_ids uuid[] NOT NULL DEFAULT '{}',
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  published boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
--> statement-breakpoint
ALTER TABLE public.guide_questions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.guide_questions FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.guide_questions TO anon, authenticated;
--> statement-breakpoint
GRANT INSERT, UPDATE, DELETE ON public.guide_questions TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.guide_questions TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Everyone reads guide_questions" ON public.guide_questions;
--> statement-breakpoint
CREATE POLICY "Everyone reads guide_questions" ON public.guide_questions FOR SELECT USING (published);
--> statement-breakpoint
DROP POLICY IF EXISTS "Admins manage guide_questions" ON public.guide_questions;
--> statement-breakpoint
CREATE POLICY "Admins manage guide_questions" ON public.guide_questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
--> statement-breakpoint
-- Places: three languages, and hours in minutes of the day, Tashkent time. closed_weekdays: 0 is Sunday.
ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS name_i18n jsonb,
  ADD COLUMN IF NOT EXISTS title_i18n jsonb,
  ADD COLUMN IF NOT EXISTS text_i18n jsonb,
  ADD COLUMN IF NOT EXISTS tip jsonb,
  ADD COLUMN IF NOT EXISTS credit jsonb,
  ADD COLUMN IF NOT EXISTS photo_pos text,
  ADD COLUMN IF NOT EXISTS opens_at integer CHECK (opens_at BETWEEN 0 AND 1440),
  ADD COLUMN IF NOT EXISTS closes_at integer CHECK (closes_at BETWEEN 0 AND 1440),
  ADD COLUMN IF NOT EXISTS opens_at_sunset boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS closes_at_sunset boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS closed_weekdays integer[] NOT NULL DEFAULT '{}';
--> statement-breakpoint
-- «Я здесь был»: each person sees and changes only their own rows.
CREATE TABLE IF NOT EXISTS public.place_visits (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  place_id uuid NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, place_id)
);
--> statement-breakpoint
ALTER TABLE public.place_visits ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.place_visits FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON public.place_visits TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.place_visits TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Users see own visits" ON public.place_visits;
--> statement-breakpoint
CREATE POLICY "Users see own visits" ON public.place_visits FOR SELECT TO authenticated USING (auth.uid() = user_id);
--> statement-breakpoint
DROP POLICY IF EXISTS "Users add own visits" ON public.place_visits;
--> statement-breakpoint
CREATE POLICY "Users add own visits" ON public.place_visits FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
--> statement-breakpoint
DROP POLICY IF EXISTS "Users remove own visits" ON public.place_visits;
--> statement-breakpoint
CREATE POLICY "Users remove own visits" ON public.place_visits FOR DELETE TO authenticated USING (auth.uid() = user_id);
