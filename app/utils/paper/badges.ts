// app/utils/paper/badges.ts — a badge is a small scene of five sheets of paper, one for every finished step of the goal.
// With no step done it's blank paper with a dotted line, waiting to be cut out. The last sheet is the gold frame with the ribbon.
import type { Goal, GoalArt, GoalGroup } from "#shared/goals";
import { circle, cutPaper, polygon, shadow, type Box, type Ctx, type Shape } from "./paper";

export const GROUP_COLORS: Record<GoalGroup, string> = { Strength: "#c94f2f", Spirit: "#6b3f8f", Intellect: "#1f6f8b" };
const GOLD = "#e2a83a";

/** bg = the disc, layers = four sheets of a 200 x 200 scene, the last one is the figure. blank = what a blank badge hints at. */
interface Scene { bg: string; ribbon: string; layers: [Shape[], Shape[], Shape[], Shape[]]; blank?: number[] }
const line = (d: string, c: string, w: number): Shape => ({ d, c, w });

const SCENES: Partial<Record<GoalArt, Scene>> = {
  run: { bg: "#f6c886", ribbon: "42.2 km", layers: [
    [{ d: circle(100, 84, 26), c: "#fff0b8" }],
    [{ d: "M8 190V96H28V80H46V112H60V66H78V104H96V88H112V60H118V44H122V60H128V104H146V76H164V100H176V88H196V190Z", c: "#b98aa6" }],
    [{ d: "M0 200V136C60 118 140 118 200 136V200Z", c: "#6e9d72" }, { d: "M66 200L92 124H108L134 200Z", c: "#6a6275" }, line("M100 134V144M100 154V168M100 178V196", "#fff0b8", 5)],
    [{ d: circle(110, 62, 13), c: "#c94f2f" }, line("M106 82L96 118M106 84L128 98L142 88M104 86L82 94L74 112M96 118L118 134L112 160M96 118L82 140L58 142", "#c94f2f", 12)],
  ] },
  hand: { bg: "#51648f", ribbon: "30 s", layers: [
    [{ d: circle(140, 58, 20), c: "#fff0b8" }, { d: circle(48, 52, 3) + circle(74, 34, 3) + circle(168, 98, 3) + circle(36, 92, 3), c: "#ffffff" }],
    [{ d: "M0 200V130L36 84L62 116L96 72L132 122L160 92L200 140V200Z", c: "#8d86b5" }],
    [{ d: "M20 200L34 152H166L180 200Z", c: "#6fa06d" }],
    [{ d: circle(100, 128, 12), c: "#f0b13c" }, line("M100 110V78M100 108L80 122V148M100 108L120 122V148M100 78L84 38M100 78L118 36", "#f0b13c", 12)],
  ] },
  body: { bg: "#8fbb74", ribbon: "10 reps", layers: [
    [{ d: circle(100, 70, 34), c: "#fbe3a6" }],
    [{ d: "M0 200V124C40 92 70 128 104 110S170 96 200 120V200Z", c: "#4c9468" }],
    [line("M34 180V44M166 180V44M26 46H174", "#7a5236", 9)],
    [{ d: circle(100, 54, 13), c: "#c94f2f" }, { d: "M78 78Q100 70 122 78L114 122H86Z", c: "#c94f2f" }, line("M80 80L64 64L70 46M120 80L136 64L130 46M92 120L86 160M108 120L116 158", "#c94f2f", 12)],
  ] },
  flip: { bg: "#7b5aa6", ribbon: "Landed it", blank: [1, 3], layers: [
    [{ d: circle(100, 100, 62), c: "#9a7cc0" }],
    [line("M42 116A60 60 0 1 1 112 158", "#f0b13c", 12), { d: "M120 140L98 160L124 176Z", c: "#f0b13c" }],
    [{ d: "M20 200V164H180V200Z", c: "#4aa5c0" }],
    [{ d: circle(84, 118, 13), c: "#fffdf8" }, line("M90 100C104 78 128 84 130 100M130 100L106 114M106 114L128 126M92 102L112 118", "#fffdf8", 12)],
  ] },
  edit: { bg: "#f0c065", ribbon: "24 edits", blank: [2], layers: [
    [{ d: "M100 100L200 60V140ZM100 100L0 60V140ZM100 100L60 0H140ZM100 100L60 200H140Z", c: "#f7d998" }],
    [{ d: "M-10 150L190 60L206 92L10 184Z", c: "#3a3347" }, ...Array.from({ length: 8 }, (_, i): Shape => ({ d: `M${8 + i * 24} ${148 - i * 10.8}l8-4l4 7l-8 4Z`, c: "#fffdf8" }))],
    [{ d: "M46 86H154V158H46Z", c: "#6b3f8f" }, { d: "M44 80L150 52L155 68L49 96Z", c: "#4e2c6b" }, line("M62 75L74 88M88 68L100 81M114 61L126 74", "#fffdf8", 7)],
    [{ d: "M84 98V148L128 123Z", c: "#fffdf8" }],
  ] },
  channel: { bg: "#e0795a", ribbon: "50 people", layers: [
    [{ d: circle(100, 96, 56), c: "#f09c78" }],
    [line("M48 60A62 62 0 0 0 48 140M152 60A62 62 0 0 1 152 140", "#fff0b8", 9)],
    [{ d: circle(40, 150, 18) + circle(76, 162, 18) + circle(124, 162, 18) + circle(160, 150, 18), c: "#6b3f8f" }, { d: "M10 200C10 160 70 160 76 184C90 172 112 172 124 184C130 160 190 160 190 200Z", c: "#6b3f8f" }],
    [{ d: "M54 64H128V122H54Z", c: "#fffdf8" }, { d: "M132 86L154 72V114L132 100Z", c: "#fffdf8" }, { d: "M91 110C70 96 74 80 84 80C89 80 91 85 91 87C91 85 93 80 98 80C108 80 112 96 91 110Z", c: "#c9302c" }],
  ] },
  guitar: { bg: "#37436e", ribbon: "5 songs", layers: [
    [{ d: "M100 0L30 200H170Z", c: "#51648f" }],
    [{ d: circle(46, 84, 9) + circle(154, 64, 9), c: "#f0b13c" }, line("M54 84V52L72 46M162 64V34L180 28", "#f0b13c", 6)],
    [{ d: "M0 200V158C50 144 150 144 200 158V200Z", c: "#6b3f8f" }],
    [{ d: "M94 88L128 22L140 28L108 94Z", c: "#6b4226" }, { d: "M122 20L130 8L148 17L142 32Z", c: "#4a2d1a" }, { d: "M58 146C46 124 66 112 74 108C72 90 98 78 112 92C124 106 114 120 106 122C108 142 78 166 58 146Z", c: "#e0893c" }, { d: circle(92, 112, 9), c: "#4a2d1a" }],
  ] },
  ai: { bg: "#8fd0dd", ribbon: "Teacher", blank: [2], layers: [
    [line("M0 60H60L80 80M200 60H140L120 80M0 130H50M200 130H150M100 0V60", "#c8ebf0", 6)],
    [{ d: circle(60, 60, 8) + circle(140, 60, 8) + circle(40, 130, 8) + circle(160, 130, 8), c: "#f0b13c" }],
    [line("M48 74V170M152 74V170M66 44V60M100 40V56M134 44V60", "#1f6f8b", 8), { d: "M54 62H146V154H54Z", c: "#1f6f8b" }],
    [{ d: "M66 78H134V130H66Z", c: "#fffdf8" }, { d: circle(86, 100, 8) + circle(114, 100, 8), c: "#1d2a24" }, line("M86 118Q100 126 114 118", "#1d2a24", 5)],
  ] },
};
/** For goals without their own drawing: a star over the mountains. */
const STAR: Scene = { bg: "#8fbb74", ribbon: "", layers: [
  [{ d: circle(100, 96, 54), c: "#c7dba0" }],
  [{ d: "M0 200V140L50 84L88 130L130 76L200 144V200Z", c: "#978bb2" }],
  [{ d: "M0 200V156C60 140 140 140 200 156V200Z", c: "#4c9468" }],
  [{ d: polygon(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 22 : 50; return [100 + Math.cos(a) * r, 96 + Math.sin(a) * r]; })), c: "#f0b13c" }],
] };

const EDGE = polygon(Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2, r = 95 + 3.5 * Math.cos(a * 18); return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r]; }));
const INSIDE = circle(100, 100, 82);
const BOX: Box = [0, 0, 200, 200];

type BadgeGoal = Pick<Goal, "name" | "art" | "grp" | "steps">;
const sceneOf = (g: BadgeGoal) => SCENES[g.art] ?? STAR;
/** What the ribbon says: made for the first goals, or else the last step in a few words. */
const ribbonOf = (g: BadgeGoal) => { const own = sceneOf(g).ribbon, s = g.steps[4]!.short; return g.art === "star" || !own ? s : own; };

const made = new Map<string, HTMLCanvasElement[]>();
/** The blank disc, then the five sheets. */
function sheets(g: BadgeGoal, px: number): HTMLCanvasElement[] {
  const ribbon = ribbonOf(g), key = [g.art, g.grp, ribbon, px].join("|");
  const old = made.get(key);
  if (old) return old;
  const s = sceneOf(g), k = px / 200, color = GROUP_COLORS[g.grp], inside = { clip: INSIDE };
  const first = cutPaper([{ d: EDGE, c: color }, { d: INSIDE, c: s.bg }], BOX, k).canvas, ctx = first.getContext("2d")!;
  shadow(ctx, k, 0.6);
  ctx.drawImage(cutPaper(s.layers[0], BOX, k, inside).canvas, 0, 0);
  const out = [
    cutPaper([{ d: EDGE, c: "#efe8da" }], BOX, k).canvas, first,
    cutPaper(s.layers[1], BOX, k, inside).canvas, cutPaper(s.layers[2], BOX, k, inside).canvas, cutPaper(s.layers[3], BOX, k).canvas,
    cutPaper([
      { d: EDGE + circle(100, 100, 81), c: GOLD, hole: true }, { d: "M22 158H178L168 176L178 194H22L32 176Z", c: color },
      { t: ribbon, x: 100, y: 183, size: ribbon.length > 11 ? 16 : ribbon.length > 8 ? 19 : 22, c: "#fffdf8" },
    ], BOX, k, { cut: 1 }).canvas,
  ];
  made.set(key, out);
  return out;
}
function hint(ctx: Ctx, g: BadgeGoal, k: number) {
  const s = sceneOf(g);
  ctx.save();
  ctx.scale(k, k);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#a89d88";
  ctx.stroke(new Path2D(INSIDE));
  ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle = "#d8cfbd";
  for (const i of s.blank ?? [3]) for (const shape of s.layers[i]!) {
    if ("t" in shape) continue;
    if (shape.w) { ctx.lineWidth = shape.w + 3; ctx.stroke(new Path2D(shape.d)); }
    else ctx.fill(new Path2D(shape.d));
  }
  ctx.restore();
}

/** Room for the shadows around the disc. */
const inset = (ctx: Ctx, px: number) => { ctx.translate(px * 0.018, px * 0.01); ctx.scale(0.955, 0.955); };

/** The whole badge in one canvas, `px` pixels wide. */
export function drawBadge(canvas: HTMLCanvasElement, g: BadgeGoal, done: number, px: number) {
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext("2d")!, all = sheets(g, px), k = px / 200;
  inset(ctx, px);
  for (let i = 0; i <= done; i++) {
    ctx.save();
    shadow(ctx, k, 1 + i * 0.1);
    ctx.drawImage(all[i]!, 0, 0);
    ctx.restore();
    if (!done) hint(ctx, g, k);
  }
}
/** Each sheet in its own canvas, bottom first, to tilt or to lay down the newest one. */
export function badgeSheets(g: BadgeGoal, done: number, px: number): HTMLCanvasElement[] {
  const all = sheets(g, px);
  return Array.from({ length: done + 1 }, (_, i) => {
    const c = document.createElement("canvas");
    c.width = c.height = px;
    const ctx = c.getContext("2d")!;
    inset(ctx, px);
    ctx.save();
    shadow(ctx, px / 200, 1 + i * 0.15);
    ctx.drawImage(all[i]!, 0, 0);
    ctx.restore();
    if (!done) hint(ctx, g, px / 200);
    return c;
  });
}
