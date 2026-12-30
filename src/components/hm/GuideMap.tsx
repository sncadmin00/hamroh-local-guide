import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { cityDrawing, digits, Icon, Pic, useWords } from "./base";
import { bookWord as t, lasts } from "./book-words";
import { CabLink } from "./cab";
import { say, tripKey, way, type Guidebook } from "./guidebook";
import { OUTLINE } from "./outline";
import { get, savePlan, useStore } from "./store";

/** Where a dot's label goes first. The order is also the priority when there is little room. */
const SIDE: Record<string, string> = { tashkent: "tl", samarkand: "tr", bukhara: "b", khiva: "r", fergana: "b", termez: "b", nukus: "r", namangan: "t", nurata: "t", shahrisabz: "b", muynak: "r", kokand: "l", andijan: "r", margilan: "b", rishtan: "bl" };
/** Height of the drawing when it is 46 wide. */
const TALL: Record<string, number> = { samarkand: 36, bukhara: 42, tashkent: 29, khiva: 36, fergana: 34, termez: 42, kokand: 27, shahrisabz: 36, muynak: 31, nukus: 32, nurata: 42, namangan: 42, margilan: 29, rishtan: 42, andijan: 31 };
type Box = [number, number, number, number];
type Pt = [number, number];
type Plan = { taken: Box[]; at: Record<string, Pt>; label: Record<string, Box | undefined>; art: Record<string, Box | undefined> };

/** The map as the visitor left it, so that it is the same after looking at a city. `at`: the part of the way shown on the map. */
export const kept = { route: null as string[] | null, at: -1, z: 1, x: 0, y: 0, question: "", scroll: 0, places: 0, city: "", run: [] as string[] };

const over = (a: Box, b: Box) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function GuideMap({ book, openCity, home }: { book: Guidebook; openCity: (slug: string) => void; home: () => void }) {
  const { lang } = useWords();
  const { plan, ready } = useStore();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const box = useRef<HTMLDivElement>(null);
  const u = kept;
  const by = Object.fromEntries(book.cities.map((c) => [c.slug, c]));
  const keys = [...Object.keys(SIDE).filter((k) => by[k]), ...book.cities.map((c) => c.slug).filter((k) => !SIDE[k])];
  if (!u.route && ready) { u.route = book.cities.filter((c) => tripKey(c) in plan).sort((a, b) => (plan[tripKey(a)]!.a ?? "9").localeCompare(plan[tripKey(b)]!.a ?? "9")).map((c) => c.slug); u.at = u.route.length - 2; }
  const route = (u.route ?? []).filter((k) => by[k]);
  const ways = route.slice(1).map((b, i) => way(book.legs, route[i]!, b));
  const name = (k: string) => say(by[k]?.name, lang);

  const layout = useRef<{ key: string; plan: Plan } | null>(null);
  const live = useRef<{ draw: () => void; tap: (x: number, y: number) => void; zoom: (z: number, x: number, y: number) => void }>(null!);

  /* ---------- drawing: the country fits the width, drawings and labels keep their size at any zoom ---------- */
  const el = (k: string) => box.current!.querySelector<HTMLElement>(`[data-u="${k}"]`)!;
  const point = (k: string): Pt => { const s = ((box.current!.clientWidth - 14) / 1300) * u.z, c = by[k]!; return [7 + (c.lng - 56) * 75.5 * s, 4 + (45.6 - c.lat) * 100 * s]; };
  /** Chosen drawings first, then their labels, then the other labels. A label with no room is hidden until zooming in. */
  const arrange = (): Plan => {
    const m = box.current!, key = [u.z.toFixed(3), route, m.clientWidth, lang].join();
    if (layout.current?.key === key) return layout.current.plan;
    const at = Object.fromEntries(keys.map((k) => [k, point(k)])), wide = Object.fromEntries(keys.map((k) => [k, el(k).querySelector("b")!.offsetWidth])), W = m.clientWidth * u.z, H = m.clientHeight * u.z;
    const taken: Box[] = [], label: Plan["label"] = {}, art: Plan["art"] = {}, gap: Record<string, Pt> = {};
    const dot = (k: string): Box => [at[k]![0] - 6, at[k]![1] - 6, at[k]![0] + 6, at[k]![1] + 6];
    const hit = (b: Box, own: string) => taken.reduce((s, x) => s + over(b, x), 0) + keys.reduce((s, k) => { const z = k === own ? 0 : over(b, dot(k)); return s + (z && z + 90); }, 0) + Math.max(0, -b[1]) * 50 + Math.max(0, b[3] - H) * 50;
    const sides = (k: string, g?: Pt): Box[] => {
      const [x, y] = at[k]!, q = wide[k]!, [a, b] = g ?? [-7, 7];
      const R: Record<string, Pt> = { r: [x + 8, y - 9], l: [x - 8 - q, y - 9], t: [x - q / 2, y + a - 19], b: [x - q / 2, y + b], bb: [x - q / 2, y + 16], tr: [x + 2, y + a - 17], tl: [x - 2 - q, y + a - 17], br: [x + 2, y + b - 2], bl: [x - 2 - q, y + b - 2] };
      if (g) { R.r = [x + 23, y - 19]; R.l = [x - 23 - q, y - 19]; }
      return [...new Set([g ? "b" : SIDE[k] ?? "r", ...(k === "fergana" && !g ? ["bb"] : []), "r", "l", "t", "b", "tr", "tl", "br", "bl"])].map((s) => { const X = Math.max(2, Math.min(W - q - 2, R[s]![0])); return [X, R[s]![1], X + q, R[s]![1] + 18]; });
    };
    const on = [...route].reverse();
    for (const k of on) {
      const [x, y] = at[k]!, X = Math.max(23, Math.min(W - 23, x)), tall = TALL[k] ?? 40;
      const best = ([[X - 23, y + 3 - tall, X + 23, y + 3], [X - 23, y - 3, X + 23, y - 3 + tall]] as Box[]).map((b, i) => ({ busy: taken.reduce((s, z) => s + over(b, z), 0), cost: hit(b, k) + i * 90, b, i })).filter((z) => z.busy < 120).sort((a, b) => a.cost - b.cost)[0];
      if (best) { taken.push(best.b); art[k] = best.b; gap[k] = best.i ? [-7, tall - 1] : [2 - tall, 4]; }
    }
    for (const k of on) { const b = sides(k, gap[k]).map((b, i) => ({ cost: hit(b, k) + i * 12, b })).sort((a, z) => a.cost - z.cost)[0]!.b; label[k] = b; taken.push(b); }
    for (const k of keys) if (!label[k]) { const b = taken.some((x) => over(dot(k), x) > 60) ? undefined : sides(k).find((b) => !hit([b[0] + 4, b[1], b[2] - 4, b[3]], k)); label[k] = b; if (b) taken.push(b); }
    for (const k of keys) {
      const e = el(k), g = art[k], [x, y] = at[k]!, b = label[k];
      e.classList.toggle("gg", !!g);
      if (b) e.querySelector("b")!.style.transform = `translate(${b[0] - x}px,${b[1] - y}px)`;
      if (g) { const i = e.querySelector("img")!, down = gap[k]![1] > 20; i.style.left = `${g[0] - x}px`; i.style.top = `${down ? -3 : -39}px`; i.classList.toggle("dn", down); }
    }
    layout.current = { key, plan: { taken, at, label, art } };
    return layout.current.plan;
  };
  const draw = () => {
    const m = box.current;
    if (!m?.clientWidth) return;
    const w = m.clientWidth, h = m.clientHeight;
    u.x = Math.min(0, Math.max(w - w * u.z, u.x)); u.y = Math.min(0, Math.max(h - h * u.z, u.y));
    m.querySelector(".um_g")!.setAttribute("transform", `translate(${7 + u.x} ${4 + u.y}) scale(${((w - 14) / 1300) * u.z})`);
    m.classList.toggle("z", u.z > 1);
    const p = arrange(), mv = (b: Box): Box => [b[0] + u.x, b[1] + u.y, b[2] + u.x, b[3] + u.y], xy = (k: string): Pt => [p.at[k]![0] + u.x, p.at[k]![1] + u.y];
    const busy = [...p.taken, ...route.flatMap((k) => [p.label[k], p.label[k], p.label[k], p.art[k]]), ...keys.map((k): Box => [p.at[k]![0] - 6, p.at[k]![1] - 6, p.at[k]![0] + 6, p.at[k]![1] + 6])].filter((b): b is Box => !!b).map(mv);
    for (const k of keys) { const [x, y] = xy(k); el(k).style.transform = `translate(${x}px,${y}px)`; }
    // The arc takes the height at which its time does not cover the cities.
    const arcs = route.slice(1).map((b, i) => {
      const s = xy(route[i]!), e = xy(b), dx = e[0] - s[0], dy = e[1] - s[1], l = Math.hypot(dx, dy) || 1, sign = dx < 0 ? -1 : 1;
      let best: { cost: number; x: number; y: number; d: string } | null = null;
      for (const r of i === u.at ? [0.3, 0.5, 0.75, 1, 1.3, 1.6, 1.9, -0.3, -0.5, -0.75, -1, -1.3, -1.6] : [0]) {
        const n = sign * (r ? Math.max(-190, Math.min(190, Math.max(l, 95) * r)) / 2 : Math.min(26, l * 0.2)), x = (s[0] + e[0]) / 2 + (dy / l) * n, y = (s[1] + e[1]) / 2 - (dx / l) * n;
        const X = Math.max(66, Math.min(w - 66, x)), Y = Math.max(18, Math.min(h - 18, y));
        const cost = busy.reduce((c, b) => c + over([X - 60, Y - 15, X + 60, Y + 15], b), 0) + (Math.abs(X - x) + Math.abs(Y - y)) * 14 + Math.abs(n) * 2 + (r < 0 ? 60 : 0) + (X < 130 && Y > h - 60 ? 2000 : 0);
        if (!best || cost < best.cost) best = { cost, x, y, d: `M${s}Q${(s[0] + e[0]) / 2 + (dy / l) * n * 2},${(s[1] + e[1]) / 2 - (dx / l) * n * 2} ${e}` };
      }
      return best!;
    });
    m.querySelector(".um_r")!.setAttribute("d", arcs.map((a) => a.d).join(""));
    m.querySelector(".um_h")!.setAttribute("d", arcs[u.at]?.d ?? "");
    const o = m.querySelector("output"), a = arcs[u.at];
    let shade: Box | null = null;
    if (o && a) {
      const half = o.offsetWidth / 2 + 8, X = Math.max(half, Math.min(w - half, a.x)), Y = Math.max(18, Math.min(h - 18, a.y)), out = a.x < 0 || a.x > w || a.y < 0 || a.y > h;
      o.style.transform = `translate(${X}px,${Y}px)`;
      o.style.visibility = out ? "hidden" : "";
      if (!out) shade = [X - half + 8, Y - 14, X + half - 8, Y + 14];
    }
    for (const k of keys) { const b = p.label[k] && mv(p.label[k]!); el(k).querySelector("b")!.classList.toggle("no", !b || (!!shade && !route.includes(k) && over(b, shade) > 0)); }
    const [minus, plus] = m.querySelectorAll<HTMLButtonElement>(".um_z button");
    minus!.disabled = u.z <= 1; plus!.disabled = u.z >= 5;
  };

  /* ---------- moving ---------- */
  const glide = (z1: number, c: Pt) => {
    const m = box.current!, z0 = u.z, w: Pt = [(c[0] - u.x) / z0, (c[1] - u.y) / z0], o: Pt = [m.clientWidth / 2, m.clientHeight / 2];
    const step = (z: number, e: number) => { u.z = z; u.x = c[0] + (o[0] - c[0]) * e - w[0] * z; u.y = c[1] + (o[1] - c[1]) * e - w[1] * z; live.current.draw(); };
    if (calm()) return step(z1, 1);
    const t0 = performance.now(), f = (now: number) => { if (!box.current) return; const p = Math.min(1, Math.max(0, (now - t0) / 260)), e = 1 - (1 - p) ** 3; step(z0 * (z1 / z0) ** e, e); if (p < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  };
  const seen = (k: string): Pt => { const [x, y] = point(k); return [x + u.x, y + u.y]; };
  const choose = (k: string) => {
    if (route.includes(k)) return openCity(k);
    const last = route.at(-1);
    u.route = [...route, k]; u.at = u.route.length - 2;
    redraw();
    // Neighbours: the map comes closer by itself, so that the drawings do not lie on each other.
    if (last) { const p = seen(last), q = seen(k), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 34 && u.z < 5) glide(Math.min(5, Math.max(2.2, (u.z * 90) / d)), [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); }
  };
  /** A tap on a label, a drawing, or the nearest dot. Where the dots are too close the map comes closer first. */
  const tap = (x: number, y: number) => {
    const p = arrange(), X = x - u.x, Y = y - u.y, inside = (b: Box | undefined, g: number) => !!b && X > b[0] - g && X < b[2] + g && Y > b[1] - g && Y < b[3] + g;
    const direct = keys.find((k) => inside(p.label[k], 3) && !el(k).querySelector("b")!.classList.contains("no")) ?? keys.find((k) => inside(p.art[k], 0));
    if (direct) return choose(direct);
    const [a, b] = keys.map((k) => ({ k, d: Math.hypot(p.at[k]![0] - X, p.at[k]![1] - Y) })).sort((i, j) => i.d - j.d);
    if (!a || a.d > 34) return;
    if (b && b.d - a.d < 7) { const d = Math.hypot(p.at[a.k]![0] - p.at[b.k]![0], p.at[a.k]![1] - p.at[b.k]![1]); if (d < 22 && u.z < 5) return glide(Math.min(5, Math.max(2.2, (u.z * 24) / d)), [x, y]); }
    choose(a.k);
  };
  const zoom = (z: number, x: number, y: number) => { const n = Math.max(1, Math.min(5, z)), k = n / u.z; u.x = x - (x - u.x) * k; u.y = y - (y - u.y) * k; u.z = n; draw(); };
  live.current = { draw, tap, zoom };
  const step = (d: 1 | -1) => { const m = box.current!, k = route.at(-1), z = u.z; glide(d > 0 ? (z < 2.2 ? 2.2 : z < 3.6 ? 3.6 : 5) : z > 3.6 ? 3.6 : z > 2.2 ? 2.2 : 1, k ? seen(k) : z === 1 ? [m.clientWidth * 0.8, m.clientHeight * 0.55] : [m.clientWidth / 2, m.clientHeight / 2]); };

  useLayoutEffect(draw);
  useEffect(() => {
    const m = box.current!, fingers = new Map<number, Pt>();
    let moved = false, was: [number, number, number] = [0, 0, 0];
    const at = (e: PointerEvent | MouseEvent): Pt => { const r = m.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const pair = (): [number, number, number] => { const [a, b] = [...fingers.values()] as [Pt, Pt]; return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    const tool = (e: Event) => !!(e.target as HTMLElement).closest(".um_z");
    const down = (e: PointerEvent) => { if (tool(e)) return; if (!fingers.size) moved = false; fingers.set(e.pointerId, at(e)); if (fingers.size === 2) { moved = true; was = pair(); } };
    const move = (e: PointerEvent) => {
      const p = fingers.get(e.pointerId), q = at(e);
      if (!p) return;
      if (fingers.size === 2) { fingers.set(e.pointerId, q); const f = pair(); kept.x += f[1] - was[1]; kept.y += f[2] - was[2]; live.current.zoom((kept.z * f[0]) / was[0], f[1], f[2]); was = f; return; }
      if (!moved && Math.hypot(q[0] - p[0], q[1] - p[1]) < 7) return;
      moved = true;
      if (kept.z > 1) { m.setPointerCapture(e.pointerId); kept.x += q[0] - p[0]; kept.y += q[1] - p[1]; live.current.draw(); }
      fingers.set(e.pointerId, q);
    };
    const up = (e: PointerEvent) => { fingers.delete(e.pointerId); if (fingers.size === 1) moved = true; };
    const click = (e: MouseEvent) => {
      if (!e.detail || tool(e) || moved) return; // the keyboard presses the city's own button
      live.current.tap(...at(e));
    };
    const pinch = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); };
    m.addEventListener("pointerdown", down); m.addEventListener("pointermove", move); m.addEventListener("pointerup", up); m.addEventListener("pointercancel", up); m.addEventListener("click", click);
    m.addEventListener("touchmove", pinch, { passive: false });
    const size = new ResizeObserver(() => live.current.draw());
    size.observe(m);
    void document.fonts?.ready.then(() => { if (box.current) { layout.current = null; live.current.draw(); } });
    return () => { size.disconnect(); m.removeEventListener("pointerdown", down); m.removeEventListener("pointermove", move); m.removeEventListener("pointerup", up); m.removeEventListener("pointercancel", up); m.removeEventListener("click", click); m.removeEventListener("touchmove", pinch); };
  }, []);

  /* ---------- the list under the map ---------- */
  const change = (r: string[]) => { u.route = r; u.at = r.length - 2; redraw(); };
  const known = route.map((k) => tripKey(by[k]!)), mine = known.every((id) => id in plan);
  const add = () => { if (!mine) void savePlan({ ...get().plan, ...Object.fromEntries(known.filter((id) => !(id in get().plan)).map((id) => [id, {}])) }); home(); };
  const km = (n: number) => t(lang, "km", digits(n, lang));
  const via = (ks: string[]) => (ks.length ? t(lang, "via", ks.map((k) => (lang === "ru" ? name(k).replace(/а$/, "у") : name(k))).join({ ru: " и ", uz: " va ", en: " and " }[lang])) : "");
  const icon = (k: "rail" | "car") => <Icon n={k} />;
  const now = ways[u.at], one = route.length === 1 ? by[route[0]!]! : null;
  return (
    <section className="um_" aria-label={t(lang, "map")}>
      <div className="um_m" ref={box}>
        <svg aria-hidden="true">
          <defs><linearGradient id="umg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e3f1fb" /><stop offset="1" stopColor="#d9f0ee" /></linearGradient><clipPath id="umq"><path d={OUTLINE} /></clipPath></defs>
          <g className="um_g"><path className="um_s" d={OUTLINE} /><image clipPath="url(#umq)" href="/hm/suz.svg" x="-150" y="20" width="560" height="560" /></g>
          <path className="um_r" /><path className="um_h" />
        </svg>
        {keys.map((k) => <City key={k} slug={k} name={name(k)} on={route.includes(k)} choose={() => choose(k)} />)}
        {now ? <output>{icon(now.how[0]!)}<span className="vh">{t(lang, now.how[0]!)}</span>{lasts(now.min, lang)}</output> : null}
        <div className="um_z"><button type="button" aria-label={t(lang, "zoomOut")} onClick={() => step(-1)}><Icon n="mns" /></button><button type="button" aria-label={t(lang, "zoomIn")} onClick={() => step(1)}><Icon n="plus" /></button></div>
      </div>
      <div className={`um_b ${route.length ? "on" : ""}`} inert={!route.length}><div>
        {ways.length > 1 && ways.every(Boolean) ? <div className="um_t"><b>{lasts(ways.reduce((n, x) => n + x!.min, 0), lang)}</b><span>{km(ways.reduce((n, x) => n + x!.km, 0))}</span></div> : null}
        {ways.length ? <div className="um_l">{ways.map((x, i) => x ? (
          <button key={x.a + x.b} type="button" aria-pressed={i === u.at} onClick={() => { u.at = i; redraw(); }}><i>{icon(x.how[0]!)}</i><span><b>{name(x.a)} – {name(x.b)}</b><small>{km(x.km)}{via(x.via)}</small>{x.how[1] ? <small>{t(lang, "both")}</small> : null}{x.flight ? <small>{t(lang, "fly", lasts(x.flight, lang))}</small> : null}</span><em>{lasts(x.min, lang)}</em></button>
        ) : null)}</div> : null}
        {one ? <CabLink className="um_c" to={{ page: "book", b: `city.${one.slug}` }}><Pic src={one.photo} name={name(one.slug)} /><span><b>{name(one.slug)}</b>{say(one.days, lang) ? <small>{say(one.days, lang)}</small> : null}</span><Icon n="go" /></CabLink> : null}
        {route.length ? <div className="um_a"><button type="button" className="um_p" onClick={add}>{mine ? <Icon n="ok" /> : null}{t(lang, mine ? "inTrip" : "toTrip")}</button><button type="button" aria-label={t(lang, "undoCity")} onClick={() => change(route.slice(0, -1))}><Icon n="und" /></button><button type="button" aria-label={t(lang, "wipe")} onClick={() => change([])}><Icon n="x" /></button></div> : null}
      </div></div>
    </section>
  );
}

function City({ slug, name, on, choose }: { slug: string; name: string; on: boolean; choose: () => void }) {
  const me = useRef<HTMLButtonElement>(null);
  // `gg` belongs to the drawing code, so the class is not left to React.
  useLayoutEffect(() => { me.current!.classList.toggle("on", on); }, [on]);
  return <button type="button" ref={me} data-u={slug} aria-pressed={on} onClick={(e) => { if (!e.detail) choose(); }}><img src={cityDrawing(slug)} alt="" /><i /><b>{name}</b></button>;
}
