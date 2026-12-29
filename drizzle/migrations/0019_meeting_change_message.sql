-- The meeting point is read live from the tour, so a booked tourist is told when it moves.
-- The change waits until the guide has not touched it for five minutes; then one chat line goes out and the unread-message job notifies as usual.
CREATE TABLE IF NOT EXISTS public.tour_meeting_changes (
  tour_id uuid PRIMARY KEY REFERENCES public.tours(id) ON DELETE CASCADE,
  old_point text,
  old_lat double precision,
  old_lng double precision,
  first_at timestamptz NOT NULL DEFAULT now(),
  last_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE public.tour_meeting_changes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.tour_meeting_changes FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT ALL ON public.tour_meeting_changes TO service_role;
--> statement-breakpoint
-- An automatic line comes from the guide, but it is not an answer to the tourist.
ALTER TABLE public.booking_messages ADD COLUMN IF NOT EXISTS auto boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.booking_messages_keep_auto()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  -- Only the server marks a line as automatic: the mark takes it out of the guide's answer time.
  IF auth.uid() IS NOT NULL THEN NEW.auto := TG_OP = 'UPDATE' AND OLD.auto; END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.booking_messages_keep_auto() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS booking_messages_keep_auto ON public.booking_messages;
--> statement-breakpoint
CREATE TRIGGER booking_messages_keep_auto BEFORE INSERT OR UPDATE OF auto ON public.booking_messages
FOR EACH ROW EXECUTE FUNCTION public.booking_messages_keep_auto();
--> statement-breakpoint
-- True when the words name the same place: only spaces, signs, capitals or one letter of a long word differ. Digits and short words must match.
CREATE OR REPLACE FUNCTION public.same_place_words(_a text, _b text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE
  a text[] := regexp_split_to_array(btrim(regexp_replace(translate(lower(coalesce(_a, '')), 'ё''’‘ʻʼ`', 'е'), '[^[:alnum:]]+', ' ', 'g')), ' ');
  b text[] := regexp_split_to_array(btrim(regexp_replace(translate(lower(coalesce(_b, '')), 'ё''’‘ʻʼ`', 'е'), '[^[:alnum:]]+', ' ', 'g')), ' ');
  x text; y text;
BEGIN
  IF array_to_string(a, '') = array_to_string(b, '') THEN RETURN true; END IF;
  IF cardinality(a) <> cardinality(b) THEN RETURN false; END IF;
  FOR i IN 1 .. cardinality(a) LOOP
    x := a[i]; y := b[i];
    CONTINUE WHEN x = y;
    IF least(length(x), length(y)) < 5 OR x ~ '\d' OR y ~ '\d' THEN RETURN false; END IF;
    WHILE x <> '' AND left(x, 1) = left(y, 1) LOOP x := substr(x, 2); y := substr(y, 2); END LOOP;
    WHILE x <> '' AND right(x, 1) = right(y, 1) LOOP x := left(x, -1); y := left(y, -1); END LOOP;
    IF length(x) > 1 OR length(y) > 1 THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
END;
$$;
--> statement-breakpoint
-- True when the point on the map moved by more than about 50 metres. A point set for the first time is not a move.
CREATE OR REPLACE FUNCTION public.pin_moved(_lat1 double precision, _lng1 double precision, _lat2 double precision, _lng2 double precision)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT coalesce(sqrt(power((_lat2 - _lat1) * 111320, 2) + power((_lng2 - _lng1) * 111320 * cos(radians(_lat1)), 2)) > 50, false)
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.note_meeting_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF public.same_place_words(OLD.meeting_point, NEW.meeting_point) AND NOT public.pin_moved(OLD.meeting_lat, OLD.meeting_lng, NEW.meeting_lat, NEW.meeting_lng) THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE tour_id = NEW.id AND status IN ('pending', 'confirmed') AND date >= (now() AT TIME ZONE 'Asia/Tashkent')::date) THEN
    INSERT INTO public.tour_meeting_changes AS c (tour_id, old_point, old_lat, old_lng) VALUES (NEW.id, OLD.meeting_point, OLD.meeting_lat, OLD.meeting_lng)
    ON CONFLICT (tour_id) DO UPDATE SET last_at = now();
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.note_meeting_change() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS note_meeting_change ON public.tours;
--> statement-breakpoint
CREATE TRIGGER note_meeting_change AFTER UPDATE OF meeting_point, meeting_lat, meeting_lng ON public.tours
FOR EACH ROW EXECUTE FUNCTION public.note_meeting_change();
--> statement-breakpoint
-- Called every minute by the chat-notifications job. A place that was emptied waits until a new one is written. Returns the number of chat lines.
CREATE OR REPLACE FUNCTION public.send_meeting_changes()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  r record;
  n integer;
  total integer := 0;
BEGIN
  FOR r IN
    SELECT c.*, btrim(t.meeting_point) AS place, g.user_id AS sender, public.same_place_words(c.old_point, t.meeting_point) AS same_words,
      public.pin_moved(c.old_lat, c.old_lng, t.meeting_lat, t.meeting_lng) AS moved
    FROM public.tour_meeting_changes c JOIN public.tours t ON t.id = c.tour_id JOIN public.guides g ON g.id = t.guide_id
    WHERE c.last_at <= now() - interval '5 minutes' AND btrim(coalesce(t.meeting_point, '')) <> '' AND g.user_id IS NOT NULL
    FOR UPDATE OF c SKIP LOCKED
  LOOP
    INSERT INTO public.booking_messages (booking_id, sender_id, sender_role, body, auto)
    SELECT b.id, r.sender, 'guide', CASE WHEN r.same_words AND r.moved
        THEN CASE left(coalesce(b.locale, p.locale, 'ru'), 2) WHEN 'en' THEN 'New meeting point on the map: ' WHEN 'uz' THEN 'Xaritada yangi uçraşuv nuqtasi: ' ELSE 'Новая точка встречи на карте: ' END
        ELSE CASE left(coalesce(b.locale, p.locale, 'ru'), 2) WHEN 'en' THEN 'New meeting place: ' WHEN 'uz' THEN 'Yangi uçraşuv joyi: ' ELSE 'Новое место встречи: ' END END || r.place, true
    FROM public.bookings b LEFT JOIN public.profiles p ON p.id = b.user_id
    WHERE b.tour_id = r.tour_id AND b.status IN ('pending', 'confirmed') AND b.user_id IS NOT NULL
      AND (b.date + coalesce(b.start_time, time '23:59')) AT TIME ZONE 'Asia/Tashkent' > now()
      -- Booked after the last edit: already saw this place. Put back as it was: only those who booked in between need a word.
      AND b.created_at < r.last_at AND (NOT r.same_words OR r.moved OR b.created_at > r.first_at);
    GET DIAGNOSTICS n = ROW_COUNT;
    total := total + n;
    DELETE FROM public.tour_meeting_changes WHERE tour_id = r.tour_id;
  END LOOP;
  RETURN total;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.send_meeting_changes() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.send_meeting_changes() TO service_role;
--> statement-breakpoint
-- As before, but automatic lines are not counted as the guide's answer.
CREATE OR REPLACE FUNCTION public.recompute_guide_response_time(_guide_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_median numeric;
BEGIN
  WITH first_client_msg AS (
    SELECT booking_id, MIN(created_at) AS client_at
    FROM public.booking_messages
    WHERE sender_role = 'client'
    GROUP BY booking_id
  ),
  first_guide_response AS (
    SELECT bm.booking_id, MIN(bm.created_at) AS guide_at, fcm.client_at
    FROM public.booking_messages bm
    JOIN first_client_msg fcm ON fcm.booking_id = bm.booking_id
    WHERE bm.sender_role = 'guide' AND NOT bm.auto AND bm.created_at > fcm.client_at
    GROUP BY bm.booking_id, fcm.client_at
  ),
  diffs AS (
    SELECT EXTRACT(EPOCH FROM (fgr.guide_at - fgr.client_at)) / 60.0 AS minutes
    FROM first_guide_response fgr
    JOIN public.bookings b ON b.id = fgr.booking_id
    WHERE b.guide_id = _guide_id
  )
  SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) INTO v_median FROM diffs;

  UPDATE public.guides SET avg_response_minutes = v_median WHERE id = _guide_id;
END;
$function$
;
