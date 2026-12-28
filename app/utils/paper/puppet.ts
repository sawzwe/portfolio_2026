// app/utils/paper/puppet.ts — the character on the Goals page: a paper puppet of about twenty pieces.
// Every joint sits on its own spring, so a pose is only a list of angles and he moves into it by himself.
// He is drawn 12 times a second, like stop motion, and not at all while he's off the screen.
import type { GoalArt } from "#shared/goals";
import { circle, cutPaper, lay, shadow, type Box, type Piece, type Shape } from "./paper";

/** x and y are his hips in a 300 x 400 picture; the rest are angles, or his smile. L is on the left of the picture. */
interface Pose { x: number; y: number; rot: number; lean: number; head: number; armL: number; elbowL: number; armR: number; elbowR: number; legL: number; kneeL: number; legR: number; kneeR: number; smile: number }
const STAND: Pose = { x: 150, y: 242, rot: 0, lean: 0, head: 0, armL: 14, elbowL: -14, armR: -14, elbowR: 14, legL: 5, kneeL: -3, legR: -5, kneeR: 3, smile: 1 };
const JOINTS = Object.keys(STAND) as (keyof Pose)[];
type Prop = "guitar" | "bar" | "panel" | "live" | "headset" | "phone" | "friends" | "bib" | "robot" | "note";
type Mode = "" | "strum" | "pull" | "cut" | "wobble" | "talk" | "run";
type Side = -1 | 1;

export interface Trousers { color: string; knee: number; hem: number }
/** What a piece in the closet looks like on him: its color word and its cut. */
export function trousers(color: string, cut: string): Trousers {
  const c = color.toLowerCase(), has = (...w: string[]) => w.some((x) => c.includes(x)), pale = has("light", "pale", "wash");
  const hex = has("black", "charcoal") ? "#3a3d45" : has("blue", "indigo", "denim", "navy") ? (pale ? "#8db0d3" : "#2b4270") : has("gr") && has("ey", "ay") ? "#8c8f98"
    : has("brown", "camel") ? "#7a5a42" : has("beige", "khaki", "cream", "tan") ? "#cdb48c" : has("green", "olive") ? "#5d6b45" : has("white") ? "#f1ede2" : has("red") ? "#a8452f" : "#3a3d45";
  const k = cut.toLowerCase();
  return { color: hex, ...(k.includes("boot") ? { knee: 22, hem: 33 } : /wide|baggy/.test(k) ? { knee: 29, hem: 32 } : /slim|skinny|taper/.test(k) ? { knee: 22, hem: 21 } : { knee: 26, hem: 27 }) };
}

const SKIN = "#e8ab7c", SKIN_DARK = "#cf8a5c", HAIR = "#2a2230", TEE = "#fbf6ea", WHITE = "#fffdf8", RED = "#c94f2f";
const DEG = Math.PI / 180;
const limb = (top: number, end: number, long: number) => `M${-top / 2} 0A${top / 2} ${top / 2} 0 0 1 ${top / 2} 0L${end / 2} ${long}A${end / 2} ${end / 2} 0 0 1 ${-end / 2} ${long}Z`;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface PuppetOptions {
  /** A small icon that floats up from him. x and y are percentages of his picture. */
  float: (icon: string, n: number, x: number, y: number, color: string) => void;
}
export type Puppet = ReturnType<typeof makePuppet>;

export function makePuppet(canvas: HTMLCanvasElement, options: PuppetOptions) {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const now: Pose = { ...STAND }, speed = Object.fromEntries(JOINTS.map((j) => [j, 0])) as unknown as Pose, goal: Pose = { ...STAND };
  let unit = 1, density = 2, left = 0, top = 0; // his picture inside the canvas
  let shoulder = 34, arm = 16, wear = trousers("black", "");
  let pieces: Record<string, Piece> = {}, made = "";
  let mode: Mode = "", props = new Set<Prop>(), stiff = 130, look: [number, number] = [0, 0];
  let sway = 0, swaySpeed = 0, blink = 0, jump = -1, spin = true, turn = 0;
  let raf = 0, last = 0, drawn = 0, awake = false, dead = false;

  // ---------- his pieces ----------

  function cut() {
    const k = unit * density, w = wear, piece = (s: Shape[], b: Box, o = {}) => cutPaper(s, b, k, o);
    const fixed = [k, w.color, w.knee, w.hem].join("|");
    if (fixed !== made) {
      made = fixed;
      const side = (s: Side) => ({
        ["shoe" + s]: piece([{ d: `M${17 * s} 71Q${18 * s} 59 ${7 * s} 57H${-8 * s}Q${-11 * s} 61 ${-11 * s} 71Z`, c: WHITE }, { d: `M${17 * s} 69H${-11 * s}V73H${17 * s}Z`, c: "#0f6b4a" }], [-20, 54, 20, 77]),
        ["shin" + s]: piece([{ d: `M${-w.knee / 2 - 1} -7Q0 -14 ${w.knee / 2 + 1} -7L${w.hem / 2} 58Q0 62 ${-w.hem / 2} 58Z`, c: w.color }], [-21, -16, 21, 66]),
      });
      const eyes = "M-23 3q7-9 14 0M9 3q7-9 14 0M-9 16q9 9 18 0";
      pieces = {
        ...pieces, ...side(-1), ...side(1),
        thigh: piece([{ d: limb(32, w.knee + 3, 60), c: w.color }], [-20, -20, 20, 78]),
        neck: piece([{ d: "M-11-102H11V-82Q0-70-11-82Z", c: SKIN_DARK }], [-14, -105, 14, -68]),
        face: piece([{ d: circle(-27, -128, 6) + circle(27, -128, 6), c: SKIN_DARK }, { d: "M-27-138C-27-164 27-164 27-138C27-120 22-106 10-97Q0-92-10-97C-22-106-27-120-27-138Z", c: SKIN }], [-36, -168, 36, -88], { cut: 0.9 }),
        hairBack: piece([{ d: "M-31-132C-36-174 36-174 31-132C31-120 27-111 21-105L-21-105C-27-111-31-120-31-132Z", c: HAIR }], [-40, -178, 40, -100]),
        hairL: piece([{ d: "M7-168C-12-180-45-172-39-138C-38-131-38-126-42-119C-36-120-31-124-28-130C-27-126-28-122-30-118C-22-123-19-131-18-139C-13-145-6-149 1-157Z", c: HAIR }], [-48, -184, 11, -114]),
        hairR: piece([{ d: "M-3-168C14-181 46-172 39-138C38-131 38-126 43-118C36-119 31-123 28-129C27-125 28-121 30-117C22-122 19-131 18-139C13-145 6-149 0-157Z", c: "#352b3c" }], [-8, -185, 48, -113]),
        guitar: piece([{ d: "M18-5H112V5H18Z", c: "#6b4226" }, { d: "M106-9H126V9H106Z", c: "#4a2d1a" }, { d: "M-46 0C-46-28-14-30-6-18C2-26 28-24 28 0C28 24 2 26-6 18C-14 30-46 28-46 0Z", c: "#e0893c" }, { d: circle(2, 0, 9), c: "#4a2d1a" }, { d: "M-27-8V8", w: 4, c: "#4a2d1a" }], [-50, -34, 130, 34]),
        bar: piece([{ d: "M-86-5H86V5H-86Z", c: RED }], [-90, -8, 90, 8]),
        rope: piece([{ d: "M-2-140H2V0H-2Z", c: "#7a5236" }], [-5, -142, 5, 2]),
        panel: piece([{ d: "M-88-6H88V80H-88Z", c: "#2b2440" }, { d: "M-74 10H-22V32H-74Z", c: "#6fb98f" }, { d: "M-18 10H16V32H-18Z", c: "#4aa5c0" }, { d: "M20 10H74V32H20Z", c: "#f0b13c" },
          ...Array.from({ length: 18 }, (_, i): Shape => ({ d: `M${-72 + i * 8.5} ${52 - ((i * 7) % 12)}V${60 + ((i * 7) % 12)}`, w: 3.5, c: "#e9dcc4" }))], [-94, -12, 94, 86]),
        phone: piece([{ d: "M-10 33H10V66H-10Z", c: "#2b2440" }, { d: "M-7 37H7V60H-7Z", c: "#8fd0dd" }], [-14, 29, 14, 70]),
        cups: piece([{ d: "M-42-142H-28V-114H-42ZM42-142H28V-114H42Z", c: RED }], [-47, -147, 47, -109]),
        band: piece([{ d: "M-35-134C-40-184 40-184 35-134", w: 7, c: WHITE }], [-46, -184, 46, -128]),
        live: piece([{ d: "M0 0H62V28H0Z", c: "#c9302c" }, { t: "Live", x: 31, y: 20, size: 16, c: "#ffffff" }], [-4, -4, 66, 32], { cut: 0.8 }),
        bib: piece([{ d: "M-17-56H17V-28H-17Z", c: WHITE }, { d: "M-17-56H17V-49H-17Z", c: RED }, { t: "21", x: 0, y: -32, size: 16, c: "#1d2a24" }], [-21, -60, 21, -24], { cut: 0.7 }),
        robot: piece([{ d: "M0-52V-38", w: 5, c: "#8a7f9c" }, { d: circle(0, -56, 6), c: "#f0b13c" }, { d: "M-32-40H32V8H-32Z", c: "#4aa5c0" }, { d: "M-23-30H23V-6H-23Z", c: WHITE }, { d: circle(-10, -18, 5) + circle(10, -18, 5), c: "#1d2a24" }, { d: "M-22 12H22V40H-22Z", c: "#1f6f8b" }, { d: "M-14 40V50M14 40V50", w: 8, c: "#8a7f9c" }], [-38, -66, 38, 56]),
        note: piece([{ d: "M-46-30H46V16H-10L-24 32V16H-46Z", c: WHITE }, { d: "M-34-16H8M-34-4H28M-34 6H-4", w: 4, c: "#1f6f8b" }], [-52, -36, 52, 36]),
        ...Object.fromEntries(["#f0b13c", "#6fb98f", "#4aa5c0", RED].map((c, i) => ["friend" + i, cutPaper([{ d: "M0-36C24-36 40-18 40 6C40 28 26 38 0 38C-26 38-40 28-40 6C-40-18-24-36 0-36Z", c }, { d: eyes, w: 5, c: WHITE }], [-44, -40, 44, 42], k * 0.5)])),
      };
    }
    // These change with his build.
    const s = shoulder - 2, a = arm;
    Object.assign(pieces, {
      shirt: piece([{ d: "M-21-10H21V8H-21Z", c: w.color }, { d: `M-12 -84Q${-s * 0.6} -82 ${-s - 4} -73Q${-s - 3} -58 ${-s + 4} -46Q-23 -24 -23 -4H23Q23 -24 ${s - 4} -46Q${s + 3} -58 ${s + 4} -73Q${s * 0.6} -82 12 -84Q0 -70 -12 -84Z`, c: TEE }], [-s - 10, -90, s + 10, 12]),
      upper: piece([{ d: limb(a + 1, a - 1, 43), c: SKIN }], [-a, -a, a, 56]),
      sleeve: piece([{ d: `M${-a / 2 - 2} -3Q0 ${-a / 2 - 6} ${a / 2 + 2} -3L${a / 2 + 3.5} 22H${-a / 2 - 3.5}Z`, c: TEE }], [-a, -a - 3, a, 27]),
      fore: piece([{ d: limb(a, a * 0.72, 38), c: SKIN }, { d: circle(0, 44, 7.8), c: SKIN }], [-a, -a, a, 56]),
    });
  }

  // ---------- moving ----------

  const pose = (p: Partial<Pose>) => { Object.assign(goal, STAND, p); wake(); };
  const hold = (...p: Prop[]) => { props = new Set(p); };
  /** The angles that put a hand at a point, measured from his hips. */
  function reach(side: Side, x: number, y: number): [arm: number, elbow: number] {
    const long = 43, dx = x - side * shoulder, dy = y + 70, far = Math.min(84, Math.max(14, Math.hypot(dx, dy)));
    const a = Math.atan2(-dx, dy), b = Math.acos(far / (2 * long));
    return side < 0 ? [(a + b) / DEG, (-2 * b) / DEG] : [(a - b) / DEG, (2 * b) / DEG];
  }
  const armsTo = (l: [number, number] | null, r: [number, number] | null) => {
    if (l) [goal.armL, goal.elbowL] = reach(-1, ...l);
    if (r) [goal.armR, goal.elbowR] = reach(1, ...r);
  };

  function repeat(t: number) {
    if (mode === "strum") {
      const beat = Math.round(Math.sin(t * 1.2));
      armsTo([-10, -24 + Math.sin(t * 13) * 9], [58 + beat * 12, -60 - beat * 5]);
      goal.head = Math.sin(t * 6.5) * 4;
    } else if (mode === "pull") {
      goal.y = 222 - ((1 - Math.cos(t * 2.6)) / 2) * 50;
      armsTo([-46, 70 - now.y], [46, 70 - now.y]);
      for (const j of ["armL", "elbowL", "armR", "elbowR"] as const) { now[j] = goal[j]; speed[j] = 0; } // his hands stay on the bar
    } else if (mode === "cut") armsTo(null, [Math.sin(t * 1.7) * 50 + 8, -2]);
    else if (mode === "wobble") Object.assign(goal, { legL: 8 + Math.sin(t * 3.1) * 7, legR: -8 + Math.sin(t * 2.7) * 7, rot: 180 + Math.sin(t * 2.2) * 2.4 });
    else if (mode === "talk") Object.assign(goal, { head: Math.sin(t * 2.4) * 5, armR: -34 + Math.sin(t * 3) * 8, elbowR: 92 + Math.sin(t * 4) * 14 });
    else if (mode === "run") {
      const s = Math.sin(t * 9.5), u = Math.max(0, s), v = Math.max(0, -s);
      Object.assign(goal, { y: 240 - Math.abs(s) * 9, legL: 4 + u * 20, kneeL: -3 - u * 78, legR: -4 - v * 20, kneeR: 3 + v * 78, armL: 20 + v * 16, elbowL: -96 - v * 22, armR: -20 - u * 16, elbowR: 96 + u * 22, lean: s * 3, rot: 3 });
    }
  }

  function frame(at: number) {
    raf = 0;
    if (dead) return;
    const dt = Math.min(0.033, (at - last) / 1000 || 0.016), t = at / 1000;
    last = at;
    if (still.matches) Object.assign(now, goal);
    else {
      repeat(t);
      const [pull, drag] = mode === "run" ? [320, 26] : [stiff, 15];
      for (const j of JOINTS) { speed[j] += ((goal[j] - now[j]) * pull - speed[j] * drag) * dt; now[j] += speed[j] * dt; }
      if (jump >= 0) { jump += dt / 0.95; if (jump >= 1) jump = -1; }
      swaySpeed += ((-(speed.rot * 0.03 + speed.head * 0.12) - sway) * 90 - swaySpeed * 9) * dt;
      sway += swaySpeed * dt;
    }
    const busy = jump >= 0 || mode === "run";
    if (still.matches || at - drawn >= 1000 / (busy ? 16 : 12)) { drawn = at; draw(at); }
    if (awake && !still.matches) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && !dead && (awake || still.matches)) raf = requestAnimationFrame(frame); }

  // ---------- drawing ----------

  function draw(at: number) {
    const x = canvas.getContext("2d")!, k = unit * density, t = at / 1000, calm = still.matches, p = pieces, breath = calm ? 0 : Math.sin(t * 2) * 1.1;
    const put = (name: string) => lay(x, p[name]!);
    const at_ = (dx: number, dy: number, deg: number, fn: () => void) => { x.save(); x.translate(dx, dy); x.rotate(deg * DEG); fn(); x.restore(); };
    let y = now.y, rot = now.rot, tuck = 0;
    if (jump >= 0) {
      y -= Math.sin(Math.PI * jump) * 118;
      tuck = Math.sin(Math.PI * jump);
      if (spin) rot -= 360 * (jump < 0.5 ? 2 * jump * jump : 1 - (-2 * jump + 2) ** 2 / 2);
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, canvas.width, canvas.height);
    if (!p.shirt) return;
    x.setTransform(k, 0, 0, k, left * density, top * density);
    x.shadowColor = "transparent";
    const lift = Math.max(0, Math.min(1, (242 - y) / 170));
    x.fillStyle = `rgba(40, 30, 55, ${0.34 - lift * 0.16})`;
    x.beginPath();
    x.ellipse(152, 375, 60 - lift * 24, 8, 0, 0, 7);
    x.fill();
    shadow(x, k);

    if (props.has("bar")) { at_(104, 70, 0, () => put("rope")); at_(196, 70, 0, () => put("rope")); }
    if (props.has("robot")) at_(232, 318 + Math.sin(t * 5) * 4, Math.sin(t * 3) * 4, () => put("robot"));
    if (props.has("note")) at_(226, 206, 0, () => put("note"));
    at_(now.x, y + (mode ? 0 : breath * 0.5), rot, () => {
      for (const s of [-1, 1] as const) {
        at_(10 * s, 0, s < 0 ? now.legL + tuck * 46 : now.legR - tuck * 46, () => {
          put("thigh");
          at_(0, 60, s < 0 ? now.kneeL - tuck * 112 : now.kneeR + tuck * 112, () => { put("shoe" + s); put("shin" + s); });
        });
      }
      x.rotate(now.lean * DEG);
      x.scale(1, 1 + breath * 0.006);
      const head = (fn: () => void) => at_(0, -92, now.head, () => { x.translate(0, 92); fn(); });
      head(() => put("hairBack"));
      put("neck");
      put("shirt");
      if (props.has("bib")) put("bib");
      head(() => {
        put("face");
        face(x, at, calm);
        const wind = calm ? 0 : Math.sin(t * 1.6) * 1.4;
        at_(0, -160, sway + wind, () => { x.translate(0, 160); put("hairR"); });
        at_(0, -160, sway + wind * 0.7, () => { x.translate(0, 160); put("hairL"); });
        if (props.has("headset")) { put("band"); put("cups"); }
      });
      if (props.has("guitar")) at_(-6, -26, -24, () => put("guitar"));
      if (props.has("panel")) at_(0, -60, 0, () => put("panel"));
      for (const s of [-1, 1] as const) {
        at_(shoulder * s, -70, s < 0 ? now.armL + tuck * 50 : now.armR - tuck * 50, () => {
          put("upper");
          at_(0, 43, s < 0 ? now.elbowL - tuck * 60 : now.elbowR + tuck * 60, () => { if (s > 0 && props.has("phone")) put("phone"); put("fore"); });
          put("sleeve");
        });
      }
    });
    if (props.has("bar")) at_(150, 68, 0, () => put("bar"));
    if (props.has("live")) at_(196, 64, 0, () => put("live"));
    if (props.has("friends")) [[74, 342, 0.44], [228, 342, 0.44], [104, 366, 0.28], [200, 366, 0.28]].forEach(([a, b, s], i) =>
      at_(a!, b! - Math.abs(Math.sin(t * 4 + i)) * 13, 0, () => { x.scale(s!, s!); put("friend" + i); }));
  }

  function face(x: CanvasRenderingContext2D, at: number, calm: boolean) {
    if (at > blink + 3400) blink = at;
    const shut = !calm && at < blink + 160;
    x.save();
    x.shadowColor = "transparent";
    x.fillStyle = x.strokeStyle = "#231c28";
    x.lineCap = "round";
    for (const s of [-1, 1]) {
      x.beginPath(); x.ellipse(11 * s + look[0], -126 + look[1], 3.3, shut ? 0.7 : 4.4, 0, 0, 7); x.fill();
      x.lineWidth = 3.8; x.beginPath(); x.moveTo(6 * s, -136.5); x.lineTo(18 * s, -135.5); x.stroke();
    }
    x.strokeStyle = "#8f3d2c"; x.fillStyle = WHITE; x.lineWidth = 2.8;
    x.beginPath();
    if (now.smile < 0) { x.moveTo(-4, -106); x.quadraticCurveTo(0, -109, 4, -106); }
    else {
      x.moveTo(-7, -108); x.quadraticCurveTo(0, -108 + now.smile * 7, 7, -108);
      if (now.smile > 1.3) { x.closePath(); x.fill(); }
    }
    x.stroke();
    x.restore();
  }

  // ---------- what he can do ----------

  /** He tries a goal. How well it goes depends on how many of its steps are done. */
  async function act(art: GoalArt, done: number) {
    const me = ++turn, on = () => me === turn && !dead;
    const rest = () => { mode = ""; stiff = 130; look = [0, 0]; hold(); };
    rest();
    const end = async (ms: number) => { await wait(ms); if (on()) { rest(); pose({}); } };
    if (still.matches) return;

    if (art === "run" || art === "sprint" || art === "football") {
      if (art === "run") hold("bib");
      pose({ smile: done > 1 ? 1.6 : 0.8 });
      mode = "run";
      if (done < 2) void wait(2200).then(() => { if (on()) goal.smile = 0.1; });
      return end(5200);
    }
    if (art === "hand") {
      pose({ y: 252, armL: 60, elbowL: -20, armR: -60, elbowR: 20, legL: 16, kneeL: -26, legR: -16, kneeR: 26 });
      await wait(260); if (!on()) return;
      pose({ y: 212, rot: 180, armL: 174, elbowL: 3, armR: -174, elbowR: -3, legL: 8, kneeL: 0, legR: -8, kneeR: 0, smile: done > 2 ? 1.6 : 0.2 });
      await wait(520); if (!on()) return;
      mode = "wobble";
      if (done > 2) return end(4200);
      await wait(900); if (!on()) return;
      mode = "";
      pose({ rot: 340, smile: -1, legL: 26, legR: -26, armL: 70, armR: -70, y: 262 });
      await wait(700); if (!on()) return;
      now.rot -= 360;
      return pose({ smile: 0.6 });
    }
    if (art === "flip") {
      spin = done > 3;
      stiff = 240;
      pose({ y: 264, legL: 30, kneeL: -52, legR: -30, kneeR: 52, armL: 44, elbowL: -10, armR: -44, elbowR: 10 });
      await wait(330); if (!on()) return;
      pose({ armL: 150, armR: -150, smile: 1.6 });
      jump = 0;
      await wait(930); if (!on()) return;
      pose({ y: 262, legL: 28, kneeL: -48, legR: -28, kneeR: 48, armL: 60, armR: -60 });
      await wait(230); if (!on()) return;
      stiff = 130;
      pose({ smile: 1.6, armL: 148, elbowL: -20, armR: -148, elbowR: 20 });
      return end(900);
    }
    if (art === "body" || art === "climb") {
      hold("bar");
      pose({ y: 222, legL: 3, kneeL: 14, legR: -3, kneeR: -14, smile: 0.4 });
      mode = "pull";
      return end(done > 2 ? 6800 : 4300);
    }
    if (art === "guitar") {
      hold("guitar");
      pose({ legL: 9, legR: -7, smile: 1.4 });
      mode = "strum";
      options.float("musical-notes", 4 + done * 2, 72, 34, "#6b3f8f");
      return end(5200);
    }
    if (art === "edit") {
      hold("panel");
      const [armL, elbowL] = reach(-1, -62, 6);
      pose({ armL, elbowL, smile: 0.8 });
      look = [0, 2.5];
      mode = "cut";
      return end(5200);
    }
    if (art === "channel" && done < 3) {
      hold("phone");
      pose({ armR: -132, elbowR: -14, head: 8, lean: -3, smile: 1.7, armL: 40, elbowL: -96 });
      look = [2.5, -2];
      await wait(650); if (!on()) return;
      options.float("heart", 3 + done * 2, 70, 22, RED);
      return end(3200);
    }
    if (art === "channel") {
      hold("headset", "live", "friends");
      pose({ armL: 30, elbowL: -70, smile: 1.6 });
      mode = "talk";
      options.float("heart", 6, 76, 30, RED);
      return end(5600);
    }
    if (art === "ai") {
      hold("note", ...(done > 1 ? (["robot"] as const) : []));
      pose({ armR: -70, elbowR: done > 1 ? 30 : 110, head: -6, armL: 24, elbowL: -40, smile: done > 1 ? 1.6 : 0.3 });
      look = [2.5, 0];
      return end(4400);
    }
    return cheer();
  }
  async function cheer() {
    const me = ++turn;
    mode = ""; look = [0, 0]; hold();
    if (still.matches) return;
    pose({ armL: 150, elbowL: -16, armR: -150, elbowR: 16, smile: 1.7 });
    spin = false; stiff = 240; jump = 0;
    await wait(1500);
    if (me === turn && !dead) { stiff = 130; pose({}); }
  }
  /** He looks down at what he's wearing. */
  async function admire() {
    const me = ++turn;
    mode = ""; hold(); stiff = 130;
    if (still.matches) return wake();
    pose({ y: 236, lean: 4, head: -5, armL: 52, elbowL: -104, armR: -18, smile: 1.5 });
    await wait(1500);
    if (me === turn && !dead) pose({});
  }

  return {
    act, cheer, admire,
    /** Where his 300 x 400 picture goes in the canvas, in CSS pixels. `u` is pixels for each of its units. */
    place(o: { x: number; y: number; u: number; density: number }) {
      left = o.x; top = o.y; unit = o.u; density = o.density;
      cut();
      wake();
    },
    /** 0 is him now, 1 is every step done. */
    build(share: number) {
      const s = 34 + share * 8;
      if (Math.abs(s - shoulder) < 0.3) return;
      shoulder = s;
      arm = 16 + share * 6.5;
      if (made) { cut(); wake(); }
    },
    dress(t: Trousers) {
      wear = t;
      if (made) { cut(); wake(); }
    },
    /** His eyes follow the mouse, from -1 to 1 each way. */
    watch(x: number, y: number) {
      if (mode || still.matches) return;
      look = [Math.max(-3, Math.min(3, x * 4)), Math.max(-2.5, Math.min(2.5, y * 4))];
      goal.head = Math.max(-7, Math.min(7, x * 8));
    },
    /** Off the screen he doesn't move. */
    show(on: boolean) {
      awake = on;
      if (on) wake();
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    },
    stop() { dead = true; turn++; cancelAnimationFrame(raf); },
  };
}
