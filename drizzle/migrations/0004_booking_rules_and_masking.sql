-- Rules agreed with the owner: one hour between tours, contacts hidden, 48 h free cancellation.
-- Every statement can be run again. Safe for the published mobile app 1.0.1.

-- 1. Exactly one hour between two tours of a guide. The old check added the guide's own setting twice.
CREATE OR REPLACE FUNCTION public.bookings_prevent_time_conflict()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'public' SET "TimeZone" TO 'Asia/Tashkent'
AS $function$
DECLARE
  c_gap constant interval := interval '60 minutes';
  v_start timestamptz;
  v_end   timestamptz;
BEGIN
  IF NEW.status NOT IN ('pending', 'confirmed') OR NEW.start_time IS NULL OR NEW.date IS NULL OR NEW.guide_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_start := (NEW.date::text || ' ' || NEW.start_time::text)::timestamptz;
  v_end   := v_start + make_interval(mins => COALESCE(NEW.duration_minutes, 120));

  -- Serialize concurrent inserts/updates for the same guide.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.guide_id::text, 42));

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.guide_id = NEW.guide_id
      AND b.status IN ('pending', 'confirmed')
      AND b.start_time IS NOT NULL
      AND b.date IS NOT NULL
      AND b.id IS DISTINCT FROM NEW.id
      AND (b.date::text || ' ' || b.start_time::text)::timestamptz < v_end + c_gap
      AND (b.date::text || ' ' || b.start_time::text)::timestamptz
          + make_interval(mins => COALESCE(b.duration_minutes, 120)) > v_start - c_gap
  ) THEN
    RAISE EXCEPTION 'TIME_CONFLICT: guide already has a booking within an hour of this time'
      USING ERRCODE = 'exclusion_violation';
  END IF;

  -- Time closed by the guide is exact, without a gap.
  IF EXISTS (
    SELECT 1 FROM public.guide_time_blocks gb
    WHERE gb.guide_id = NEW.guide_id AND gb.starts_at < v_end AND gb.ends_at > v_start
  ) THEN
    RAISE EXCEPTION 'TIME_BLOCKED: guide has manually blocked this time interval'
      USING ERRCODE = 'exclusion_violation';
  END IF;

  RETURN NEW;
END;
$function$;
--> statement-breakpoint

-- 2. Contacts become •••. Same rules as src/lib/mask-contacts.ts: change both together.
-- Dates, times, prices and map links are hidden from the search first (digits moved to U+E000…), then put back.
CREATE OR REPLACE FUNCTION public.mask_contacts(p_text text)
 RETURNS text LANGUAGE plpgsql IMMUTABLE
AS $function$
DECLARE
  c_plain  constant text := '0123456789@';
  c_hidden constant text := U&'\E000\E001\E002\E003\E004\E005\E006\E007\E008\E009\E00A';
  c_dots   constant text := '•••';
  v text := p_text;
  v_pat text;
  v_parts text[];
  v_hits text[];
  v_out text;
  i int;
BEGIN
  IF v IS NULL OR v = '' THEN RETURN v; END IF;
  v := regexp_replace(v, '[A-Za-z0-9_.+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+', c_dots, 'g');
  v := regexp_replace(v, '(?<![A-Za-z0-9])(?:https?://)?(?:[a-z0-9-]+\.)?(?:t\.me|telegram\.me|telegram\.dog|wa\.me|whatsapp\.com|instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|m\.me|vk\.com|vk\.me|ok\.ru|viber\.com|tiktok\.com|linkedin\.com|x\.com|twitter\.com)(?![A-Za-z0-9.-])(?:[/?]\S*)?', c_dots, 'gi');
  v := regexp_replace(v, '(?:tg|viber|whatsapp|tel|mailto):(?://)?[^\s]+', c_dots, 'gi');
  FOREACH v_pat IN ARRAY ARRAY[
    'https?://(?:[a-z0-9-]+\.)*(?:hamrohim\.com|google\.[a-z]+|goo\.gl|yandex\.[a-z]+|2gis\.[a-z]+)/\S*',
    '(?<!\d)(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?!\d)',
    '(?<![\d.])(?:0?[1-9]|[12]\d|3[01])[./](?:0?[1-9]|1[0-2])(?:[./](?:20)?\d\d)?(?![\d./])',
    '(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?![\d:])',
    '(?<!\d)\d{1,3}(?:[\s.,''’]\d{3})+(?=\s*(?:сум|сўм|so|sum|uzs|\$|usd|€|eur|₽|руб))',
    '(?<!\d)(?<!(?:^|\D)(?!\d00)\d{2,3}[\s()-]{1,3})\d{1,2}[\s.,''’]\d{3}[\s.,''’]\d{3}(?!\d)(?![\s-]\d{2}(?!\d))',
    '(?<!\d)(?<!(?:^|\D)(?!\d00)\d{2,3}[\s()-]{1,3})\d{1,3}[\s.,''’]\d00(?!\d)(?![\s-]\d{2}(?!\d))',
    '(?<!\d)(?<!(?:^|\D)(?!\d00)\d{2,3}[\s()-]{1,3})\d{2,5}000(?!\d)'
  ] LOOP
    SELECT array_agg(m[1] ORDER BY n) INTO v_hits FROM regexp_matches(v, '(' || v_pat || ')', 'gi') WITH ORDINALITY AS r(m, n);
    CONTINUE WHEN v_hits IS NULL;
    v_parts := regexp_split_to_array(v, v_pat, 'i');
    v_out := v_parts[1];
    FOR i IN 1 .. array_length(v_hits, 1) LOOP
      v_out := v_out || translate(v_hits[i], c_plain, c_hidden) || COALESCE(v_parts[i + 1], '');
    END LOOP;
    v := v_out;
  END LOOP;
  v := regexp_replace(v, '@[A-Za-z][A-Za-z0-9_.]{2,}', c_dots, 'g');
  v := regexp_replace(v, '\+\s?\d(?:[\s().-]{0,3}\d){6,}', c_dots, 'g');
  v := regexp_replace(v, '(?<!\d)\(?\d(?:[\s().-]{0,3}\d){8,}', c_dots, 'g');
  v := regexp_replace(v, '(?<!\d)\d{3}[\s-]\d{2}[\s-]\d{2}(?!\d)', c_dots, 'g');
  RETURN translate(v, c_hidden, c_plain);
END;
$function$;
--> statement-breakpoint

-- 3. Chat text is masked whoever writes it: site, bot or the mobile app directly.
CREATE OR REPLACE FUNCTION public.booking_messages_mask_body()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  -- The update policy exists for read marks: nobody may rewrite the other person's words.
  IF TG_OP = 'UPDATE' AND NEW.body IS DISTINCT FROM OLD.body AND auth.uid() IS NOT NULL AND auth.uid() <> OLD.sender_id THEN
    RAISE EXCEPTION 'Only the sender can change a message';
  END IF;
  NEW.body := public.mask_contacts(NEW.body);
  RETURN NEW;
END;
$function$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS booking_messages_mask_body ON public.booking_messages;
--> statement-breakpoint
CREATE TRIGGER booking_messages_mask_body BEFORE INSERT OR UPDATE OF body ON public.booking_messages
  FOR EACH ROW EXECUTE FUNCTION public.booking_messages_mask_body();
--> statement-breakpoint

-- 4a. A proposal can now sit on a confirmed booking. Before this release a confirmed booking could only keep a forgotten one.
-- Runs once: the column added below marks that it is done.
DO $do$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'cancelled_at') THEN
    UPDATE public.bookings SET proposed_date = NULL, proposed_time = NULL, proposed_note = NULL, proposed_at = NULL
      WHERE status <> 'pending' AND proposed_date IS NOT NULL;
  END IF;
END $do$;
--> statement-breakpoint

-- 4b. Who cancelled, when, and whether it was free (48 h or more before the start, Tashkent time).
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by text,
  ADD COLUMN IF NOT EXISTS cancelled_free boolean;
--> statement-breakpoint
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_cancelled_by_check;
--> statement-breakpoint
ALTER TABLE public.bookings ADD CONSTRAINT bookings_cancelled_by_check CHECK (cancelled_by IN ('client', 'guide', 'admin'));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.bookings_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'public' SET "TimeZone" TO 'Asia/Tashkent'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := v_uid IS NOT NULL AND public.has_role(v_uid, 'admin');
BEGIN
  -- Texts the other side reads.
  IF TG_OP = 'INSERT' OR NEW.notes IS DISTINCT FROM OLD.notes THEN NEW.notes := public.mask_contacts(NEW.notes); END IF;
  IF TG_OP = 'INSERT' OR NEW.customer_name IS DISTINCT FROM OLD.customer_name THEN NEW.customer_name := public.mask_contacts(NEW.customer_name); END IF;
  IF TG_OP = 'INSERT' OR NEW.proposed_note IS DISTINCT FROM OLD.proposed_note THEN NEW.proposed_note := public.mask_contacts(NEW.proposed_note); END IF;
  IF TG_OP = 'INSERT' OR NEW.cancellation_reason IS DISTINCT FROM OLD.cancellation_reason THEN NEW.cancellation_reason := public.mask_contacts(NEW.cancellation_reason); END IF;
  IF TG_OP = 'INSERT' THEN RETURN NEW; END IF;

  -- A guide's own client may answer a request, not move it, revive it or change who booked.
  IF v_uid IS NOT NULL AND NOT v_admin AND pg_trigger_depth() < 2 THEN
    IF NEW.date IS DISTINCT FROM OLD.date
      OR NEW.start_time IS DISTINCT FROM OLD.start_time
      OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes
      OR NEW.slot_id IS DISTINCT FROM OLD.slot_id
      OR NEW.notes IS DISTINCT FROM OLD.notes
      OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
      OR NEW.customer_email IS DISTINCT FROM OLD.customer_email
      OR NEW.customer_telegram_user_id IS DISTINCT FROM OLD.customer_telegram_user_id
      OR NEW.customer_telegram_chat_id IS DISTINCT FROM OLD.customer_telegram_chat_id
      OR NEW.customer_telegram_username IS DISTINCT FROM OLD.customer_telegram_username
      OR (OLD.status IN ('cancelled', 'declined', 'expired') AND NEW.status IS DISTINCT FROM OLD.status)
    THEN
      RAISE EXCEPTION 'This booking field can only be changed by Hamroh';
    END IF;
    NEW.cancelled_at := OLD.cancelled_at;
    NEW.cancelled_by := OLD.cancelled_by;
    NEW.cancelled_free := OLD.cancelled_free;
  END IF;

  -- Confirming the original time drops the guide's own proposal.
  IF NEW.status = 'confirmed' AND OLD.status = 'pending' THEN
    NEW.proposed_date := NULL; NEW.proposed_time := NULL; NEW.proposed_note := NULL; NEW.proposed_at := NULL;
  END IF;

  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    NEW.cancelled_at := now();
    IF v_admin THEN NEW.cancelled_by := 'admin';
    ELSIF v_uid IS NOT NULL THEN NEW.cancelled_by := CASE WHEN v_uid = OLD.user_id THEN 'client' ELSE 'guide' END;
    END IF;
    NEW.cancelled_free := NEW.cancelled_by IS DISTINCT FROM 'client'
      OR OLD.status = 'pending'
      OR (OLD.date::text || ' ' || COALESCE(OLD.start_time, '23:59')::text)::timestamptz >= now() + interval '48 hours';
  END IF;
  RETURN NEW;
END;
$function$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS bookings_guard ON public.bookings;
--> statement-breakpoint
CREATE TRIGGER bookings_guard BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.bookings_guard();
--> statement-breakpoint

-- 5. Only checked and published guides, and their tours, are public.
CREATE OR REPLACE FUNCTION public.guide_is_public(p_guide uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT EXISTS (SELECT 1 FROM public.guides WHERE id = p_guide AND published AND verified) $function$;
--> statement-breakpoint
DROP POLICY IF EXISTS "Public can view published guides" ON public.guides;
--> statement-breakpoint
CREATE POLICY "Public can view published guides" ON public.guides FOR SELECT USING (
  (published = true AND verified = true)
  OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
  OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'::app_role))
);
--> statement-breakpoint
DROP POLICY IF EXISTS "Tours viewable by everyone when published" ON public.tours;
--> statement-breakpoint
CREATE POLICY "Tours viewable by everyone when published" ON public.tours FOR SELECT USING (published = true AND public.guide_is_public(guide_id));
--> statement-breakpoint

-- 7. People applying to become a guide have no account yet, so their AI requests are counted by hashed address.
CREATE TABLE IF NOT EXISTS public.ai_guest_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  who text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ai_guest_usage_created_idx ON public.ai_guest_usage (created_at, who);
--> statement-breakpoint
ALTER TABLE public.ai_guest_usage ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.ai_guest_usage FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT ALL ON public.ai_guest_usage TO service_role;
--> statement-breakpoint
-- Deleting a booking without a slot silently did nothing: a BEFORE DELETE trigger has to return OLD.
CREATE OR REPLACE FUNCTION public.sync_slot_on_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.slot_id IS NOT NULL THEN
    UPDATE public.guide_availability_slots
    SET is_booked = true, booking_id = NEW.id
    WHERE id = NEW.slot_id AND is_booked = false;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Slot is already booked or does not exist';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.slot_id IS NOT NULL
     AND NEW.status IN ('cancelled','declined') AND OLD.status NOT IN ('cancelled','declined') THEN
    UPDATE public.guide_availability_slots
    SET is_booked = false, booking_id = NULL
    WHERE id = OLD.slot_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.slot_id IS NOT NULL THEN
      UPDATE public.guide_availability_slots
      SET is_booked = false, booking_id = NULL
      WHERE id = OLD.slot_id;
    END IF;
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$function$;
