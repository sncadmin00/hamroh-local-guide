-- Where a guide's money goes changes only through update-payout-details, which asks for the e-mailed code
-- and writes with the service key. A signed-in session, the guide's or an admin's, cannot write these fields itself.
CREATE OR REPLACE FUNCTION public.guard_payout_details()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND (
    (TG_OP = 'INSERT' AND (NEW.payout_method IS NOT NULL OR NEW.payout_details IS NOT NULL OR NEW.payout_details_updated_at IS NOT NULL))
    OR (TG_OP = 'UPDATE' AND (
      NEW.payout_method IS DISTINCT FROM OLD.payout_method
      OR NEW.payout_details IS DISTINCT FROM OLD.payout_details
      OR NEW.payout_details_updated_at IS DISTINCT FROM OLD.payout_details_updated_at))
  ) THEN
    RAISE EXCEPTION 'Payout details change only with a confirmation code' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_payout_details() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_payout_details ON public.guides;
--> statement-breakpoint
CREATE TRIGGER guard_payout_details BEFORE INSERT OR UPDATE ON public.guides
FOR EACH ROW EXECUTE FUNCTION public.guard_payout_details();
