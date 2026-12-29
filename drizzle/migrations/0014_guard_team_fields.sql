-- What only the team or the server decides (approval, stars, badges, order) cannot be written by a signed-in guide or tourist,
-- even straight through the table. Server code uses the service key, where auth.uid() is empty, so nothing changes for it.
-- Uses only columns that were there before 0008, does not touch stored rows, can be repeated.

-- Tours. A guide's direct write may hide or show an approved tour, send it for review and take it back. The content of an approved tour
-- changes only through upsert-tour, which decides what needs a new review.
CREATE OR REPLACE FUNCTION public.guard_tour_moderation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  c_state constant text[] := ARRAY['published', 'published_at', 'moderation_status', 'submitted_at', 'rejection_reason', 'updated_at', 'rating', 'reviews_count'];
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.moderation_status <> 'draft' OR NEW.published OR NEW.submitted_at IS NOT NULL OR NEW.rejection_reason IS NOT NULL
      OR NEW.moderated_at IS NOT NULL OR NEW.moderated_by IS NOT NULL OR NEW.rating <> 5 OR NEW.reviews_count <> 0
    THEN
      RAISE EXCEPTION 'A new tour starts as a draft' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.guide_id IS DISTINCT FROM OLD.guide_id
    OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
    OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
    OR (NEW.moderation_status IS DISTINCT FROM OLD.moderation_status AND NEW.moderation_status NOT IN ('draft', 'pending_review'))
    OR (NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason AND NEW.rejection_reason IS NOT NULL)
    -- A tourist's own review recounts the stars from inside the reviews trigger.
    OR (pg_trigger_depth() < 2 AND (NEW.rating IS DISTINCT FROM OLD.rating OR NEW.reviews_count IS DISTINCT FROM OLD.reviews_count))
  THEN
    RAISE EXCEPTION 'Only Hamroh approves tours and sets their rating' USING ERRCODE = '42501';
  END IF;

  IF OLD.moderation_status = 'approved' AND NEW.moderation_status = 'approved'
    AND (to_jsonb(NEW) - c_state) IS DISTINCT FROM (to_jsonb(OLD) - c_state)
  THEN
    RAISE EXCEPTION 'An approved tour is edited through upsert-tour' USING ERRCODE = '42501';
  END IF;

  NEW.submitted_at := CASE WHEN NEW.moderation_status = 'pending_review' AND OLD.moderation_status <> 'pending_review' THEN now() ELSE OLD.submitted_at END;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_tour_moderation() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_tour_moderation ON public.tours;
--> statement-breakpoint
CREATE TRIGGER guard_tour_moderation BEFORE INSERT OR UPDATE ON public.tours
FOR EACH ROW EXECUTE FUNCTION public.guard_tour_moderation();
--> statement-breakpoint
-- Reviews. The tourist owns the stars, the words and the photos; the guide owns the reply. Nobody moves a review to another tour or guide.
-- Photos are signed by the server, so only the tourist's own files for this booking may be named.
CREATE OR REPLACE FUNCTION public.guard_review_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_may text[] := ARRAY['updated_at'];
BEGIN
  IF v_uid IS NULL OR public.has_role(v_uid, 'admin') THEN RETURN NEW; END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.guide_reply IS NOT NULL OR NEW.guide_reply_at IS NOT NULL THEN
      RAISE EXCEPTION 'Only the guide replies to a review' USING ERRCODE = '42501';
    END IF;
    NEW.created_at := now();
  ELSE
    IF OLD.user_id = v_uid THEN v_may := v_may || ARRAY['rating', 'comment', 'photos']; END IF;
    IF public.is_guide_owner(v_uid, OLD.guide_id) THEN v_may := v_may || ARRAY['guide_reply', 'guide_reply_at']; END IF;
    IF (to_jsonb(NEW) - v_may) IS DISTINCT FROM (to_jsonb(OLD) - v_may) THEN
      RAISE EXCEPTION 'This part of a review belongs to someone else' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF (TG_OP = 'INSERT' OR NEW.photos IS DISTINCT FROM OLD.photos)
    AND EXISTS (SELECT 1 FROM unnest(NEW.photos) p WHERE p IS NULL OR NOT starts_with(p, v_uid || '/review/' || NEW.booking_id || '/'))
  THEN
    RAISE EXCEPTION 'Only your own photos of this booking' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_review_fields() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_review_fields ON public.reviews;
--> statement-breakpoint
CREATE TRIGGER guard_review_fields BEFORE INSERT OR UPDATE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.guard_review_fields();
--> statement-breakpoint
-- Guides. Badges and stars are already guarded by prevent_guide_trust_field_tampering. Here: a new document, phone or video
-- loses the badge given to the old one, and the order in lists and the referral code are not the guide's to set.
CREATE OR REPLACE FUNCTION public.guard_guide_documents()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF NEW.sort_order IS DISTINCT FROM OLD.sort_order OR NEW.referral_code IS DISTINCT FROM OLD.referral_code THEN
    RAISE EXCEPTION 'Only Hamroh sets the order and the referral code' USING ERRCODE = '42501';
  END IF;
  IF NEW.identity_passport_url IS DISTINCT FROM OLD.identity_passport_url OR NEW.identity_phone IS DISTINCT FROM OLD.identity_phone THEN
    NEW.identity_verified := false;
  END IF;
  IF NEW.intro_video_url IS DISTINCT FROM OLD.intro_video_url THEN NEW.intro_video_verified := false; END IF;
  IF NEW.license_url IS DISTINCT FROM OLD.license_url THEN NEW.licensed := false; NEW.licensed_at := NULL; END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_guide_documents() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_guide_documents ON public.guides;
--> statement-breakpoint
CREATE TRIGGER guard_guide_documents BEFORE UPDATE ON public.guides
FOR EACH ROW EXECUTE FUNCTION public.guard_guide_documents();
--> statement-breakpoint
-- Tips. A tip is signed only by its own guide, and the team's note is written by the team. Added on top of the present insert rule.
DROP POLICY IF EXISTS "Suggestions name only their own guide" ON public.place_suggestions;
--> statement-breakpoint
CREATE POLICY "Suggestions name only their own guide" ON public.place_suggestions AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin') OR (admin_note IS NULL AND (guide_id IS NULL OR public.is_guide_owner(auth.uid(), guide_id))));
