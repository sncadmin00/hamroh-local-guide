-- 1. Counters (rating, reviews, completed tours, reply time) are recalculated by the
-- database's own triggers when a guide answers in chat, a tour is completed or a review is
-- left. The guard blocked those too, so the action itself failed. Direct edits stay blocked.
CREATE OR REPLACE FUNCTION public.prevent_guide_trust_field_tampering()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF NEW.verified IS DISTINCT FROM OLD.verified
      OR NEW.published IS DISTINCT FROM OLD.published
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.verified_languages IS DISTINCT FROM OLD.verified_languages
      OR (NEW.identity_verified IS DISTINCT FROM OLD.identity_verified AND NEW.identity_verified IS TRUE)
      OR (NEW.intro_video_verified IS DISTINCT FROM OLD.intro_video_verified AND NEW.intro_video_verified IS TRUE)
      OR (NEW.licensed IS DISTINCT FROM OLD.licensed AND NEW.licensed IS TRUE)
      OR (NEW.licensed_at IS DISTINCT FROM OLD.licensed_at AND NEW.licensed_at IS NOT NULL)
      OR (NEW.identity_rejected_reason IS DISTINCT FROM OLD.identity_rejected_reason AND NEW.identity_rejected_reason IS NOT NULL)
      OR (NEW.intro_video_rejected_reason IS DISTINCT FROM OLD.intro_video_rejected_reason AND NEW.intro_video_rejected_reason IS NOT NULL)
      OR (pg_trigger_depth() < 2 AND (
        NEW.rating IS DISTINCT FROM OLD.rating
        OR NEW.reviews IS DISTINCT FROM OLD.reviews
        OR NEW.completed_tours_count IS DISTINCT FROM OLD.completed_tours_count
        OR NEW.avg_response_minutes IS DISTINCT FROM OLD.avg_response_minutes))
    THEN
      RAISE EXCEPTION 'Guides cannot modify verification, trust, rating, or metrics fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
--> statement-breakpoint

-- 2. Bookings are created only by the server, which checks the price, the time and the sign-in.
DROP POLICY IF EXISTS "Anon can create guest booking" ON public.bookings;
--> statement-breakpoint
DROP POLICY IF EXISTS "Authenticated can create own booking" ON public.bookings;
--> statement-breakpoint

-- 3. Old test requests and messages must not send letters once the jobs start working.
UPDATE public.booking_messages SET notification_sent_at = now()
  WHERE notification_sent_at IS NULL AND created_at < now() - interval '1 day';
--> statement-breakpoint
UPDATE public.bookings SET status = 'expired', expired_at = now(), cancellation_reason = 'Guide did not respond in time'
  WHERE status = 'pending' AND expires_at < now() - interval '1 day';
