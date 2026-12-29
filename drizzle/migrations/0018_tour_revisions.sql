-- An edit of an approved tour waits here while tourists keep the approved version. One row per tour: a newer edit replaces the older one.
--   data    only what differs from the live tour: names of tours columns, category_ids, and cover_path (a file in tour-photos-review)
--   version changes with every edit, so the team never approves something it has not seen
-- Price, days, start times, guests, meeting point and duration never come here: they apply at once.
CREATE TABLE IF NOT EXISTS public.tour_revisions (
  tour_id uuid PRIMARY KEY REFERENCES public.tours(id) ON DELETE CASCADE,
  data jsonb NOT NULL,
  version uuid NOT NULL DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rejected')),
  reason text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  moderated_at timestamptz,
  moderated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
--> statement-breakpoint
ALTER TABLE public.tour_revisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Read by the guide and the team, written only by the server.
REVOKE ALL ON public.tour_revisions FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.tour_revisions TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.tour_revisions TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Guide and admins read tour revisions" ON public.tour_revisions;
--> statement-breakpoint
CREATE POLICY "Guide and admins read tour revisions" ON public.tour_revisions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR EXISTS (SELECT 1 FROM public.tours t WHERE t.id = tour_id AND public.is_guide_owner(auth.uid(), t.guide_id)));
--> statement-breakpoint
-- A tour that is no longer approved is checked as a whole, so a separate edit has no meaning any more.
CREATE OR REPLACE FUNCTION public.drop_tour_revision()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  DELETE FROM public.tour_revisions WHERE tour_id = NEW.id;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.drop_tour_revision() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS drop_tour_revision ON public.tours;
--> statement-breakpoint
CREATE TRIGGER drop_tour_revision AFTER UPDATE OF moderation_status ON public.tours
FOR EACH ROW WHEN (OLD.moderation_status = 'approved' AND NEW.moderation_status <> 'approved') EXECUTE FUNCTION public.drop_tour_revision();
--> statement-breakpoint
-- Puts the seen version into the live tour in one step. Shown or hidden stays as it is. Returns false when the guide has sent another version.
CREATE OR REPLACE FUNCTION public.apply_tour_revision(_tour_id uuid, _version uuid, _admin uuid, _cover_url text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  d jsonb;
BEGIN
  SELECT data INTO d FROM public.tour_revisions WHERE tour_id = _tour_id AND version = _version AND status = 'pending' FOR UPDATE;
  IF d IS NULL THEN RETURN false; END IF;
  IF _cover_url IS NOT NULL THEN d := d || jsonb_build_object('cover_url', _cover_url); END IF;

  UPDATE public.tours t SET (
    title, title_ru, title_uz, title_en, short_description, short_description_ru, short_description_uz, short_description_en,
    description_md, description_md_ru, description_md_uz, description_md_en, highlights, highlights_ru, highlights_uz, highlights_en,
    included, included_ru, included_uz, included_en, not_included, not_included_ru, not_included_uz, not_included_en,
    wear, wear_ru, wear_uz, wear_en, cover_url, city_id, base_language, transport_included
  ) = (SELECT
    r.title, r.title_ru, r.title_uz, r.title_en, r.short_description, r.short_description_ru, r.short_description_uz, r.short_description_en,
    r.description_md, r.description_md_ru, r.description_md_uz, r.description_md_en, r.highlights, r.highlights_ru, r.highlights_uz, r.highlights_en,
    r.included, r.included_ru, r.included_uz, r.included_en, r.not_included, r.not_included_ru, r.not_included_uz, r.not_included_en,
    r.wear, r.wear_ru, r.wear_uz, r.wear_en, r.cover_url, r.city_id, r.base_language, r.transport_included
    FROM jsonb_populate_record(t, d) r),
    moderated_at = now(), moderated_by = _admin
  WHERE t.id = _tour_id AND t.moderation_status = 'approved';
  IF NOT FOUND THEN RETURN false; END IF;

  IF d ? 'category_ids' THEN
    DELETE FROM public.tour_categories WHERE tour_id = _tour_id;
    INSERT INTO public.tour_categories(tour_id, category_id) SELECT _tour_id, c.id FROM public.categories c WHERE d->'category_ids' ? c.id::text;
  END IF;
  DELETE FROM public.tour_revisions WHERE tour_id = _tour_id;
  RETURN true;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.apply_tour_revision(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.apply_tour_revision(uuid, uuid, uuid, text) TO service_role;
--> statement-breakpoint
-- New photos wait in a closed bucket: <user>/<tour>/<name>. A sent file cannot be replaced, only a new one can be added.
-- The bucket tour-photos-review is made by lov/release_buckets.sql: Lovable does not accept storage.buckets here.
DROP POLICY IF EXISTS "tour-photos-review owner insert" ON storage.objects;
--> statement-breakpoint
CREATE POLICY "tour-photos-review owner insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tour-photos-review' AND (storage.foldername(name))[1] = auth.uid()::text
    AND EXISTS (SELECT 1 FROM public.tours t WHERE t.id::text = (storage.foldername(name))[2] AND public.is_guide_owner(auth.uid(), t.guide_id)));
--> statement-breakpoint
DROP POLICY IF EXISTS "tour-photos-review read" ON storage.objects;
--> statement-breakpoint
CREATE POLICY "tour-photos-review read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'tour-photos-review' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(), 'admin')));
--> statement-breakpoint
-- The photo of an approved tour cannot be replaced or removed behind the team's back. Older apps write every photo to the same cover.jpg.
CREATE OR REPLACE FUNCTION public.is_approved_tour_photo(_bucket text, _name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.tours WHERE moderation_status = 'approved' AND right(split_part(cover_url, '?', 1), length(_bucket || _name) + 2) = '/' || _bucket || '/' || _name)
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.is_approved_tour_photo(text, text) FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.is_approved_tour_photo(text, text) TO authenticated, service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Approved tour photo stays insert" ON storage.objects;
--> statement-breakpoint
CREATE POLICY "Approved tour photo stays insert" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id NOT IN ('tour-photos', 'guide-photos') OR public.has_role(auth.uid(), 'admin') OR NOT public.is_approved_tour_photo(bucket_id, name));
--> statement-breakpoint
DROP POLICY IF EXISTS "Approved tour photo stays update" ON storage.objects;
--> statement-breakpoint
CREATE POLICY "Approved tour photo stays update" ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (bucket_id NOT IN ('tour-photos', 'guide-photos') OR public.has_role(auth.uid(), 'admin') OR NOT public.is_approved_tour_photo(bucket_id, name))
  WITH CHECK (bucket_id NOT IN ('tour-photos', 'guide-photos') OR public.has_role(auth.uid(), 'admin') OR NOT public.is_approved_tour_photo(bucket_id, name));
--> statement-breakpoint
DROP POLICY IF EXISTS "Approved tour photo stays delete" ON storage.objects;
--> statement-breakpoint
CREATE POLICY "Approved tour photo stays delete" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (bucket_id NOT IN ('tour-photos', 'guide-photos') OR public.has_role(auth.uid(), 'admin') OR NOT public.is_approved_tour_photo(bucket_id, name));
