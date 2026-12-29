import logo from "@/assets/hamroh-logo.png";
import qrcode from "qrcode-generator";

/* Pictures drawn in the browser: tour card for chats, story card, printed visiting card. */
const INK = "#0d1424";
const disp = (n: number) => `400 ${n}px Forum, Georgia, serif`, body = (n: number, w = 600) => `${w} ${n}px Onest, system-ui, sans-serif`;

const load = (src: string | null | undefined) =>
  new Promise<HTMLImageElement | null>((done) => {
    if (!src) return done(null);
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => done(i);
    i.onerror = () => done(null);
    // A separate address: a copy cached without CORS headers would be refused by canvas.
    i.src = /^https?:/.test(src) && !src.includes("?") ? `${src}?c=1` : src;
  });

async function board(w: number, h: number) {
  await Promise.all([document.fonts?.load(disp(40), "Аa"), document.fonts?.load(body(30), "Аa")]).catch(() => {});
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = INK; x.fillRect(0, 0, w, h); x.textBaseline = "alphabetic";
  return { c, x };
}

function cover(x: CanvasRenderingContext2D, i: HTMLImageElement, l: number, t: number, w: number, h: number, fy = 0.5) {
  const k = Math.max(w / i.width, h / i.height), sw = w / k, sh = h / k;
  x.drawImage(i, (i.width - sw) / 2, (i.height - sh) * fy, sw, sh, l, t, w, h);
}

/** Works everywhere; canvas `filter` is missing in Safari. */
function grey(x: CanvasRenderingContext2D, l: number, t: number, w: number, h: number) {
  const d = x.getImageData(l, t, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = p[i]! * 0.3 + p[i + 1]! * 0.59 + p[i + 2]! * 0.11;
  x.putImageData(d, l, t);
}

function shade(x: CanvasRenderingContext2D, w: number, h: number, stops: [number, number][]) {
  const g = x.createLinearGradient(0, 0, 0, h);
  for (const [at, a] of stops) g.addColorStop(at, `rgba(13,20,36,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}

async function mark(x: CanvasRenderingContext2D, l: number, t: number, w: number, white = true) {
  const i = await load(logo);
  if (!i) return;
  const c = document.createElement("canvas"), h = (w * i.height) / i.width;
  c.width = w; c.height = h;
  const y = c.getContext("2d")!;
  y.drawImage(i, 0, 0, w, h);
  y.globalCompositeOperation = "source-in"; y.fillStyle = white ? "#fff" : INK; y.fillRect(0, 0, w, h);
  x.drawImage(c, l, t);
}

function lines(x: CanvasRenderingContext2D, text: string, w: number) {
  const out: string[] = [];
  for (const word of text.split(/\s+/)) {
    const next = out.length ? `${out[out.length - 1]} ${word}` : word;
    if (out.length && x.measureText(next).width <= w) out[out.length - 1] = next;
    else out.push(word);
  }
  return out;
}

/** Largest size at which the title fits the given number of lines. */
function fit(x: CanvasRenderingContext2D, text: string, w: number, max: number, min: number, rows: number) {
  for (let n = max; ; n -= 4) {
    x.font = disp(n);
    const l = lines(x, text, w);
    if ((l.length <= rows && l.every((s) => x.measureText(s).width <= w)) || n <= min) return { l, n };
  }
}

const jpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("canvas"))), "image/jpeg", 0.9));

/** 1200×630, the size every messenger shows whole. No price on purpose. */
export async function tourCard(p: { title: string; cover: string | null; face: string | null; line: string }) {
  const { c, x } = await board(1200, 630);
  const [img, face] = await Promise.all([load(p.cover), load(p.face)]);
  if (img) cover(x, img, 0, 0, 1200, 630, 0.6);
  shade(x, 1200, 630, [[0, 0.5], [0.3, 0.12], [0.88, 0.93], [1, 0.93]]);
  await mark(x, 56, 46, 190);
  const t = fit(x, p.title, 1088, 104, 60, 2);
  x.fillStyle = "#fff";
  const base = 630 - 46 - 84 - 34;
  t.l.forEach((s, i) => x.fillText(s, 56, base - (t.l.length - 1 - i) * t.n));
  if (face) {
    x.save(); x.beginPath(); x.arc(98, 542, 42, 0, 7); x.clip(); cover(x, face, 56, 500, 84, 84, 0.2); x.restore();
  }
  x.font = body(34); x.fillStyle = "#fff"; x.fillText(p.line, face ? 160 : 56, 554);
  return jpeg(c);
}

/** 1080×1920 for stories. */
export async function storyCard(p: { photo: string | null; title: string; date: string; names: string }) {
  const { c, x } = await board(1080, 1920);
  const img = await load(p.photo);
  if (img) cover(x, img, 0, 0, 1080, 1920, 0.4);
  shade(x, 1080, 1920, [[0, 0.55], [0.2, 0.05], [0.5, 0], [0.82, 0.88], [1, 0.95]]);
  await mark(x, 80, 150, 230);
  const t = fit(x, p.title, 920, 136, 72, 4);
  x.fillStyle = "#fff";
  const base = 1920 - 330;
  t.l.forEach((s, i) => x.fillText(s, 80, base - (t.l.length - 1 - i) * t.n));
  x.font = body(42); x.fillText(p.date, 80, base - t.l.length * t.n - 14);
  x.fillText(p.names, 80, base + 84);
  return jpeg(c);
}

export function qrSvg(text: string) {
  const q = qrcode(0, "M");
  q.addData(text); q.make();
  const n = q.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) d += `M${k + 2} ${r + 2}h1v1h-1z`;
  return { size: n + 4, d };
}

/** Two pages 90×50 mm, 600 dpi. */
export async function printCard(p: { name: string; line: string; back: string; photo: string | null; url: string }) {
  const W = 2126, H = 1181;
  const front = await board(W, H);
  const img = await load(p.photo);
  if (img) {
    cover(front.x, img, W - 1000, 0, 1000, H, 0.2);
    grey(front.x, W - 1000, 0, 1000, H);
    const g = front.x.createLinearGradient(W - 1000, 0, W - 560, 0);
    g.addColorStop(0, INK); g.addColorStop(1, "rgba(13,20,36,0)");
    front.x.fillStyle = g; front.x.fillRect(W - 1001, 0, 1001, H);
  }
  await mark(front.x, 130, 120, 330);
  fit(front.x, p.name, img ? 1150 : 1800, 300, 120, 1);
  front.x.fillStyle = "#fff"; front.x.fillText(p.name, 126, H - 260);
  front.x.font = body(58);
  lines(front.x, p.line, 1050).slice(0, 2).forEach((s, i) => front.x.fillText(s, 130, H - 170 + i * 74));

  const back = await board(W, H);
  const x = back.x;
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  await mark(x, 130, 120, 330, false);
  const b = fit(x, p.back, 900, 130, 80, 4);
  x.fillStyle = INK;
  b.l.forEach((s, i) => x.fillText(s, 130, H - 150 - (b.l.length - 1 - i) * b.n * 1.04));
  const q = qrSvg(p.url), k = Math.floor(860 / q.size);
  x.save(); x.translate(W - 110 - k * q.size, (H - k * q.size) / 2); x.scale(k, k); x.fill(new Path2D(q.d)); x.restore();

  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  for (const c of [front.c, back.c]) {
    const page = doc.addPage([255.118, 141.732]);
    page.drawImage(await doc.embedJpg(await (await new Promise<Blob>((ok, no) => c.toBlob((v) => (v ? ok(v) : no(new Error("canvas"))), "image/jpeg", 0.95))).arrayBuffer()), { x: 0, y: 0, width: 255.118, height: 141.732 });
  }
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}

/** Phone photos are huge: shrink before upload; this also drops the location stored in the file. */
export async function shrink(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const i = await new Promise<HTMLImageElement>((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(new Error("image")); m.src = url; });
    const k = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    c.getContext("2d")!.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85).split(",")[1]!;
  } finally { URL.revokeObjectURL(url); }
}
