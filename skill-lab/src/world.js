import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
const P = new ImprovedNoise();
export const n2 = (x, y) => P.noise(x, y, 7.3);
export const fbm = (x, y, o = 5) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * n2(x, y); x *= 2.03; y *= 2.03; a *= .5; } return s; };
const ridged = (x, y, o = 6) => { let a = .55, s = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(n2(x, y) * 1.6); r = r * r * w; w = Math.min(1, r * 1.6); s += a * r; x = x * 2.07 + 3.1; y = y * 2.07 + 1.7; a *= .5; } return s; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const riverX = (z) => 7.5 + 4.2 * Math.sin(z * .14 + .4) + (z < -12 ? (z + 12) * .12 : 0);
export const roadZ = (x) => 7.4 + 1.1 * Math.sin(x * .16 + 1);
/** Height of the land. */
export function land(x, z, detail = 1) {
  const back = ss(-7, -27, z), side = ss(13, 31, Math.abs(x + 1));
  let h = .9 + fbm(x * .06, z * .06, 3) * 1.6;
  h += back * (1.2 + 9.6 * ridged(x * .05 + 5, z * .05, detail ? 6 : 3) * (1 - .45 * ss(12, 1, Math.abs(x - 5)))) + side * (.6 + 4 * ridged(x * .05 + 9, z * .05 + 2, 4));
  const town = ss(9, 4, Math.hypot((x + 9), (z + 1) * 1.1)); h = h * (1 - town) + 1.4 * town;
  const rd = ss(1.9, .8, Math.abs(z - roadZ(x))); h = h * (1 - rd) + 1.15 * rd;
  const r = Math.abs(x - riverX(z)), wv = 2.2; const flat = ss(6.5, 2, r); h = h * (1 - flat) + Math.min(h, .9) * flat;
  return h - 1.9 * ss(wv, .6, r);
}
export const WATER = 0;
export const PAL = { grass: 0x7fa65a, meadow: 0x9dbb63, forest: 0x4f7d44, rock: 0x8b8680, snow: 0xf2f5f7, sand: 0xcdb98a, road: 0xb99b6b, water: 0x3f8fbf, wall: 0xe9dcc0, roof: 0xb5533a, roof2: 0x8c4a3a, wood: 0x7a5233, trunk: 0x6a4a30, leaf: 0x3f7a48, leaf2: 0x5b9148, horse: 0x6b4630, mane: 0x2c1d16, cloth: 0x9c2f3f, gold: 0xe0b040, dragon: 0x5a3f86, wing: 0x8c62b8, stone: 0xb7b2a8, dark: 0x33302e };
export function landKind(x, z, h, slope) {
  if (h < .12 || (Math.abs(x - riverX(z)) < 2.7 && z > -30 && h < 2)) return 'sand';
  if (Math.abs(z - roadZ(x)) < .85 && Math.abs(x - riverX(z)) > 2) return 'road';
  if (h > 6.6 - fbm(x * .3, z * .3, 2) * 2.4 && slope < 1.6) return 'snow';
  if (h > 4.3 || slope > 1.05) return 'rock';
  return fbm(x * .11 + 4, z * .11, 3) > .03 ? 'meadow' : 'grass';
}
export class World {
  /** kit: 'plain' | 'voxel' | 'facet' | 'round' | 'terrace'. */
  constructor({ kit = 'plain', pal = PAL, seg = 260, height = land, trees = 230 } = {}) {
    this.kit = kit; this.pal = pal; this.scene = new THREE.Scene(); this.meshes = []; this.anim = []; this.height = height; this.lib = {}; this.bouncy = [];
    this.terrain(seg); this.water(); this.forest(trees); this.town(); this.carriage(); this.bridge(); this.dragon();
  }
  mat(name) { return this.lib[name] ??= Object.assign(new THREE.MeshStandardMaterial({ color: this.pal[name] ?? PAL[name], roughness: .9, flatShading: this.kit === 'facet' }), { name }); }
  mesh(geo, name, parent = this.scene) { const m = new THREE.Mesh(geo, this.mat(name)); m.castShadow = m.receiveShadow = true; m.userData.kind = name; parent.add(m); this.meshes.push(m); return m; }
  box(w, h, d) { return this.kit === 'round' ? new RoundedBoxGeometry(w, h, d, 4, Math.min(w, h, d) * .32) : new THREE.BoxGeometry(w, h, d); }
  y(x, z) { let h = this.height(x, z); if (this.kit === 'terrace') h = Math.floor(h / .55) * .55 + .4; if (this.kit === 'voxel') h = Math.round(h / .5) * .5; return h; }
  terrain(seg) {
    const X0 = -36, X1 = 36, Z0 = -40, Z1 = 17;
    if (this.kit === 'voxel') {
      const s = .5, list = [];
      for (let x = X0; x < X1; x += s) for (let z = Z0; z < Z1; z += s) { const h = Math.round(this.height(x, z) / s) * s; const sl = Math.hypot(this.height(x + .5, z) - this.height(x - .5, z), this.height(x, z + .5) - this.height(x, z - .5)); list.push([x, z, h, landKind(x, z, h, sl)]); }
      const by = {}; for (const v of list) (by[v[3]] ??= []).push(v);
      const m4 = new THREE.Matrix4(); const R = rng(4);
      for (const k in by) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(s, 3, s), this.mat(k), by[k].length); by[k].forEach(([x, z, h], i) => { m4.setPosition(x, h - 1.5 + (R() < .04 && k !== 'road' ? s : 0), z); im.setMatrixAt(i, m4); im.setColorAt(i, new THREE.Color().setScalar(.88 + R() * .2)); }); im.castShadow = im.receiveShadow = true; im.userData.kind = k; this.scene.add(im); this.meshes.push(im); }
      return;
    }
    const sx = seg, sz = Math.round(seg * .8); let g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, sx, sz); g.rotateX(-Math.PI / 2); g.translate(0, 0, (Z0 + Z1) / 2);
    const p = g.attributes.position; const R = rng(8);
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), z = p.getZ(i); if (this.kit === 'facet') { x += (R() - .5) * .9; z += (R() - .5) * .9; p.setX(i, x); p.setZ(i, z); } p.setY(i, this.y(x, z)); }
    g.computeVertexNormals(); if (this.kit === 'facet') { g = g.toNonIndexed(); g.computeVertexNormals(); }
    const q = g.attributes.position, c = new Float32Array(q.count * 3), col = new THREE.Color(), nn = g.attributes.normal;
    const paint = (i, x, y, z, ny) => { const sl = Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(.2, ny); col.setHex(this.pal[landKind(x, z, y, this.kit === 'terrace' ? 0 : sl)] ?? 0xffffff); c.set([col.r, col.g, col.b], i * 3); };
    if (this.kit === 'facet') for (let i = 0; i < q.count; i += 3) { const x = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3, y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3, z = (q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)) / 3; for (let k = 0; k < 3; k++) paint(i + k, x, y, z, nn.getY(i)); }
    else for (let i = 0; i < q.count; i++) paint(i, q.getX(i), q.getY(i), q.getZ(i), nn.getY(i));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.lib.land = Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: this.kit === 'facet' }), { name: 'land' });
    const m = this.ground = new THREE.Mesh(g, this.lib.land); m.receiveShadow = m.castShadow = true; m.userData.kind = 'land'; this.scene.add(m); this.meshes.push(m);
  }
  water() { const g = new THREE.PlaneGeometry(72, 57, 1, 1); g.rotateX(-Math.PI / 2); g.translate(0, WATER + .02, -11.5); const m = this.mesh(g, 'water'); m.castShadow = false; this.lib.water.roughness = .25; this.waterMesh = m; }
  spots(n, seed) { const R = rng(seed), out = []; let guard = 0; while (out.length < n && guard++ < 20000) { const x = -33 + R() * 66, z = -24 + R() * 38; const h = this.height(x, z); if (h < .5 || h > 6.5) continue; if (Math.abs(z - roadZ(x)) < 1.7 || Math.abs(x - riverX(z)) < 2.9) continue; if (Math.hypot(x + 9, (z + 1) * 1.1) < 7.6) continue; if (z > 9.5 && Math.abs(x) < 12) continue; if (fbm(x * .1 + 20, z * .1, 3) < -.03 + (R() < .12 ? -1 : 0)) continue; out.push([x, z, .75 + R() * .7, R()]); } return out; }
  forest(n) {
    const spots = this.treeSpots = this.spots(n, 11); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const k = this.kit, parts = [];
    if (k === 'voxel') parts.push([new THREE.BoxGeometry(.3, 1, .3).translate(0, .5, 0), 'trunk'], [mergeGeometries([new THREE.BoxGeometry(1.5, .5, 1.5).translate(0, 1.1, 0), new THREE.BoxGeometry(1.1, .5, 1.1).translate(0, 1.6, 0), new THREE.BoxGeometry(.6, .5, .6).translate(0, 2.1, 0)]), 'leaf']);
    else if (k === 'round') parts.push([new THREE.CylinderGeometry(.16, .22, 1, 10).translate(0, .5, 0), 'trunk'], [mergeGeometries([new THREE.SphereGeometry(.8, 18, 12).translate(0, 1.4, 0), new THREE.SphereGeometry(.55, 16, 10).translate(.1, 2.15, .05)]), 'leaf']);
    else { const e = k === 'facet' ? 6 : 12; parts.push([new THREE.CylinderGeometry(.12, .16, .8, 7).translate(0, .4, 0), 'trunk'], [mergeGeometries([new THREE.ConeGeometry(.95, 1.3, e).translate(0, 1.2, 0), new THREE.ConeGeometry(.75, 1.15, e).translate(0, 1.85, 0), new THREE.ConeGeometry(.5, 1, e).translate(0, 2.5, 0)]), 'leaf']); }
    for (const [g, name] of parts) for (const half of name === 'leaf' ? [0, 1] : [2]) { const list = spots.filter((_, i) => half === 2 || i % 2 === half); const im = new THREE.InstancedMesh(g, this.mat(half === 1 ? 'leaf2' : name), list.length); list.forEach(([x, z, sc, r], i) => { im.setMatrixAt(i, m4.compose(v.set(x, this.y(x, z) - .08, z), q.setFromAxisAngle(up, k === 'voxel' ? 0 : r * 6), s.set(sc, sc * (.9 + r * .35), sc))); }); im.castShadow = im.receiveShadow = true; im.userData.kind = name; this.scene.add(im); this.meshes.push(im); }
  }
  house(x, z, w, d, h, rot, roof) {
    const g = new THREE.Group(); g.position.set(x, this.y(x, z) - .1, z); g.rotation.y = rot; this.scene.add(g); this.mesh(this.box(w, h, d).translate(0, h / 2, 0), 'wall', g);
    if (this.kit === 'voxel') { for (let i = 0; i < 4; i++) this.mesh(new THREE.BoxGeometry(w + .3, .28, (d + .4) * (1 - i * .26)).translate(0, h + .14 + i * .28, 0), roof, g); }
    else { const sh = new THREE.Shape(); sh.moveTo(-d / 2 - .22, 0); sh.lineTo(0, d * .62); sh.lineTo(d / 2 + .22, 0); sh.closePath(); const r = this.kit === 'round' ? { bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 4 } : { bevelEnabled: false }; this.mesh(new THREE.ExtrudeGeometry(sh, { depth: w + .3, ...r }).translate(0, h, -(w + .3) / 2).rotateY(Math.PI / 2), roof, g); }
    this.mesh(this.box(.32, .62, .08).translate(0, .32, d / 2 + .02), 'wood', g); for (const sx of [-1, 1]) this.mesh(this.box(.26, .28, .08).translate(sx * w * .3, h * .62, d / 2 + .02), 'dark', g);
    this.mesh(this.box(.24, .8, .24).translate(w * .28, h + d * .5, 0), 'stone', g); this.bouncy.push(g); return g;
  }
  town() {
    const L = [[-12.5, 2, 1.7, 1.3, 1.1, .1], [-9.4, 2.7, 1.9, 1.3, 1.2, -.05], [-6.2, 2.2, 1.5, 1.2, 1, .15], [-13.4, -1, 1.6, 1.3, 1.3, .2], [-5.4, -.9, 1.8, 1.4, 1.2, -.25], [-11.2, -3.2, 1.7, 1.2, 1.1, .05], [-7.2, -3.6, 2, 1.4, 1.3, -.1], [-14.6, -3.9, 1.5, 1.2, 1, .3], [-4.2, -4, 1.4, 1.2, 1, -.3], [-9.3, -5.9, 1.7, 1.3, 1.1, 0]];
    L.forEach(([x, z, w, d, h, r], i) => this.house(x, z, w, d, h, this.kit === 'voxel' ? 0 : r, i % 3 ? 'roof' : 'roof2'));
    const t = new THREE.Group(); t.position.set(-9.4, this.y(-9.4, -.6) - .1, -.6); this.scene.add(t); this.bouncy.push(t); const cyl = (a, b, h, n = 14) => this.kit === 'voxel' ? new THREE.BoxGeometry(a * 2, h, a * 2) : new THREE.CylinderGeometry(a, b, h, this.kit === 'facet' ? 7 : n);
    this.mesh(cyl(.95, 1.1, 4.2).translate(0, 2.1, 0), 'stone', t); this.mesh(cyl(1.15, 1.05, .5).translate(0, 4.4, 0), 'stone', t);
    if (this.kit === 'voxel') for (let i = 0; i < 4; i++) this.mesh(new THREE.BoxGeometry(2.4 - i * .6, .5, 2.4 - i * .6).translate(0, 4.9 + i * .5, 0), 'roof', t); else this.mesh(new THREE.ConeGeometry(1.35, 2.1, this.kit === 'facet' ? 7 : 16).translate(0, 5.7, 0), 'roof', t);
    this.mesh(this.box(.36, .6, .1).translate(0, 3, 1), 'dark', t); this.mesh(this.box(.5, .9, .1).translate(0, .5, 1.08), 'wood', t);
    this.mesh(new THREE.CylinderGeometry(.04, .04, 1.5, 6).translate(0, 7.3, 0), 'wood', t); const fg = new THREE.PlaneGeometry(1.3, .62, 12, 1).translate(.68, 7.7, 0); const flag = this.mesh(fg, 'cloth', t); this.mat('cloth').side = THREE.DoubleSide; const base = fg.attributes.position.array.slice();
    this.anim.push((ph) => { const a = fg.attributes.position; for (let i = 0; i < a.count; i++) { const X = base[i * 3]; a.setZ(i, Math.sin(X * 4 - ph * 3) * .14 * X); a.setY(i, base[i * 3 + 1] + Math.sin(X * 3 - ph * 3) * .05 * X); } a.needsUpdate = true; fg.computeVertexNormals(); }); this.smokeAt = L.slice(0, 5).map(([x, z, w, d, h]) => new THREE.Vector3(x + w * .28, this.y(x, z) + h + d * .5 + .5, z));
  }
  bridge() { const x = riverX(7.6); const g = new THREE.Group(); g.position.set(x, 1.05, roadZ(x)); this.scene.add(g); this.mesh(this.box(5.6, .22, 1.9), 'wood', g); for (const s of [-1, 1]) { this.mesh(this.box(5.6, .12, .12).translate(0, .75, s * .9), 'wood', g); for (let i = -2; i <= 2; i++) this.mesh(this.box(.14, .8, .14).translate(i * 1.25, .4, s * .9), 'wood', g); } }
  carriage() {
    const x = -1.6, g = this.cart = new THREE.Group(); g.position.set(x, this.y(x, roadZ(x)) + .02, roadZ(x)); g.rotation.y = -.12; g.scale.setScalar(1.25); this.scene.add(g); const body = new THREE.Group(); g.add(body);
    this.mesh(this.box(1.9, .95, 1).translate(-.6, 1.05, 0), 'cloth', body); this.mesh(this.box(2.1, .14, 1.16).translate(-.6, 1.6, 0), 'gold', body); this.mesh(this.box(.42, .42, 1.04).translate(-.95, 1.2, 0), 'dark', body); this.mesh(this.box(.42, .42, 1.04).translate(-.25, 1.2, 0), 'dark', body); this.mesh(this.box(.5, .1, .9).translate(.6, .85, 0), 'wood', body); this.mesh(this.box(2, .12, 1.05).translate(-.6, .54, 0), 'gold', body);
    const wheels = []; for (const wx of [-1.25, .15]) for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(wx, .46, s * .62); g.add(w); if (this.kit === 'voxel') this.mesh(new THREE.BoxGeometry(.8, .8, .14), 'wood', w); else { this.mesh(new THREE.TorusGeometry(.42, .06, 8, 22), 'wood', w); for (let i = 0; i < 4; i++) this.mesh(new THREE.BoxGeometry(.8, .05, .05).rotateZ(i * Math.PI / 4), 'wood', w); } wheels.push(w); }
    this.mesh(this.box(1.7, .06, .06).translate(1.5, .75, .3), 'wood', g); this.mesh(this.box(1.7, .06, .06).translate(1.5, .75, -.3), 'wood', g);
    const h = new THREE.Group(); h.position.set(2.1, 0, 0); g.add(h); const cap = (r, l) => this.kit === 'voxel' ? new THREE.BoxGeometry(l + r * 2, r * 2, r * 1.7) : new THREE.CapsuleGeometry(r, l, 6, 12).rotateZ(Math.PI / 2);
    this.mesh(cap(.3, .75).translate(0, 1.05, 0), 'horse', h); const neck = new THREE.Group(); neck.position.set(.55, 1.2, 0); h.add(neck); this.mesh(this.box(.36, .8, .26).rotateZ(-.55).translate(.12, .24, 0), 'horse', neck); this.mesh(this.box(.56, .26, .22).rotateZ(-.45).translate(.5, .52, 0), 'horse', neck); for (const s of [-1, 1]) this.mesh(this.box(.07, .16, .05).translate(.33, .74, s * .08), 'horse', neck); this.mesh(this.box(.1, .7, .1).rotateZ(-.5).translate(-.03, .38, 0), 'mane', neck); const tail = this.mesh(this.box(.1, .6, .1).translate(0, -.3, 0), 'mane', h); tail.position.set(-.72, 1.25, 0); tail.rotation.z = -.4;
    const legs = []; for (const lx of [-.42, .42]) for (const s of [-1, 1]) { const l = this.mesh(this.box(.14, .85, .14).translate(0, -.42, 0), 'horse', h); l.position.set(lx, .87, s * .17); legs.push(l); }
    const man = new THREE.Group(); man.position.set(.55, .95, 0); body.add(man); this.mesh(this.box(.34, .5, .4).translate(0, .3, 0), 'dragon', man); this.mesh(new THREE.SphereGeometry(.17, 12, 10).translate(0, .72, 0), 'wall', man); this.mesh(new THREE.ConeGeometry(.24, .3, 10).translate(0, .92, 0), 'mane', man);
    this.trot = 1; this.anim.push((ph) => { const t = this.trot; wheels.forEach((w) => (w.rotation.z = -ph * (Math.PI / 2) / (Math.PI / 2) * t)); body.position.y = Math.sin(ph * 2) * .03 * t; body.rotation.z = Math.sin(ph * 2 + .6) * .012 * t; legs.forEach((l, i) => (l.rotation.z = Math.sin(ph * 2 + (i === 0 || i === 3 ? 0 : Math.PI)) * .42 * t)); h.position.y = Math.abs(Math.sin(ph * 2)) * .06 * t; neck.rotation.z = Math.sin(ph * 2 + 1) * .07; tail.rotation.z = -.5 + Math.sin(ph * 2) * .18; });
  }
  dragon() {
    const g = this.wyrm = new THREE.Group(); this.scene.add(g); const k = this.kit, f = k === 'facet'; const pts = [[2.5, .75], [2.05, .62], [1.5, .22], [.8, 0], [0, -.02], [-.8, .08], [-1.6, .3], [-2.5, .42], [-3.5, .25]].map(([x, y]) => new THREE.Vector3(x, y, 0)); const curve = new THREE.CatmullRomCurve3(pts); const rad = (t) => t < .3 ? .2 + Math.sin(t / .3 * Math.PI / 2) * .36 : .56 * Math.pow(1 - (t - .3) / .7, .85) + .02;
    if (k === 'voxel') for (let i = 0; i <= 12; i++) { const t = i / 12, r = Math.max(.12, rad(t)), v = curve.getPoint(t); this.mesh(new THREE.BoxGeometry(.52, r * 1.9, r * 1.7).translate(v.x, v.y, 0), 'dragon', g); }
    else { const L = f ? 9 : 48, S = f ? 6 : 16, geo = new THREE.TubeGeometry(curve, L, 1, S), a = geo.attributes.position; for (let i = 0; i <= L; i++) { const c = curve.getPointAt(i / L), r = rad(i / L); for (let j2 = 0; j2 <= S; j2++) { const n = i * (S + 1) + j2; a.setXYZ(n, c.x + (a.getX(n) - c.x) * r, c.y + (a.getY(n) - c.y) * r, a.getZ(n) * r); } } geo.computeVertexNormals(); this.mesh(geo, 'dragon', g); }
    const head = new THREE.Group(); head.position.set(2.55, .8, 0); g.add(head); this.mesh(this.box(.7, .42, .46).translate(.1, 0, 0), 'dragon', head); this.mesh(this.box(.6, .22, .32).translate(.58, -.07, 0), 'dragon', head); for (const s of [-1, 1]) { this.mesh(new THREE.ConeGeometry(.08, .6, 6).rotateZ(1.1).translate(-.38, .3, s * .16), 'gold', head); this.mesh(this.box(.1, .09, .04).translate(.3, .09, s * .22), 'gold', head); }
    const spade = this.mesh(new THREE.ConeGeometry(.28, .6, 4).rotateZ(Math.PI / 2).scale(1, 1, .3).translate(-3.75, .2, 0), 'wing', g); for (let i = 0; i < 6; i++) { const v = curve.getPoint(.14 + i * .11), r = rad(.14 + i * .11); this.mesh(new THREE.ConeGeometry(.09, .34, 5).translate(v.x, v.y + r + .1, 0), 'wing', g); }
    this.mat('wing').side = THREE.DoubleSide; const wings = [-1, 1].map((s) => { const sh = new THREE.BufferGeometry(); const v = [[.9, 0, 0], [1.25, .3, 1.9 * s], [.2, .1, 4.3 * s], [-.75, 0, 3.4 * s], [-.55, -.05, 2.5 * s], [-1.35, 0, 2.1 * s], [-.85, -.05, 1.2 * s], [-1.3, 0, .3 * s], [-.5, 0, 0]]; sh.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); sh.setIndex([1, 2, 3, 1, 3, 4, 1, 4, 5, 1, 5, 6, 1, 6, 7, 0, 1, 7, 0, 7, 8]); sh.computeVertexNormals(); const w = new THREE.Group(); w.position.set(.35, .3, .3 * s); g.add(w); this.mesh(sh, 'wing', w); const bone = (a, b, r) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), m = this.mesh(new THREE.CylinderGeometry(r * .5, r, d.length(), 6), 'dragon', w); m.position.copy(A).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }; bone(v[0], v[1], .11); bone(v[1], v[2], .08); bone(v[1], v[3], .05); bone(v[1], v[5], .05); return [w, s]; });
    this.anim.push((ph) => { g.position.set(9.2 + Math.sin(ph) * 1.6, 9.3 + Math.sin(ph * 2) * .5, -5 + Math.cos(ph)); g.rotation.set(.62, Math.PI - .45 + Math.cos(ph) * .2, 0); g.rotation.order = 'YXZ'; g.scale.setScalar(1.15); wings.forEach(([w, s]) => (w.rotation.x = -s * (.22 + Math.sin(ph * 4) * .55))); head.rotation.z = -.15 + Math.sin(ph * 4 + .8) * .1; });
  }
  /** ph: 0..2π over the loop. */
  pose(ph) { this.anim.forEach((f) => f(ph)); }
}
