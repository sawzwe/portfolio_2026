// app/utils/paper/paper.ts — cut paper in a canvas, the "paper-cutout" style from the skill sheet.
// A piece is drawn flat once, then its edge is cut unevenly and gets a white rim on the lit side and paper grain.
// The finished pieces are only moved and stacked, each with a soft shadow, so an animation costs little.

/** `d` filled with `c`, or a line `w` wide; `t` is text. `hole` leaves out where a path crosses itself. */
export type Shape = { d: string; c: string; w?: number; hole?: boolean } | { t: string; x: number; y: number; size: number; c: string };
export type Box = [x0: number, y0: number, x1: number, y1: number];
export interface Piece { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number }
export interface Cut { /** How uneven the edge is. */ cut?: number; /** How long its waves are: smaller is longer. */ wave?: number; clip?: string }
export type Ctx = CanvasRenderingContext2D;

// A 256 x 256 tile of soft noise and one of grain, the same on every visit.
const SOFT = new Float32Array(65536), GRAIN = new Float32Array(65536);
{
  let q = 7;
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const g = Array.from({ length: 1024 }, rnd);
  const p = (i: number, j: number) => g[((j & 31) << 5) | (i & 31)]!;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const a = x >> 3, b = y >> 3, f = (x & 7) / 8, h = (y & 7) / 8, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h);
    SOFT[(y << 8) | x] = (p(a, b) * (1 - u) + p(a + 1, b) * u) * (1 - v) + (p(a, b + 1) * (1 - u) + p(a + 1, b + 1) * u) * v;
    GRAIN[(y << 8) | x] = rnd();
  }
}
export const noise = (x: number, y: number) => SOFT[((y & 255) << 8) | (x & 255)]!;
const grain = (x: number, y: number) => GRAIN[((y & 255) << 8) | (x & 255)]!;

export const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
export const polygon = (points: [number, number][]) => "M" + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z";

function sheet(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return canvas;
}

let seed = 1;
/** Cut one piece of paper out of `box`, at `k` pixels a unit. */
export function cutPaper(shapes: Shape[], box: Box, k: number, o: Cut = {}): Piece {
  const [x0, y0, x1, y1] = box;
  const canvas = sheet((x1 - x0) * k, (y1 - y0) * k), W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  ctx.lineCap = ctx.lineJoin = "round";
  if (o.clip) ctx.clip(new Path2D(o.clip));
  for (const s of shapes) {
    ctx.fillStyle = ctx.strokeStyle = s.c;
    if ("t" in s) {
      ctx.font = `800 ${s.size}px -apple-system, Inter, Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(s.t, s.x, s.y);
    } else if (s.w) {
      ctx.lineWidth = s.w;
      ctx.stroke(new Path2D(s.d));
    } else ctx.fill(new Path2D(s.d), s.hole ? "evenodd" : "nonzero");
  }
  const src = ctx.getImageData(0, 0, W, H).data, image = ctx.createImageData(W, H), out = image.data;
  const from = (seed += 37), push = (o.cut ?? 1.5) * k, rim = Math.max(1, Math.round(1.1 * k)), wave = (o.wave ?? 0.9) / k;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const jag = (noise(x * wave * 4 + from, y * wave * 4) - 0.5) * push * 0.35;
    const sx = (x + (noise(x * wave + from, y * wave) - 0.5) * push + jag) | 0, sy = (y + (noise(x * wave + 90, y * wave + from) - 0.5) * push + jag) | 0;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
    const i = (sy * W + sx) * 4, alpha = src[i + 3]!;
    if (alpha < 8) continue;
    // The light comes from the top left, so that is where the cut edge shows white.
    const lit = sx < rim || sy < rim ? 0 : src[((sy - rim) * W + sx - rim) * 4 + 3]!;
    const far = sx + rim >= W || sy + rim >= H ? 0 : src[((sy + (rim >> 1)) * W + sx + (rim >> 1)) * 4 + 3]!;
    const white = lit < 90 ? 0.8 : far < 90 ? 0.3 : 0;
    const g = 0.9 + 0.14 * noise(x * 0.55 + from, y * 0.62) + 0.08 * noise(x * 1.7, y * 1.6 + from) + (grain(x, y) - 0.5) * 0.06;
    const j = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) out[j + c] = (src[i + c]! * (1 - white) + 255 * white) * g;
    out[j + 3] = alpha;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.putImageData(image, 0, 0);
  return { canvas, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export const lay = (ctx: Ctx, p: Piece) => ctx.drawImage(p.canvas, p.x, p.y, p.w, p.h);

/** The shadow a sheet drops on the ones behind it. It always falls down and to the right, however the piece is turned. */
export function shadow(ctx: Ctx, k: number, height = 1) {
  ctx.shadowColor = "rgba(45, 28, 60, 0.45)";
  ctx.shadowBlur = 3.2 * k * height;
  ctx.shadowOffsetX = 1.8 * k * height;
  ctx.shadowOffsetY = 3 * k * height;
}
/** Grain over something already painted, for the sky. */
export function roughen(ctx: Ctx, w: number, h: number) {
  const m = ctx.getImageData(0, 0, w, h), d = m.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = (i >> 2) % w, y = ((i >> 2) / w) | 0, g = 0.94 + 0.07 * noise(x * 0.9, y * 0.95) + (grain(x, y) - 0.5) * 0.06;
    d[i] = d[i]! * g; d[i + 1] = d[i + 1]! * g; d[i + 2] = d[i + 2]! * g;
  }
  ctx.putImageData(m, 0, 0);
}

// ---------- paper buttons, in CSS ----------

let dressed = false;
/** Sets --paper-1 to --paper-4 (round shapes cut by hand, for clip-path) and --paper-grain on the page. */
export function paperStyles() {
  if (dressed) return;
  dressed = true;
  const style = document.documentElement.style;
  for (let n = 1; n < 5; n++) {
    const pts = Array.from({ length: 30 }, (_, i) => {
      const a = (i / 30) * Math.PI * 2, r = 48.6 + 1.4 * Math.sin(i * n * 2.3 + n) + 0.6 * Math.sin(i * 5.1 * n);
      return `${(50 + Math.cos(a) * r).toFixed(1)}% ${(50 + Math.sin(a) * r).toFixed(1)}%`;
    });
    style.setProperty(`--paper-${n}`, `polygon(${pts.join()})`);
  }
  const canvas = sheet(128, 128), ctx = canvas.getContext("2d")!, m = ctx.createImageData(128, 128);
  for (let i = 0; i < 16384; i++) {
    const x = i & 127, y = i >> 7, v = 255 * (0.88 + 0.1 * noise(x * 2, y * 2) + 0.06 * grain(x, y));
    m.data.set([v, v, v, 255], i * 4);
  }
  ctx.putImageData(m, 0, 0);
  style.setProperty("--paper-grain", `url(${canvas.toDataURL()})`);
}

/** Small squares of paper thrown from a point on the screen. */
export function throwPaper(x: number, y: number, n = 90) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = sheet(innerWidth, innerHeight), ctx = canvas.getContext("2d")!;
  canvas.style.cssText = "position:fixed;inset:0;z-index:90;pointer-events:none";
  document.body.append(canvas);
  const colors = ["#c94f2f", "#f0b13c", "#6fb98f", "#4aa5c0", "#6b3f8f"];
  const bits = Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = 380 + Math.random() * 520;
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, s: 6 + Math.random() * 6, c: colors[i % 5]! };
  });
  const start = performance.now();
  let last = start;
  const step = (now: number) => {
    const dt = Math.min(0.033, (now - last) / 1000), t = (now - start) / 2200;
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = Math.min(1, (1 - t) * 3);
    for (const b of bits) {
      b.vx *= 1 - 1.6 * dt; b.vy += 900 * dt - b.vy * 1.6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.scale(1, Math.cos(b.r * 1.7)); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 2, b.s, b.s * 0.8); ctx.restore();
    }
    if (t < 1) requestAnimationFrame(step);
    else canvas.remove();
  };
  requestAnimationFrame(step);
}
