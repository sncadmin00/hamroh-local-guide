import { useEffect } from "react";

const SITE = " — Hamroh";
/** The browser tab: the deepest open window names it; with nothing open the page itself does. */
const open: { text: string; level: number }[] = [];
let base = "";
const wanted = () => open.reduce<{ text: string; level: number } | null>((a, x) => (!a || x.level >= a.level ? x : a), null)?.text ?? base;
const put = () => { const t = wanted(); if (t && document.title !== t) document.title = t; };

export function useTitle(text: string | false | null | undefined, level = 1) {
  useEffect(() => {
    if (!text) return;
    const mine = { text: text.endsWith("Hamroh") ? text : text + SITE, level };
    open.push(mine);
    put();
    return () => { open.splice(open.indexOf(mine), 1); put(); };
  }, [text, level]);
}
export const Title = ({ text }: { text: string }) => { useTitle(text); return null; };

/** The title under every window. The router writes the English one on each step, so it is watched. */
export function useBaseTitle(text: string) {
  useEffect(() => {
    base = text;
    put();
    const watch = new MutationObserver(put);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => { watch.disconnect(); base = ""; };
  }, [text]);
}
