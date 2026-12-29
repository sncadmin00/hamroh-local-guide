-- Favourites in folders, on the existing tables. Moving an item between folders is an UPDATE, which had no rule,
-- and an item may only be put into a folder of the same person.
DROP POLICY IF EXISTS "Users add to own wishlist" ON public.wishlists;
--> statement-breakpoint
CREATE POLICY "Users add to own wishlist" ON public.wishlists FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND (collection_id IS NULL OR EXISTS (
    SELECT 1 FROM public.wishlist_collections c WHERE c.id = collection_id AND c.user_id = auth.uid())));
--> statement-breakpoint
DROP POLICY IF EXISTS "Users move own wishlist" ON public.wishlists;
--> statement-breakpoint
CREATE POLICY "Users move own wishlist" ON public.wishlists FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND (collection_id IS NULL OR EXISTS (
    SELECT 1 FROM public.wishlist_collections c WHERE c.id = collection_id AND c.user_id = auth.uid())));
