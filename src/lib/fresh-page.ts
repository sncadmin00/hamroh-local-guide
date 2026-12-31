const KEY = "hm-fresh-page";

/** A tab opened before a site update asks for files that are gone: load the page again, at most once a minute. */
export function loadAgain() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
