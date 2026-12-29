import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type WishlistType =
  "guide" | "tour" | "city" | "place" | "article" | "spotlight";
export type WishlistItem = {
  type: WishlistType;
  id: string;
  dbId?: string;
  collectionId?: string | null;
};
export type WishlistCollection = {
  id: string;
  name: string;
  emoji: string;
  created_at: string;
};

const STORAGE_KEY = "hamroh:wishlist";
const EVENT = "hamroh:wishlist:change";

function readGuest(): WishlistItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as WishlistItem[]) : [];
  } catch {
    return [];
  }
}

function writeGuest(items: WishlistItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(EVENT));
  } catch {
    /* ignore */
  }
}

const changed = () => window.dispatchEvent(new CustomEvent(EVENT));
const check = <T extends { error: { message: string } | null }>(r: T) => {
  if (r.error) throw new Error(r.error.message);
  return r;
};
const wishlists = () => supabase.from("wishlists" as any);
const folders = () => supabase.from("wishlist_collections" as any);

/** Saved cards and their folders. `collectionId` null means the card has no folder and stays under "Favourites". */
export function useWishlist() {
  // `undefined` while the session is being restored.
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [collections, setCollections] = useState<WishlistCollection[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) setUserId(data.session?.user.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const uid = session?.user.id ?? null;
      setUserId(uid);
      // Deferred: awaiting Supabase inside this callback deadlocks auth.
      if (uid)
        setTimeout(async () => {
          const guest = readGuest();
          if (!guest.length) return;
          const { error } = await wishlists().upsert(
            guest.map((g) => ({
              user_id: uid,
              item_type: g.type,
              item_id: g.id,
            })),
            { onConflict: "user_id,item_type,item_id", ignoreDuplicates: true },
          );
          // Kept on the device until they are safely in the account.
          if (error) return;
          localStorage.removeItem(STORAGE_KEY);
          changed();
        }, 0);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const reload = useCallback(async () => {
    if (userId === undefined) return;
    if (userId) {
      const [w, c] = await Promise.all([
        wishlists()
          .select("id, item_type, item_id, collection_id")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        folders()
          .select("id, name, emoji, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: true }),
      ]);
      // A failed request leaves what is already on the screen.
      if (w.error || c.error) return;
      setItems(
        (w.data as any[]).map((r) => ({
          type: r.item_type,
          id: r.item_id,
          dbId: r.id,
          collectionId: r.collection_id,
        })),
      );
      setCollections(c.data as unknown as WishlistCollection[]);
    } else {
      setItems(readGuest());
      setCollections([]);
    }
    setReady(true);
  }, [userId]);

  useEffect(() => {
    void reload();
    const onChange = () => void reload();
    window.addEventListener(EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [reload]);

  const isWishlisted = useCallback(
    (type: WishlistType, id: string) =>
      items.some((i) => i.type === type && i.id === id),
    [items],
  );

  /** Saves a card into a folder, or moves it there when it is already saved. */
  const save = useCallback(
    async (type: WishlistType, id: string, collectionId: string | null) => {
      if (!userId) {
        const guest = readGuest();
        if (!guest.some((i) => i.type === type && i.id === id))
          writeGuest([...guest, { type, id }]);
        return;
      }
      try {
        check(
          await wishlists().upsert(
            {
              user_id: userId,
              item_type: type,
              item_id: id,
              collection_id: collectionId,
            },
            { onConflict: "user_id,item_type,item_id" },
          ),
        );
      } finally {
        changed();
      }
    },
    [userId],
  );

  const remove = useCallback(
    async (type: WishlistType, id: string) => {
      setItems((all) => all.filter((i) => !(i.type === type && i.id === id)));
      if (!userId)
        return writeGuest(
          readGuest().filter((i) => !(i.type === type && i.id === id)),
        );
      try {
        check(
          await wishlists()
            .delete()
            .eq("user_id", userId)
            .eq("item_type", type)
            .eq("item_id", id),
        );
      } finally {
        changed();
      }
    },
    [userId],
  );

  const createCollection = useCallback(
    async (name: string) => {
      if (!userId) throw new Error("Unauthorized");
      const { data } = check(
        await folders()
          .insert({
            user_id: userId,
            name: name.trim().slice(0, 80),
            emoji: "❤️",
          })
          .select()
          .single(),
      );
      changed();
      return data as unknown as WishlistCollection;
    },
    [userId],
  );

  const renameCollection = useCallback(
    async (id: string, name: string) => {
      if (!userId) throw new Error("Unauthorized");
      check(
        await folders()
          .update({ name: name.trim().slice(0, 80) })
          .eq("id", id)
          .eq("user_id", userId)
          .select("id")
          .single(),
      );
      changed();
    },
    [userId],
  );

  /** The cards inside stay saved, without a folder. */
  const deleteCollection = useCallback(
    async (id: string) => {
      if (!userId) throw new Error("Unauthorized");
      check(await folders().delete().eq("id", id).eq("user_id", userId));
      changed();
    },
    [userId],
  );

  return {
    items,
    collections,
    ready,
    userId,
    isWishlisted,
    save,
    remove,
    createCollection,
    renameCollection,
    deleteCollection,
  };
}
