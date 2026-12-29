/**
 * Where to bring the visitor back after signing in. Kept in localStorage because
 * Google, Telegram and the confirmation email all leave the page, sometimes in another tab.
 */
const KEY = "authReturn";
const HOUR = 3600000;

export const safePath = (v: unknown): string | null =>
  typeof v === "string" && /^\/(?![/\\])/.test(v) && !v.startsWith("/login") ? v : null;

export function rememberReturn(path: string | undefined) {
  try {
    const p = safePath(path);
    if (p) localStorage.setItem(KEY, JSON.stringify({ p, t: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch { /* storage is off: the visitor lands on the home page */ }
}

export function takeReturn(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { p?: string; t?: number } | null;
    localStorage.removeItem(KEY);
    return v && Date.now() - Number(v.t) < HOUR ? safePath(v.p) : null;
  } catch { return null; }
}
