-- A completed booking counts in the guide's tours, opens the review, pays the referral and enters the statement.
-- So a guide may complete only a confirmed booking whose start (Asia/Tashkent) has passed. Admins and the service key keep their paths.
-- Without a start time the day must be over, as in expire-bookings.
CREATE OR REPLACE FUNCTION public.guard_booking_completion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed'
    AND (OLD.status IS DISTINCT FROM 'confirmed' OR (OLD.date + COALESCE(OLD.start_time, time '23:59')) AT TIME ZONE 'Asia/Tashkent' > now())
  THEN
    RAISE EXCEPTION 'A booking is completed only after a confirmed tour has started' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_booking_completion() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_booking_completion ON public.bookings;
--> statement-breakpoint
CREATE TRIGGER guard_booking_completion BEFORE UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.guard_booking_completion();
--> statement-breakpoint
-- The order of tours is set by admins. upsert-tour ignores it, and so does a guide's direct write, drafts included.
CREATE OR REPLACE FUNCTION public.guard_tour_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.sort_order := CASE WHEN TG_OP = 'UPDATE' THEN OLD.sort_order ELSE 0 END;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_tour_order() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_tour_order ON public.tours;
--> statement-breakpoint
CREATE TRIGGER guard_tour_order BEFORE INSERT OR UPDATE ON public.tours
FOR EACH ROW EXECUTE FUNCTION public.guard_tour_order();
