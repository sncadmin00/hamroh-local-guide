-- 1. Prices become soum. The old values are dollars (25 to 500), so a row is converted only while it is still small.
UPDATE public.tours SET
  price_from = round(price_from * 12000, -4),
  fixed_price = round(fixed_price * 12000, -4),
  per_person_price = round(per_person_price * 12000, -4),
  price_by_language = COALESCE((SELECT jsonb_object_agg(key, round(value::numeric * 12000, -4)) FROM jsonb_each_text(price_by_language)), '{}'::jsonb),
  group_prices = COALESCE((SELECT jsonb_object_agg(key, round(value::numeric * 12000, -4)) FROM jsonb_each_text(group_prices)), '{}'::jsonb),
  group_tiers = CASE WHEN jsonb_typeof(group_tiers) = 'array' AND jsonb_array_length(group_tiers) > 0
    THEN (SELECT jsonb_agg(jsonb_set(t, '{price}', to_jsonb(round((t->>'price')::numeric * 12000, -4))) ORDER BY n) FROM jsonb_array_elements(group_tiers) WITH ORDINALITY AS x(t, n))
    ELSE group_tiers END
WHERE price_from > 0 AND price_from < 10000;
--> statement-breakpoint
UPDATE public.guides SET price_per_day = round(price_per_day * 12000, -4) WHERE price_per_day > 0 AND price_per_day < 10000;
--> statement-breakpoint
-- The booking trigger recalculates the fee, the commission and the total from tour_price.
UPDATE public.bookings SET tour_price = round(tour_price * 12000, -4) WHERE tour_price > 0 AND tour_price < 10000;
--> statement-breakpoint
-- 2. The tourist pays the service fee to the guide in cash, so the monthly statement has to include it.
ALTER TABLE public.monthly_statements ADD COLUMN IF NOT EXISTS cash_service_fee numeric NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE public.monthly_statements s SET
  online_revenue = x.online_revenue,
  online_payout_to_guide = x.online_payout,
  cash_revenue = x.cash_revenue,
  cash_commission_to_us = x.cash_commission,
  cash_service_fee = x.cash_fee,
  net_amount = x.online_payout - x.cash_commission - x.cash_fee,
  direction = CASE sign(x.online_payout - x.cash_commission - x.cash_fee) WHEN 1 THEN 'payout' WHEN -1 THEN 'invoice' ELSE 'zero' END
FROM (
  SELECT statement_id,
    COALESCE(sum(tour_price) FILTER (WHERE payment_method = 'online'), 0) AS online_revenue,
    COALESCE(sum(guide_payout_amount) FILTER (WHERE payment_method = 'online'), 0) AS online_payout,
    COALESCE(sum(tour_price) FILTER (WHERE payment_method <> 'online'), 0) AS cash_revenue,
    COALESCE(sum(commission_amount) FILTER (WHERE payment_method <> 'online'), 0) AS cash_commission,
    COALESCE(sum(service_fee_amount) FILTER (WHERE payment_method <> 'online'), 0) AS cash_fee
  FROM public.bookings WHERE statement_id IS NOT NULL AND status = 'completed' GROUP BY statement_id
) x
WHERE x.statement_id = s.id AND s.online_revenue + s.cash_revenue < 10000;
--> statement-breakpoint
-- 3. Hamroh takes no commission for the first three months of a guide. The service fee stays.
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS commission_free_until date DEFAULT (((now() AT TIME ZONE 'Asia/Tashkent')::date + interval '3 months')::date);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.calc_booking_amounts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_commission_pct numeric;
  v_service_fee_pct numeric;
  v_free_until date;
  v_price numeric;
BEGIN
  SELECT (value)::text::numeric INTO v_commission_pct
    FROM public.app_settings WHERE key = 'hamroh_commission_rate';
  v_commission_pct := COALESCE(v_commission_pct, 0.15);

  SELECT commission_free_until INTO v_free_until FROM public.guides WHERE id = NEW.guide_id;
  IF v_free_until IS NOT NULL AND NEW.date <= v_free_until THEN
    v_commission_pct := 0;
  END IF;

  -- The same setting the admin edits and the booking page shows.
  SELECT (value)::text::numeric INTO v_service_fee_pct
    FROM public.app_settings WHERE key = 'hamroh_service_fee_rate';
  v_service_fee_pct := COALESCE(v_service_fee_pct, 0.05);

  v_price := COALESCE(NEW.tour_price, NEW.total, 0);
  IF NEW.tour_price IS NULL THEN NEW.tour_price := v_price; END IF;

  NEW.commission_amount := ROUND(v_price * v_commission_pct);
  NEW.service_fee_amount := ROUND(v_price * v_service_fee_pct);
  NEW.total := v_price + NEW.service_fee_amount;
  NEW.guide_payout_amount := CASE WHEN NEW.payment_method = 'online' THEN v_price - NEW.commission_amount ELSE 0 END;

  RETURN NEW;
END;
$function$;
--> statement-breakpoint
-- A new date can move the tour out of the free period.
DROP TRIGGER IF EXISTS trg_calc_booking_amounts ON public.bookings;
--> statement-breakpoint
CREATE TRIGGER trg_calc_booking_amounts BEFORE INSERT OR UPDATE OF tour_price, payment_method, date ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.calc_booking_amounts();
--> statement-breakpoint
-- A guide must not be able to extend the free period.
CREATE OR REPLACE FUNCTION public.guard_commission_free_until()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin')
     AND NEW.commission_free_until IS DISTINCT FROM OLD.commission_free_until THEN
    RAISE EXCEPTION 'Guides cannot modify the commission period';
  END IF;
  RETURN NEW;
END;
$function$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_commission_free_until ON public.guides;
--> statement-breakpoint
CREATE TRIGGER guard_commission_free_until BEFORE UPDATE ON public.guides FOR EACH ROW EXECUTE FUNCTION public.guard_commission_free_until();
--> statement-breakpoint
-- Anyone may send an application, but only the admin may accept it or confirm the certificate.
CREATE OR REPLACE FUNCTION public.guard_guide_application_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF COALESCE(auth.role(), 'service_role') <> 'service_role' AND NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN
    NEW.status := 'pending';
    NEW.certificate_confirmed := false;
  END IF;
  RETURN NEW;
END;
$function$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS guard_guide_application_insert ON public.guide_applications;
--> statement-breakpoint
CREATE TRIGGER guard_guide_application_insert BEFORE INSERT ON public.guide_applications FOR EACH ROW EXECUTE FUNCTION public.guard_guide_application_insert();
