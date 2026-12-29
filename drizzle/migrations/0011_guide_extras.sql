-- Voice hello of a guide: 10 seconds. The recording that is heard and the one waiting for a check are kept apart,
-- so the previous one keeps playing. Only the server writes these fields (service key), never a signed-in session.
ALTER TABLE public.guides
  ADD COLUMN IF NOT EXISTS voice_url text,
  ADD COLUMN IF NOT EXISTS voice_pending_path text,
  ADD COLUMN IF NOT EXISTS voice_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS voice_rejected_reason text;
--> statement-breakpoint
GRANT SELECT (voice_url) ON public.guides TO anon, authenticated;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.guard_guide_voice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND (
    (TG_OP = 'INSERT' AND (NEW.voice_url IS NOT NULL OR NEW.voice_pending_path IS NOT NULL OR NEW.voice_submitted_at IS NOT NULL OR NEW.voice_rejected_reason IS NOT NULL))
    OR (TG_OP = 'UPDATE' AND (
      NEW.voice_url IS DISTINCT FROM OLD.voice_url
      OR NEW.voice_pending_path IS DISTINCT FROM OLD.voice_pending_path
      OR NEW.voice_submitted_at IS DISTINCT FROM OLD.voice_submitted_at
      OR NEW.voice_rejected_reason IS DISTINCT FROM OLD.voice_rejected_reason))
  ) THEN
    RAISE EXCEPTION 'The voice recording changes only through its own request' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_guide_voice() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_guide_voice ON public.guides;
--> statement-breakpoint
CREATE TRIGGER guard_guide_voice BEFORE INSERT OR UPDATE ON public.guides
FOR EACH ROW EXECUTE FUNCTION public.guard_guide_voice();
--> statement-breakpoint
-- The buckets guide-voice and guide-voice-review are made by lov/release_buckets.sql: Lovable does not accept storage.buckets here.
-- «Is your tip still right?»: when the guide last answered, and which place the team made from the tip.
ALTER TABLE public.place_suggestions
  ADD COLUMN IF NOT EXISTS checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS place_id uuid REFERENCES public.places(id) ON DELETE SET NULL;
--> statement-breakpoint
-- «What to wear or bring» of a tour, in the guide's words and translated like the rest of the tour.
ALTER TABLE public.tours
  ADD COLUMN IF NOT EXISTS wear text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS wear_ru text,
  ADD COLUMN IF NOT EXISTS wear_uz text,
  ADD COLUMN IF NOT EXISTS wear_en text;
--> statement-breakpoint
-- The link to a place and the date of the answer are set by the team and the server, never by the sender.
DROP POLICY IF EXISTS "Users can insert own suggestions" ON public.place_suggestions;
--> statement-breakpoint
CREATE POLICY "Users can insert own suggestions" ON public.place_suggestions FOR INSERT TO authenticated
WITH CHECK (submitted_by = auth.uid() AND source IN ('client', 'guide') AND status = 'pending' AND place_id IS NULL AND checked_at IS NULL);
