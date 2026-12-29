-- «Чат с Hamroh»: one thread per signed-in person, answered by the team.
-- Every statement can be run again. The published mobile app 1.0.1 does not use this table.
CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  from_team boolean NOT NULL DEFAULT false,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT support_messages_body_check CHECK (length(btrim(body)) BETWEEN 1 AND 4000)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS support_messages_thread_idx ON public.support_messages (user_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS support_messages_unread_idx ON public.support_messages (user_id) WHERE read_at IS NULL;
--> statement-breakpoint
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Phones, mails and nicks become •••, the same way as in the booking chat.
CREATE OR REPLACE FUNCTION public.support_messages_mask_body()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
BEGIN
  NEW.body := public.mask_contacts(NEW.body);
  RETURN NEW;
END;
$function$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS support_messages_mask_body ON public.support_messages;
--> statement-breakpoint
CREATE TRIGGER support_messages_mask_body BEFORE INSERT OR UPDATE OF body ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.support_messages_mask_body();
--> statement-breakpoint
DROP POLICY IF EXISTS "Own support thread or admin reads" ON public.support_messages;
--> statement-breakpoint
CREATE POLICY "Own support thread or admin reads" ON public.support_messages FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
--> statement-breakpoint
DROP POLICY IF EXISTS "People write to the team, admins answer" ON public.support_messages;
--> statement-breakpoint
CREATE POLICY "People write to the team, admins answer" ON public.support_messages FOR INSERT TO authenticated
  WITH CHECK ((user_id = auth.uid() AND NOT from_team) OR (from_team AND public.has_role(auth.uid(), 'admin')));
--> statement-breakpoint
DROP POLICY IF EXISTS "The receiver marks as read" ON public.support_messages;
--> statement-breakpoint
CREATE POLICY "The receiver marks as read" ON public.support_messages FOR UPDATE TO authenticated
  USING ((user_id = auth.uid() AND from_team) OR (NOT from_team AND public.has_role(auth.uid(), 'admin')))
  WITH CHECK ((user_id = auth.uid() AND from_team) OR (NOT from_team AND public.has_role(auth.uid(), 'admin')));
--> statement-breakpoint
-- Column rights: nobody edits words, dates or the author, and only the read mark can change.
REVOKE ALL ON public.support_messages FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT (id, user_id, from_team, body), UPDATE (read_at) ON public.support_messages TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.support_messages TO service_role;
--> statement-breakpoint
-- The person learns about an answer from the bell. One notice is enough until it is read.
CREATE OR REPLACE FUNCTION public.support_messages_notify()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = NEW.user_id AND type = 'support_reply' AND NOT read) THEN
    INSERT INTO public.notifications (user_id, type, title, body, link)
    VALUES (NEW.user_id, 'support_reply', 'Ответ Hamroh', left(NEW.body, 140), '/help?chat=1');
  END IF;
  RETURN NEW;
END;
$function$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.support_messages_notify() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
DROP TRIGGER IF EXISTS support_messages_notify ON public.support_messages;
--> statement-breakpoint
CREATE TRIGGER support_messages_notify AFTER INSERT ON public.support_messages
  FOR EACH ROW WHEN (NEW.from_team) EXECUTE FUNCTION public.support_messages_notify();
