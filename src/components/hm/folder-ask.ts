import { useSyncExternalStore } from "react";

export type Thing = { type: "tour" | "guide" | "place"; id: string; name: string; city: string };
/** `id` null: cards without a folder. They can be moved, but there is nothing to rename or delete. */
type Folder = { id: string | null; name: string; things: (Thing & { photo: string | null })[] };
/** What the folder sheet is asked to do. One sheet serves all hearts, so it outlives the card that opened it. */
export type FolderAsk = { step: "save" | "move"; thing: Thing } | { step: "menu" | "pick" | "rename" | "delete"; folder: Folder; gone: () => void };

let now: FolderAsk | null = null;
const listeners = new Set<() => void>();
export const askFolder = (a: FolderAsk | null) => { now = a; listeners.forEach((f) => f()); };
export const useFolderAsk = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => now, () => null);
