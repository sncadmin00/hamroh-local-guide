-- A guide can keep a tour draft before the city or the price is chosen. Only an unpublished draft (or one sent back) may lack them:
-- the database itself refuses to send such a tour for review, approve or publish it, whoever writes.
ALTER TABLE public.tours DROP CONSTRAINT IF EXISTS tours_city_unless_draft;
--> statement-breakpoint
ALTER TABLE public.tours ADD CONSTRAINT tours_city_unless_draft
  CHECK (city_id IS NOT NULL OR (published = false AND moderation_status IN ('draft', 'rejected')));
--> statement-breakpoint
ALTER TABLE public.tours DROP CONSTRAINT IF EXISTS tours_price_unless_draft;
--> statement-breakpoint
-- Older tours may have a price without pricing modes, that is enough. NOT VALID: rows already stored are not checked now.
ALTER TABLE public.tours ADD CONSTRAINT tours_price_unless_draft
  CHECK (cardinality(pricing_modes) > 0 OR price_from > 0 OR coalesce(fixed_price, 0) > 0 OR (published = false AND moderation_status IN ('draft', 'rejected'))) NOT VALID;
--> statement-breakpoint
ALTER TABLE public.tours ALTER COLUMN city_id DROP NOT NULL;
