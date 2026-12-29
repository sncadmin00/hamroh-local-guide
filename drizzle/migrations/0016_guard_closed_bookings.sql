-- A closed booking stays as it was: a guide may not change anything in it. Otherwise a completed tour could leave the statement.
-- A request is confirmed only before its start (Asia/Tashkent); without a start time, before the end of that day, as in 0015.
-- Admins and the service key keep their paths. Travellers have no direct write to bookings at all.
CREATE OR REPLACE FUNCTION public.guard_booking_closed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF OLD.status IN ('completed', 'cancelled', 'declined', 'expired')
    AND to_jsonb(NEW) - 'updated_at' IS DISTINCT FROM to_jsonb(OLD) - 'updated_at'
  THEN
    RAISE EXCEPTION 'A closed booking can only be changed by Hamroh' USING ERRCODE = '42501';
  END IF;
  IF NEW.status = 'confirmed' AND OLD.status IS DISTINCT FROM 'confirmed'
    AND (OLD.date + COALESCE(OLD.start_time, time '23:59')) AT TIME ZONE 'Asia/Tashkent' <= now()
  THEN
    RAISE EXCEPTION 'The start time of this request has passed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_booking_closed() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_booking_closed ON public.bookings;
--> statement-breakpoint
CREATE TRIGGER guard_booking_closed BEFORE UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.guard_booking_closed();
