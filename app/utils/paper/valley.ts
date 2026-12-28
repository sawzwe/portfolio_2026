// app/utils/paper/valley.ts — the paper valley behind the character: sky, sun, mountains, hills and pines.
// Drawn once for the size it's shown at. The sun is its own canvas, so it can cross the sky with the year.
import { circle, cutPaper, lay, noise, polygon, roughen, shadow, type Ctx, type Shape } from "./paper";

export interface Valley { /** The ground he stands on, from the top. */ ground: number; /** Half the width of the sun's canvas. */ sun: number }

function pine(h: number, c: string): Shape[] {
  const w = h * 0.5, right: [number, number][] = [[0, -h]], left: [number, number][] = [];
  for (let i = 1; i <= 4; i++) {
    const y = -h + (h * 0.88 * i) / 4, x = w * (0.35 + (0.65 * i) / 4);
    right.push([x, y + h * 0.03]);
    left.unshift([-x, y + h * 0.03]);
    if (i < 4) { right.push([x * 0.52, y - h * 0.01]); left.unshift([-x * 0.52, y - h * 0.01]); }
  }
  return [{ d: `M${-h * 0.05} ${-h * 0.14}H${h * 0.05}V0H${-h * 0.05}Z`, c: "#7a5236" }, { d: polygon([...right, ...left]), c }];
}

/** `below` is how much of the bottom is covered by the panel. */
export function drawValley(sky: HTMLCanvasElement, sun: HTMLCanvasElement, land: HTMLCanvasElement, w: number, h: number, k: number, below: number): Valley {
  const floor = h - below, big = w > 500;
  for (const c of [sky, land]) { c.width = Math.round(w * k); c.height = Math.round(h * k); }

  let x = sky.getContext("2d")!;
  const g = x.createLinearGradient(0, 0, 0, floor * k);
  g.addColorStop(0, "#86bdd6"); g.addColorStop(0.5, "#cfd9c6"); g.addColorStop(1, "#f8d3a0");
  x.fillStyle = g;
  x.fillRect(0, 0, sky.width, sky.height);
  roughen(x, sky.width, sky.height);
  x.scale(k, k);
  shadow(x, k, 0.9);
  for (const [cx, cy, s] of [[w * 0.3, h * 0.13, big ? 1.1 : 0.75], [w * 0.72, h * 0.21, big ? 1.4 : 0.62]] as const) {
    x.save();
    x.translate(cx, cy);
    lay(x, cutPaper([{ d: `M${-60 * s} 0C${-50 * s} ${-20 * s} ${-26 * s} ${-14 * s} ${-18 * s} ${-24 * s}C${-2 * s} ${-40 * s} ${24 * s} ${-30 * s} ${28 * s} ${-16 * s}C${50 * s} ${-22 * s} ${64 * s} ${-8 * s} ${62 * s} 0Z`, c: "#fdf7ea" }], [-66 * s, -42 * s, 68 * s, 6 * s], k));
    x.restore();
  }

  const r = big ? 46 : 34;
  sun.width = sun.height = Math.round(r * 4 * k);
  sun.style.width = sun.style.height = `${r * 4}px`;
  x = sun.getContext("2d")!;
  x.scale(k, k);
  x.translate(r * 2, r * 2);
  shadow(x, k, 0.6);
  lay(x, cutPaper([{ d: circle(0, 0, r * 1.5), c: "#fbe3a6" }], [-r * 1.6, -r * 1.6, r * 1.6, r * 1.6], k));
  lay(x, cutPaper([{ d: circle(0, 0, r), c: "#fff0b8" }], [-r * 1.1, -r * 1.1, r * 1.1, r * 1.1], k));

  x = land.getContext("2d")!;
  x.scale(k, k);
  mountains(x, k, w, floor, { base: floor * 0.72, high: floor * 0.4, c: "#b7a7c6", from: 2, wide: big ? 120 : 70, snow: true });
  mountains(x, k, w, floor, { base: floor * 0.8, high: floor * 0.26, c: "#978bb2", from: 5, wide: big ? 90 : 58, snow: false });
  const trees = ["#4c9468", "#2f7a63", "#69a878"].map((c) => cutPaper(pine(60, c), [-22, -63, 22, 3], k * 1.4));
  /** Lays a hill and gives back its height at any x, to stand trees on. */
  const hill = (y: number, amp: number, c: string, from: number) => {
    const top = Array.from({ length: 25 }, (_, i): [number, number] => [(i / 24) * (w + 20) - 10, y - amp * Math.sin(i * 0.27 + from) - amp * 0.3 * Math.sin(i * 0.9 + from)]);
    shadow(x, k);
    lay(x, cutPaper([{ d: polygon([...top, [w + 10, h + 10], [-10, h + 10]]), c }], [-10, y - amp * 1.6 - 8, w + 10, h + 6], k, { cut: 3, wave: 0.5 }));
    return (at: number) => {
      const i = Math.max(0, Math.min(23, ((at + 10) / (w + 20)) * 24)), a = i | 0;
      return top[a]![1] + (top[a + 1]![1] - top[a]![1]) * (i - a);
    };
  };
  const plant = (ground: (at: number) => number, at: number, size: number, kind: number) => {
    x.save();
    x.translate(at, ground(at) + 5);
    x.scale(size, size);
    shadow(x, k, size);
    lay(x, trees[kind % 3]!);
    x.restore();
  };
  const n = big ? 2 : 1;
  let on = hill(floor * 0.8, 14, "#a9c77c", 0);
  for (let i = 0; i < 9 * n; i++) plant(on, ((i + 0.5) / (9 * n)) * w + noise(i * 30, 4) * 22 - 11, 0.55 + noise(i * 20, 60) * 0.3, i);
  on = hill(floor * 0.87, 12, "#8fbb74", 2.2);
  for (let i = 0; i < 6 * n; i++) {
    const at = ((i + 0.5) / (6 * n)) * w + noise(i * 50, 40) * 30 - 15;
    if (Math.abs(at - w / 2) > w * 0.1) plant(on, at, 0.85 + noise(i * 20, 90) * 0.45, i + 1);
  }
  hill(floor * 0.945, 8, "#e8cf9a", 4);
  hill(floor * 0.99, 7, "#7fae6e", 1.1);
  hill(floor * 1.09, 6, "#5f9860", 3);
  return { ground: floor * 1.035, sun: r * 2 };
}

function mountains(x: Ctx, k: number, w: number, floor: number, o: { base: number; high: number; c: string; from: number; wide: number; snow: boolean }) {
  const pts: [number, number][] = Array.from({ length: Math.ceil(w / o.wide) + 3 }, (_, i) => [(i - 1) * o.wide, o.base - o.high * (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + o.from))) * (0.7 + 0.6 * noise(i * 11 + o.from * 40, 9))]);
  const shapes: Shape[] = [{ d: polygon([...pts, [w + o.wide, floor + 30], [-o.wide, floor + 30]]), c: o.c }];
  if (o.snow) for (let i = 1; i < pts.length - 1; i++) {
    const [a, b] = pts[i]!, l = pts[i - 1]!, r = pts[i + 1]!, q = 0.34;
    if (b >= l[1] || b >= r[1]) continue;
    shapes.push({
      d: polygon([[a, b - 1], [a + (r[0] - a) * q, b + (r[1] - b) * q], [a + (r[0] - a) * q * 0.45, b + (r[1] - b) * q * 0.7], [a, b + o.high * 0.17], [a - (a - l[0]) * q * 0.5, b + (l[1] - b) * q * 0.7], [a - (a - l[0]) * q, b + (l[1] - b) * q]]),
      c: "#f7f0e6",
    });
  }
  shadow(x, k, 1.2);
  lay(x, cutPaper(shapes, [-2, Math.min(...pts.map((p) => p[1])) - 6, w + 2, floor + 30], k, { cut: 3, wave: 0.5 }));
}
