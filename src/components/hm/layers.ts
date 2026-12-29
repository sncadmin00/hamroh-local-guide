import { useEffect, useRef, type RefObject } from "react";

/** Open menus and windows, innermost last. Escape closes only the innermost one. */
const stack: { close: () => void }[] = [];
if (typeof document !== "undefined") document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || !stack.length) return;
  e.preventDefault();
  stack.at(-1)!.close();
});

/**
 * While open: Escape closes, focus moves inside and comes back to where it was.
 * `modal` also stops the page behind from scrolling and keeps Tab inside.
 */
export function useLayer(open: boolean, close: () => void, box?: RefObject<HTMLElement | null>, modal = false) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const me = { close: () => latest.current() };
    stack.push(me);
    const back = document.activeElement as HTMLElement | null;
    const el = box?.current;
    if (el) {
      if (!el.hasAttribute("tabindex")) el.tabIndex = -1;
      if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    }
    const tab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !el || stack.at(-1) !== me) return;
      const all = [...el.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input,textarea,summary,[tabindex='0']")].filter((x) => x.offsetParent && !x.closest("[inert]"));
      if (!all.length) return;
      const at = document.activeElement;
      if (e.shiftKey ? at === all[0] || at === el : at === all.at(-1)) { e.preventDefault(); all.at(e.shiftKey ? -1 : 0)!.focus(); }
    };
    if (modal) { document.addEventListener("keydown", tab); document.documentElement.classList.add("hm-lock"); }
    return () => {
      stack.splice(stack.indexOf(me), 1);
      if (modal) { document.removeEventListener("keydown", tab); if (!document.querySelector("[data-hm-modal]")) document.documentElement.classList.remove("hm-lock"); }
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [open, box, modal]);
}
