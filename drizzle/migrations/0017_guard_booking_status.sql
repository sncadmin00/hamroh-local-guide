-- A booking has one of seven statuses, whoever writes it. Checked only when the status is set, so old rows are never blocked.
-- A guide moves it only along these steps; the start is in Asia/Tashkent, without a start time the day must be over, as in 0015:
--   pending -> confirmed (0016: before the start), declined, cancelled
--   confirmed -> declined, cancelled before the start; completed after it (0015)
-- Admins and the service key may still cancel after the start.
CREATE OR REPLACE FUNCTION public.guard_booking_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  END IF;
  IF NEW.status NOT IN ('pending', 'confirmed', 'completed', 'cancelled', 'declined', 'expired', 'no_show') THEN
    RAISE EXCEPTION 'Unknown booking status' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' OR auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF NOT ((OLD.status = 'pending' AND NEW.status IN ('confirmed', 'declined', 'cancelled'))
    OR (OLD.status = 'confirmed' AND NEW.status IN ('declined', 'cancelled', 'completed')))
  THEN
    RAISE EXCEPTION 'A guide cannot set this booking status' USING ERRCODE = '42501';
  END IF;
  IF OLD.status = 'confirmed' AND NEW.status IN ('declined', 'cancelled')
    AND (OLD.date + COALESCE(OLD.start_time, time '23:59')) AT TIME ZONE 'Asia/Tashkent' <= now()
  THEN
    RAISE EXCEPTION 'After the start only Hamroh can cancel this booking' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_booking_status() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_booking_status ON public.bookings;
--> statement-breakpoint
CREATE TRIGGER guard_booking_status BEFORE INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.guard_booking_status();
