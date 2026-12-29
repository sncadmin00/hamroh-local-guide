import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useWishlist, type WishlistItem } from "@/hooks/useWishlist";
import { Icon, Pic, useWords } from "./base";
import { Win } from "./BookWin";
import { useCabWords } from "./cab-words";
import type { useCatalog } from "./catalog";
import { askFolder, useFolderAsk, type FolderAsk } from "./folder-ask";

type Catalog = ReturnType<typeof useCatalog>;
export type FolderTile = { id: string | null; name: string; count: number; covers: { src: string | null; name: string }[] };

/** Folders with the cards that can be shown now. Cards saved before folders existed come first, under "Favourites". */
export function folderTiles(wish: ReturnType<typeof useWishlist>, catalog: Catalog, rest: string): FolderTile[] {
  const cover = (i: WishlistItem) => {
    const t = i.type === "tour" ? catalog.tours.find((x) => x.id === i.id) : undefined, g = i.type === "guide" ? catalog.guides.find((x) => x.id === i.id) : undefined, p = i.type === "place" ? catalog.places.find((x) => x.id === i.id) : undefined;
    return t ? { src: t.cover, name: t.name } : g ? { src: g.photo, name: g.name } : p ? { src: p.photo_url, name: p.label } : null;
  };
  const known = new Set(wish.collections.map((x) => x.id));
  const tile = (id: string | null, name: string): FolderTile => {
    const inside = wish.items.filter((i) => (i.collectionId && known.has(i.collectionId) ? i.collectionId : null) === id).map(cover).filter((x) => x !== null);
    return { id, name, count: inside.length, covers: inside.slice(0, 4) };
  };
  const loose = tile(null, rest);
  return [...(loose.count ? [loose] : []), ...wish.collections.map((x) => tile(x.id, x.name))];
}

export const FolderFace = ({ tile }: { tile: FolderTile }) => (
  <>
    <span className={`fd_c fd${tile.covers.length}`}>{tile.covers.length ? tile.covers.map((x, i) => <Pic key={i} src={x.src} name={x.name} />) : <Icon n="hrt" />}</span>
    <b>{tile.name}</b><small>{tile.count}</small>
  </>
);

export function FolderHost({ catalog }: { catalog: Catalog }) {
  const ask = useFolderAsk();
  useEffect(() => () => askFolder(null), []);
  // The last message would cover the bottom of the sheet.
  useEffect(() => { if (ask) toast.dismiss(); }, [ask]);
  return ask ? <Sheet key={ask.step + ("thing" in ask ? ask.thing.id : ask.folder.id)} ask={ask} catalog={catalog} /> : null;
}

function Sheet({ ask, catalog }: { ask: FolderAsk; catalog: Catalog }) {
  const { w } = useWords();
  const { c } = useCabWords();
  const wish = useWishlist();
  const [typed, setTyped] = useState<string | null>(null), [naming, setNaming] = useState(false), [busy, setBusy] = useState(false);
  const tiles = useMemo(() => folderTiles(wish, catalog, w("saved")), [wish, catalog, w]);
  const close = () => askFolder(null);
  // Not `autoFocus`: the window must first remember which heart to return to.
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { field.current?.focus(); field.current?.select(); }, [naming, wish.ready]);
  const run = async (f: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try { await f(); close(); } catch { toast.error(w("notSent")); setBusy(false); }
  };
  if (!wish.ready) return null;

  const id = "folder" in ask ? ask.folder.id : null;
  if (ask.step === "menu") return (
    <Win kind="fd_" title={ask.folder.name} close={close}>
      <div className="wn_i"><h2>{ask.folder.name}</h2>
        {id ? <button type="button" className="fd_m" onClick={() => askFolder({ ...ask, step: "rename" })}>{c("rename")}</button> : null}
        {ask.folder.things.length ? <button type="button" className="fd_m" onClick={() => askFolder({ ...ask, step: "pick" })}>{c("move")}</button> : null}
        {id ? <button type="button" className="fd_m r" onClick={() => askFolder({ ...ask, step: "delete" })}>{c("dropFolder")}</button> : null}
      </div>
    </Win>
  );
  if (ask.step === "pick") return (
    <Win kind="fd_" title={c("move")} close={close}>
      <div className="wn_i"><h2>{c("move")}</h2>
        <div className="fd_l">{ask.folder.things.map((x) => <button key={x.type + x.id} type="button" onClick={() => askFolder({ step: "move", thing: x })}><Pic src={x.photo} name={x.name} /><b>{x.name}</b><Icon n="go" /></button>)}</div>
      </div>
    </Win>
  );
  if (ask.step === "delete" && id) return (
    <Win kind="fd_" title={c("dropFolderQ")} close={close}>
      <div className="wn_i"><h2>{c("dropFolderQ")}</h2><p>{c("staySaved")}</p>
        <div className="wn_b"><button type="button" className="nB" onClick={close}>{c("keep")}</button><button type="button" className="bt" disabled={busy} onClick={() => void run(async () => { await wish.deleteCollection(id); ask.gone(); })}>{c("dropFolder")}</button></div>
      </div>
    </Win>
  );

  const same = (name: string) => wish.collections.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());
  const form = (start: string, send: (name: string) => Promise<unknown>, title: string) => {
    const name = typed ?? start;
    const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) void run(() => send(name.trim())); };
    return (
      <Win kind="fd_" title={title} close={close}>
        <form className="wn_i" onSubmit={submit}><h2>{title}</h2>
          <div className="fm"><label>{c("folderName")}<input ref={field} maxLength={80} value={name} onChange={(e) => setTyped(e.target.value)} /></label></div>
          <button type="submit" className="bt" disabled={busy || !name.trim()}>{c("save")}</button>
        </form>
      </Win>
    );
  };
  if ("folder" in ask) return id ? form(ask.folder.name, (name) => wish.renameCollection(id, name), c("rename")) : null;

  const { thing } = ask;
  const saved = wish.items.find((i) => i.type === thing.type && i.id === thing.id);
  const put = async (id: string | null, name: string) => {
    if (!saved || (saved.collectionId ?? null) !== id) await wish.save(thing.type, thing.id, id);
    toast(c("savedTo", name), { action: { label: c("change"), onClick: () => askFolder({ step: "move", thing }) } });
  };
  // A second folder with the same name would only confuse: the card goes to the first one.
  const create = async (name: string) => { const f = same(name) ?? (await wish.createCollection(name)); await put(f.id, f.name); };
  if (naming || !wish.collections.length) return form(wish.collections.length ? "" : thing.city, create, c("newFolder"));

  const title = saved ? c("move") : c("toSaved");
  return (
    <Win kind="fd_" title={`${title}: ${thing.name}`} close={close}>
      <div className="wn_i"><h2>{title}</h2>
        <div className="fd_g">
          {tiles.map((t) => <button key={t.id ?? "none"} type="button" className="fd_t" disabled={busy} aria-pressed={!!saved && (saved.collectionId ?? null) === t.id} onClick={() => void run(() => put(t.id, t.name))}><FolderFace tile={t} /></button>)}
          <button type="button" className="fd_t" onClick={() => setNaming(true)}><span className="fd_c fd0"><Icon n="plus" /></span><b>{c("newFolder")}</b></button>
        </div>
      </div>
    </Win>
  );
}
