-- The team closes a question in the support chat. A new message from the person opens it again:
-- the question is closed only while closed_at is later than the person's last message.
CREATE TABLE IF NOT EXISTS public.support_threads (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  closed_at timestamptz
);
--> statement-breakpoint
ALTER TABLE public.support_threads ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON public.support_threads FROM anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.support_threads TO authenticated;
--> statement-breakpoint
GRANT ALL ON public.support_threads TO service_role;
--> statement-breakpoint
DROP POLICY IF EXISTS "Admins manage support threads" ON public.support_threads;
--> statement-breakpoint
CREATE POLICY "Admins manage support threads" ON public.support_threads FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
