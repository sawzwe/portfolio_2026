import * as THREE from 'three';
export const HELP = `
precision highp float; precision highp int;
in vec2 vUv; out vec4 o; uniform sampler2D uCol,uNor,uAlb,uDep,uInk; uniform vec2 uRes; uniform float uT,uNear,uFar,uPh; 
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vnoise(p);p=p*2.03+7.1;a*=.5;}return s;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
float depth(vec2 u){float d=texture(uDep,u).r;float z=d*2.-1.;return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear));}
bool sky(vec2 u){return texture(uDep,u).r>.99999;}
vec3 nor(vec2 u){return texture(uNor,u).xyz*2.-1.;}
vec3 srgb(vec3 c){return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec3 col(vec2 u){return srgb(texture(uCol,u).rgb);} vec3 alb(vec2 u){return srgb(texture(uAlb,u).rgb);}
float edge(vec2 u,float w){vec2 e=w/uRes;float d=depth(u);float s=0.;vec3 n=nor(u);vec3 a=alb(u);
 for(int i=0;i<4;i++){vec2 k=i==0?vec2(e.x,0):i==1?vec2(-e.x,0):i==2?vec2(0,e.y):vec2(0,-e.y);float d2=depth(u+k);s=max(s,smoothstep(.035,.09,(d2-d)/d));s=max(s,smoothstep(.45,.9,length(nor(u+k)-n))*.8*step(d,55.));s=max(s,smoothstep(.12,.3,length(alb(u+k)-a))*.8);}return clamp(s,0.,1.);}
float outline(vec2 u,float w){vec2 e=w/uRes;float d=depth(u);float s=0.;for(int i=0;i<8;i++){float a=float(i)*.785;vec2 k=vec2(cos(a),sin(a))*e;s=max(s,smoothstep(.05,.12,(depth(u+k)-d)/d));}return s;}
`;
export class GBuffer {
  constructor(renderer, w, h) { this.r = renderer; this.w = w; this.h = h; const mk = (o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0, ...o }); this.col = mk({ depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) }); this.nor = mk(); this.alb = mk(); this.nm = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }); this.nmf = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide, flatShading: true }); this.basic = new Map();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); }
  flat(m) { let b = this.basic.get(m); if (!b) { b = new THREE.MeshBasicMaterial({ color: m.color, vertexColors: m.vertexColors, side: m.side, map: null }); this.basic.set(m, b); } return b; }
  capture(world, cam, light = true) { const { r } = this; const s = world.scene; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.col); r.clear(); r.render(s, cam);
    const bg = s.background; const fog = s.fog; s.background = null; s.fog = null; s.overrideMaterial = world.kit === 'facet' ? this.nmf : this.nm; r.setClearColor(0x7f7fff, 1); r.setRenderTarget(this.nor); r.clear(); r.render(s, cam); s.overrideMaterial = null;
    const keep = world.meshes.map((m) => m.material); world.meshes.forEach((m) => (m.material = this.flat(m.material))); r.setClearColor(0xffffff, 1); r.setRenderTarget(this.alb); r.clear(); r.render(s, cam); world.meshes.forEach((m, i) => (m.material = keep[i])); s.background = bg; s.fog = fog; r.setRenderTarget(null); r.setClearColor(0, 1); }
  post(frag, uniforms = {}, target = null) { const key = frag; this.mats ??= new Map(); let m = this.mats.get(key); if (!m) { m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HELP + frag, uniforms: { uCol: { value: this.col.texture }, uNor: { value: this.nor.texture }, uAlb: { value: this.alb.texture }, uDep: { value: this.col.depthTexture }, uInk: { value: null }, uRes: { value: new THREE.Vector2(this.w, this.h) }, uT: { value: 0 }, uPh: { value: 0 }, uNear: { value: 1 }, uFar: { value: 200 } } }); this.mats.set(key, m); } for (const k in uniforms) (m.uniforms[k] ??= { value: null }).value = uniforms[k]; this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); this.r.setRenderTarget(null); }
}
