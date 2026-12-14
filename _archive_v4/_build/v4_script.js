<script type="module">
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = innerWidth < 980;
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, mobile ? 1.5 : 2);
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x040a18);
const D = 14;
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0, D);

/* ---------- procedural 3D hologram presenter ----------
   Drawn entirely in code: no photo, scan or image. Every dot sits on a 3D surface (ellipsoid head, tube arms,
   rounded torso), so the figure keeps its volume as it turns. Line dots trace hair strands, facial features and
   tailoring; fill dots give the surfaces a sparse skin; the bottom dissolves into loose falling dots. */
const FIG_H = 7.2, FIG_W = 3.8;
let seed = 20261213;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let q = Math.imul(seed ^ seed >>> 15, 1 | seed); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
const DENS = mobile ? .65 : 1;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const P = [];                                    // x, y, z, line, spill, jaw, hot
const dot = (x, y, z, line, jaw = 0, hot = 0) => P.push([x, y, z, line, 0, jaw, hot]);
const sample = (f, n = 48) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
function dotted(pts, o = {}) {                    // evenly spaced dots along a 3D polyline
  const gap = (o.gap || .034) / Math.sqrt(DENS), j = o.j ?? .005; let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const A = pts[i - 1], B = pts[i], L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    while (acc <= L) {
      const t = L ? acc / L : 0, x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t, z = A[2] + (B[2] - A[2]) * t;
      dot(x + (rnd() - .5) * j, y + (rnd() - .5) * j, z + (rnd() - .5) * j, o.fill ? 0 : 1, o.jaw ? o.jaw(x, y) : 0, o.hot || 0);
      acc += gap;
    }
    acc -= L;
  }
}
const curve = (f, o) => dotted(sample(f), o);

/* head */
const HC = [0, 2.4, .02], HR = [.58, .8, .66];
const chinNarrow = y => 1 - .24 * Math.pow(Math.max(0, (HC[1] - y) / HR[1]), 2);
const faceZ = (x, y, lift = .012) => {
  const ex = x / (HR[0] * chinNarrow(y)), ey = (y - HC[1]) / HR[1];
  return HC[2] + HR[2] * Math.sqrt(Math.max(0, 1 - ex * ex - ey * ey)) + lift;
};
const F = (x, y, lift) => [x, y, faceZ(x, y, lift)];
const jawW = (x, y) => sm(1.99, 1.95, y) * (1 - sm(.26, .42, Math.abs(x)));
for (let i = 0; i < 1500 * DENS; i++) {         // full head shell (front and back) for volume
  const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
  const y = HC[1] + u * HR[1], k = chinNarrow(y);
  const x = r * Math.cos(th) * HR[0] * k, z = HC[2] + r * Math.sin(th) * HR[2];
  if (z < HC[2] && rnd() < .55) continue;
  dot(x, y, z, 0, z > HC[2] ? jawW(x, y) : 0);
}
// face outline (jaw and cheeks) on the visible rim of the head
curve(t => { const a = -.25 + t * (Math.PI + .5), y = HC[1] - HR[1] * .985 * Math.sin(a), x = HR[0] * .985 * Math.cos(a) * chinNarrow(y);
  return [x, y, HC[2] + .18 * Math.max(0, Math.sin(a))]; }, { jaw: jawW });
for (const sd of [-1, 1]) {
  const ex = sd * .21, ey = 2.44;
  curve(t => F(ex - .11 + .22 * t, ey + .045 * Math.sin(Math.PI * t)), { gap: .022 });         // upper lid
  curve(t => F(ex - .09 + .18 * t, ey - .024 * Math.sin(Math.PI * t)), { gap: .026 });        // lower lid
  curve(t => F(ex + .036 * Math.cos(t * 6.283), ey + .006 + .036 * Math.sin(t * 6.283), .02), { gap: .018 }); // iris
  curve(t => F(sd * (.08 + .27 * t), 2.57 + .05 * Math.sin(Math.PI * Math.pow(t, .8))), { gap: .022 }); // brow
  // ear + earring
  curve(t => [sd * (HR[0] - .01), 2.47 - .26 * t, HC[2] - .05 + .06 * Math.sin(Math.PI * t)], { gap: .03 });
  curve(t => [sd * .6 + .03 * Math.cos(t * 6.283) * sd, 2.12 + .03 * Math.sin(t * 6.283), HC[2]], { gap: .016 });
}
curve(t => F(.02 - .01 * t, 2.45 - .23 * t, .012 + .09 * t), { gap: .026 });                  // nose bridge
curve(t => F(-.085 + .17 * t, 2.2 - .035 * Math.sin(Math.PI * t), .04 + .06 * (1 - Math.abs(2 * t - 1))), { gap: .02 });
curve(t => F(-.17 + .34 * t, 2.0 + .045 * Math.sin(Math.PI * t) - .018 * Math.exp(-Math.pow((t - .5) / .09, 2)), .02), { gap: .02 }); // upper lip
curve(t => F(-.16 + .32 * t, 1.995, .015), { gap: .024 });                                      // lips line
curve(t => F(-.15 + .3 * t, 1.99 - .06 * Math.sin(Math.PI * t), .02), { gap: .02, jaw: () => 1 }); // lower lip

/* hair: bob with a side part, strands wrap over the skull and fall to the jaw */
const HHC = [0, 2.46, -.03], HHR = [.68, .92, .78], NS = Math.round(56 * DENS);
for (let k = 0; k < NS; k++) {
  const ph = (k / NS) * Math.PI * 2 + rnd() * .04, sp = Math.sin(ph), cp = Math.cos(ph);
  const front = cp > .3 && Math.abs(sp) < .8;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const th = .04 + i / 40 * Math.PI * .52;
    const x = HHC[0] + HHR[0] * Math.sin(th) * sp + .08 * Math.sin(th * 2) * cp, y = HHC[1] + HHR[1] * Math.cos(th), z = HHC[2] + HHR[2] * Math.sin(th) * cp;
    if (front && y < 2.92 - .5 * x * x) break;   // hairline over the forehead
    pts.push([x, y, z]);
  }
  if (!front && pts.length) {                     // fall past the ears, flick outward at the ends
    const [x0, y0, z0] = pts[pts.length - 1];
    for (let i = 1; i <= 24; i++) {
      const s = i / 24;
      pts.push([x0 * (1 + .1 * s + .14 * Math.pow(s, 3)), y0 - s * (1.0 + .08 * Math.sin(ph * 3)), z0 * (1 - .15 * s)]);
    }
  }
  if (pts.length > 1) dotted(pts, { gap: .05 });
}

/* neck */
for (const sd of [-1, 1]) curve(t => [sd * (.25 + .04 * t), 1.72 - .4 * t, .28], { gap: .03 });
for (let i = 0; i < 160 * DENS; i++) { const a = rnd() * Math.PI * 2, y = 1.3 + rnd() * .45; dot(.26 * Math.cos(a), y, .02 + .26 * Math.sin(a), 0); }

/* torso: rounded front + back shell */
const topY = ax => ax < .3 ? 1.34 : 1.38 - .22 * ((ax - .3) / 1.4) - .3 * Math.pow((ax - .3) / 1.4, 6);
const halfW = y => y > -1.3 ? 1.48 - .26 * (1 - y) / 2.3 : 1.22 + (-1.3 - y) * .04;
const torsoZ = (x, y, back) => { const w = y > .85 ? 1.68 : halfW(y) + .12, d = .6 * Math.sqrt(Math.max(0, 1 - Math.pow(x / w, 2))); return back ? -.12 - d * .9 : d; };
const T = (x, y, lift = .015) => [x, y, torsoZ(x, y) + lift];
for (let i = 0; i < 4200 * DENS; i++) {
  const y = -3.4 + rnd() * 4.8, x = (rnd() * 2 - 1) * 1.7;
  if (y > topY(Math.abs(x)) || (y < .85 && Math.abs(x) > halfW(y))) continue;
  if (rnd() > Math.pow(sm(-3.5, -1.3, y), 1.4) * .95 + .05) continue;   // dissolve toward the bottom
  const back = rnd() < .3;
  dot(x, y, torsoZ(x, y, back), 0);
}
curve(t => { const x = -1.68 + 3.36 * t; return T(x, topY(Math.abs(x)), .01); }, { gap: .034 }); // shoulder line
curve(t => T(-.22 + .44 * t, 1.3 - .24 * Math.sin(Math.PI * t), .03), { gap: .026 });            // blouse neckline
for (const sd of [-1, 1]) {
  const lap = [[.28, 1.38], [.54, 1.1], [.45, .99], [.7, .9], [.5, .3], [.06, -.5]];
  dotted(sample(t => { const n = lap.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i;
    const A = lap[i], B = lap[i + 1]; return T(sd * (A[0] + (B[0] - A[0]) * f), A[1] + (B[1] - A[1]) * f, .05); }, 120), { gap: .028 });
  curve(t => T(sd * (.22 - .18 * t), 1.3 - 1.8 * t, .04), { gap: .03 });                        // front opening
  curve(t => T(sd * (.98 - .22 * t + .12 * t * t), .95 - 2.3 * t, .02), { gap: .04 });           // princess seam
}
curve(t => T(.04 * Math.cos(t * 6.283), -.62 + .04 * Math.sin(t * 6.283), .06), { gap: .014 }); // button
// brand pin (S) on the lapel
const PX = .74, PY = .5;
curve(t => { const a = .3 + t * 4.4; return T(PX + .04 * Math.cos(a), PY + .04 + .04 * Math.sin(a), .08); }, { gap: .012, hot: 1 });
curve(t => { const a = Math.PI / 2 - t * 4.4; return T(PX + .04 * Math.cos(a), PY - .04 + .04 * Math.sin(a), .08); }, { gap: .012, hot: 1 });

/* arms: tubes with outline edges, cuffs, folded forward */
function tube(A, B, r0, r1, nFill) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d), dn = d.map(v => v / L);
  let n = [-dn[1], dn[0], 0]; const nl = Math.hypot(...n) || 1; n = n.map(v => v / nl);
  const b = [dn[1] * n[2] - dn[2] * n[1], dn[2] * n[0] - dn[0] * n[2], dn[0] * n[1] - dn[1] * n[0]];
  const at = (t, a) => { const r = r0 + (r1 - r0) * t, c = Math.cos(a) * r, s2 = Math.sin(a) * r;
    return [A[0] + d[0] * t + n[0] * c + b[0] * s2, A[1] + d[1] * t + n[1] * c + b[1] * s2, A[2] + d[2] * t + n[2] * c + b[2] * s2]; };
  for (let i = 0; i < nFill * DENS; i++) { const p = at(rnd(), rnd() * Math.PI * 2); dot(p[0], p[1], p[2], 0); }
  // silhouette edges: the two sides facing the viewer
  const sideA = Math.atan2(-b[2], n[2]) + Math.PI / 2;
  curve(t => at(t, sideA), { gap: .034 }); curve(t => at(t, sideA + Math.PI), { gap: .034 });
  return at;
}
for (const sd of [-1, 1]) {
  const S = [sd * 1.45, .92, .02], E = [sd * 1.5, -.62, .16], W = [sd * .42, -1.08, .66];
  tube(S, E, .3, .26, 420);
  const fore = tube(E, W, .26, .19, 360);
  curve(t => fore(.9, t * 6.283), { gap: .026 });                                               // cuff
}

/* clasped hands */
for (const sd of [-1, 1]) {
  const cx = sd * .16, cy = -1.2 + (sd > 0 ? .03 : 0), cz = sd > 0 ? .8 : .72;
  curve(t => [cx + .19 * Math.cos(t * 6.283), cy + .085 * Math.sin(t * 6.283), cz + .05 * Math.sin(t * 6.283)], { gap: .022 });
  for (let f = 0; f < 4; f++) {
    curve(t => [cx - sd * (.02 + .34 * t), cy - .02 - f * .045 - .06 * t * t, cz + .04 - .05 * t], { gap: .022 });
  }
  curve(t => [sd * (.38 - .2 * t), -1.08 + .04 * Math.sin(Math.PI * t), cz + .05], { gap: .022 }); // thumb
  for (let i = 0; i < 70 * DENS; i++) dot(cx + (rnd() - .5) * .4, cy + (rnd() - .5) * .18, cz + rnd() * .05, 0);
}

/* projection streaks + loose dots falling from the hem */
for (let k = 0; k < 24 * DENS; k++) {
  const x = (rnd() * 2 - 1) * 1.25, y0 = -1.45 - rnd() * .6, len = .6 + rnd() * 1.4;
  dotted(sample(t => [x, y0 - len * t, torsoZ(x, -1.6) * (1 - .3 * t)], 8), { gap: .13, fill: true });
}
const low = P.filter(q => q[1] < -1.9 && q[1] > -3.2);
for (let k = 0; k < (mobile ? 300 : 600) && low.length; k++) {
  const c = low[Math.floor(rnd() * low.length)], f = Math.pow(rnd(), 1.5);
  P.push([c[0] * (1 + f * .2) + (rnd() - .5) * .1, c[1] - f * .6, c[2] * (1 - f), 0, f, 0, 0]);
}

for (let i = P.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; }
const NP = P.length;
const PTS = new Float32Array(NP * 3), PLUM = new Float32Array(NP), PEDGE = new Float32Array(NP), PJAW = new Float32Array(NP),
  PHOT = new Float32Array(NP), PRAND = new Float32Array(NP), PSTART = new Float32Array(NP * 3);
for (let n = 0; n < NP; n++) {
  const c = P[n];
  PTS[n * 3] = c[0]; PTS[n * 3 + 1] = c[1]; PTS[n * 3 + 2] = c[2];
  PLUM[n] = c[3]; PEDGE[n] = c[4]; PJAW[n] = c[5]; PHOT[n] = c[6]; PRAND[n] = rnd();
  const u = rnd() * Math.PI * 2, v = Math.acos(2 * rnd() - 1), r = 6 + rnd() * 10;
  PSTART[n * 3] = Math.sin(v) * Math.cos(u) * r; PSTART[n * 3 + 1] = Math.sin(v) * Math.sin(u) * r * .7; PSTART[n * 3 + 2] = Math.cos(v) * r * .6 - 3;
}
const cloudGeo = new THREE.BufferGeometry();
cloudGeo.setAttribute('position', new THREE.BufferAttribute(PTS, 3));
cloudGeo.setAttribute('aLum', new THREE.BufferAttribute(PLUM, 1));
cloudGeo.setAttribute('aEdge', new THREE.BufferAttribute(PEDGE, 1));
cloudGeo.setAttribute('aJaw', new THREE.BufferAttribute(PJAW, 1));
cloudGeo.setAttribute('aHot', new THREE.BufferAttribute(PHOT, 1));
cloudGeo.setAttribute('aStart', new THREE.BufferAttribute(PSTART, 3));
cloudGeo.setAttribute('aRand', new THREE.BufferAttribute(PRAND, 1));

const U = {
  uTime: { value: 0 }, uAssemble: { value: 0 }, uScatter: { value: 0 }, uHover: { value: 0 },
  uAmp: { value: 0 }, uPR: { value: DPR }, uH: { value: FIG_H }, uMouse: { value: new THREE.Vector3(99, 99, 0) }, uMouseOn: { value: 0 }
};
const cloudMat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
    uniform float uTime, uAssemble, uScatter, uHover, uAmp, uPR, uH, uMouseOn; uniform vec3 uMouse;
    attribute vec3 aStart; attribute float aLum, aEdge, aJaw, aHot, aRand;
    varying vec3 vColor; varying float vA;
    void main(){
      float yN = position.y / uH + 0.5;                                   // 0 bottom .. 1 top
      // materialise bottom-up, each dot flying in from the dark
      float t = clamp(uAssemble * 1.6 - yN * 0.45 - aRand * 0.15, 0.0, 1.0); t = t*t*(3.0-2.0*t);
      vec3 p = position;
      float glitch = step(0.988, fract(sin(floor(uTime * 8.0) * 12.9898) * 43758.5));
      p.x += glitch * sin(p.y * 24.0 + uTime * 60.0) * 0.05;
      p += vec3(sin(uTime*1.2 + aRand*40.0), cos(uTime*1.0 + aRand*30.0), 0.0) * (0.004 + uHover * 0.015);
      p.y -= aEdge * fract(uTime * 0.08 + aRand) * 0.25;                 // spill dots drift down
      p.y -= aJaw * uAmp * 0.05;                                          // mouth follows the voice
      // cursor: nearby dots are pushed aside and light up
      vec2 dm = p.xy - uMouse.xy; float md = length(dm);
      float near = (1.0 - smoothstep(0.0, 0.9, md)) * uMouseOn;
      p.xy += normalize(dm + 1e-4) * near * 0.22; p.z += near * 0.25;
      p = mix(aStart, p, t);
      p = mix(p, aStart * 1.4, uScatter);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      float tw = 0.75 + 0.25 * sin(uTime * (1.5 + aRand * 2.5) + aRand * 60.0);
      gl_PointSize = (0.95 + aLum * 0.45 + near * 0.8) * uPR * (11.0 / -mv.z);
      vec3 cyan = vec3(0.22, 0.86, 1.0);
      vColor = cyan + vec3(0.5, 0.3, 0.1) * near;
      float band = smoothstep(0.0, 0.04, abs(fract(yN * 0.8 - uTime * 0.13) - 0.5) - 0.46);
      vColor += cyan * band * 0.4;
      vColor = mix(vColor, vec3(0.98, 0.5, 0.22), aHot);                  // brand pin
      float depth = smoothstep(-0.9, 0.5, position.z);                    // far side dimmer -> reads as volume
      float spillFade = 1.0 - aEdge;
      vA = (0.26 + aLum * 0.66 + near * 0.5) * mix(0.35, 1.0, depth) * tw * spillFade * t * (1.0 - uScatter * 0.7);
    }`,
  fragmentShader: `
    varying vec3 vColor; varying float vA;
    void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
      gl_FragColor = vec4(vColor, (1.0 - smoothstep(0.1, 0.5, d)) * vA); }`
});
const holo = new THREE.Group();
const cloud = new THREE.Points(cloudGeo, cloudMat);
holo.add(cloud);
scene.add(holo);

// a light dusting of hologram particles over the figure
const motes = (() => {
  const n = mobile ? 500 : 1100, p = new Float32Array(n * 3), r = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const j = Math.floor(Math.random() * NP);
    p.set([PTS[j * 3], PTS[j * 3 + 1], PTS[j * 3 + 2] + .05 + Math.random() * .25], k * 3); r[k] = Math.random();
  }

  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aRand', new THREE.BufferAttribute(r, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uA: { value: 0 }, uPR: { value: DPR } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uPR; attribute float aRand; varying float vA;
      void main(){ vec3 q = position; q.y += fract(uTime*0.05 + aRand) * 0.8; vec4 mv = modelViewMatrix * vec4(q,1.0);
      gl_Position = projectionMatrix * mv; gl_PointSize = (1.0 + aRand*1.5) * uPR * (10.0 / -mv.z);
      vA = sin(fract(uTime*0.05 + aRand) * 3.14159) * (0.4 + 0.6*aRand); }`,
    fragmentShader: `uniform float uA; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard;
      gl_FragColor = vec4(0.55, 0.85, 1.0, (1.0 - smoothstep(0.1, 0.5, d)) * vA * uA); }`
  });
  const o = new THREE.Points(g, m); holo.add(o); return o;
})();

/* ---------- glow behind the head ---------- */
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(120,170,255,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x1d4ed8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
halo.scale.setScalar(8); halo.position.set(0, FIG_H * .25, -3); holo.add(halo);

/* ---------- voice waves under the figure ---------- */
const WAVE_W = FIG_W * 1.05, WAVE_Y = -FIG_H / 2 - .55, WP = 180;
const waves = [
  { c: 0x7dd3fc, a: 1.0, f: 2.2, s: 3.1, ph: 0, o: .95 },
  { c: 0x3b82f6, a: .78, f: 3.0, s: -2.4, ph: 1.7, o: .8 },
  { c: 0xf07a3a, a: .55, f: 3.8, s: 3.9, ph: 3.1, o: .65 },
  { c: 0xc4b5fd, a: .42, f: 4.6, s: -4.6, ph: 4.4, o: .5 },
  { c: 0xe0f2fe, a: .3, f: 1.6, s: 1.8, ph: 2.2, o: .45 }
].map(w => {
  const arr = new Float32Array(WP * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const m = new THREE.LineBasicMaterial({ color: w.c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const line = new THREE.Line(g, m); line.position.y = WAVE_Y; holo.add(line);
  // a mirrored, fainter copy gives the zig-zag body some thickness
  const mirror = new THREE.Line(g, m.clone()); mirror.position.y = WAVE_Y; mirror.scale.y = -1; holo.add(mirror);
  return { ...w, arr, g, m, mirror };
});
const waveBase = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-WAVE_W / 2, 0, 0), new THREE.Vector3(WAVE_W / 2, 0, 0)]),
  new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
waveBase.position.y = WAVE_Y; holo.add(waveBase);

/* ---------- background: dust + dot plane ---------- */
const dust = (() => {
  const n = mobile ? 700 : 1500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * 44, (Math.random() - .5) * 26, -Math.random() * 20], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const o = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8fb8ff, size: .04, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(o); return o;
})();
const grid = (() => {
  const p = [], n = 60, s = .55;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) p.push((i - n / 2) * s, (j - n / 2) * s, -8);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const o = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x1e3f7a, size: .05, transparent: true, opacity: .55, depthWrite: false }));
  scene.add(o); return o;
})();

/* ---------- post ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), mobile ? .4 : .5, .4, .4);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ---------- place the hologram (figure + waves) inside the left stage ---------- */
const stage = document.getElementById('logoStage');
const home = new THREE.Vector3(); let homeScale = 1;
const TOTAL_H = FIG_H + 1.5; // figure + waves below it
function layout() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setSize(w, h); composer.setSize(w, h); bloom.setSize(w, h);
  const r = stage.getBoundingClientRect();
  const top = r.top + scrollY;
  const availH = w < 760 ? r.height * .9 : Math.min(r.height, h) * .72;
  const cx = r.left + r.width / 2, cy = w < 760 ? top + r.height / 2 : top + Math.min(r.height, h) * .44;
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * D, halfW = halfH * camera.aspect;
  const worldPerPx = 2 * halfH / h;
  homeScale = Math.min(availH * worldPerPx / TOTAL_H, r.width * .8 * worldPerPx / WAVE_W);
  // centre of the figure+waves block (waves hang below the figure)
  const blockCy = (FIG_H / 2 + WAVE_Y - .6) / 2; // local centre of figure+waves
  home.set((cx / w * 2 - 1) * halfW, -(cy / h * 2 - 1) * halfH - blockCy * homeScale, 0);
}
addEventListener('resize', layout);
layout();

/* ---------- interaction ---------- */
const mouseNdc = new THREE.Vector2(9, 9), smooth = new THREE.Vector2();
addEventListener('pointermove', e => mouseNdc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), { passive: true });
let hoverT = 0, mouseOnT = 0;
const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = new THREE.Vector3();
addEventListener('pointerleave', () => mouseOnT = 0);
document.addEventListener('mouseleave', () => { mouseNdc.set(9, 9); mouseOnT = 0; });
document.querySelectorAll('.btn').forEach(b => {
  b.addEventListener('pointerenter', () => hoverT = 1); b.addEventListener('pointerleave', () => hoverT = 0);
  b.addEventListener('focus', () => hoverT = 1); b.addEventListener('blur', () => hoverT = 0);
});

let started = false, assemble = 0;
if (document.body.classList.contains('ready')) started = true; else addEventListener('intro:end', () => started = true);

/* ---------- speech simulation: utterances and pauses ---------- */
const voiceEl = document.getElementById('voiceState');
const voiceLabel = voiceEl && voiceEl.querySelector('.label');
const voiceBars = voiceEl ? [...voiceEl.querySelectorAll('.bars i')] : [];
let speaking = false, nextSwitch = 1.6, amp = 0;
function setVoiceUI(on) {
  if (!voiceEl) return;
  voiceEl.classList.toggle('idle', !on);
  voiceLabel.textContent = on ? 'Sesli yanıt veriyor' : 'Dinliyor…';
}
setVoiceUI(false);

const lerp = THREE.MathUtils.lerp, ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const clock = new THREE.Clock(), speed = reduce ? .25 : 1;

function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime * speed;
  if (started) assemble = Math.min(1, assemble + dt * (reduce ? 3 : .32));
  U.uAssemble.value = assemble; U.uTime.value = t;
  U.uHover.value = lerp(U.uHover.value, hoverT, .06);

  // alternate between talking (2.6–4.6 s) and listening (1.0–1.8 s) once assembled
  if (assemble > .9 && clock.elapsedTime > nextSwitch) {
    speaking = !speaking;
    nextSwitch = clock.elapsedTime + (speaking ? 2.6 + Math.random() * 2 : 1 + Math.random() * .8);
    setVoiceUI(speaking);
  }
  // syllable-like envelope
  const syll = Math.abs(Math.sin(t * 10.5)) * (.55 + .45 * Math.sin(t * 3.3 + 1.3)) * (.7 + .3 * Math.sin(t * 17.0));
  const target = speaking ? .25 + .75 * Math.max(0, syll) : .04;
  amp = lerp(amp, reduce ? target * .4 : target, speaking ? .35 : .08);
  U.uAmp.value = amp;
  voiceBars.forEach((b, i) => b.style.transform = `scaleY(${(.25 + amp * (.55 + .45 * Math.sin(t * 12 + i * 1.7))).toFixed(3)})`);

  const s = ease(THREE.MathUtils.clamp(scrollY / (innerHeight * .9), 0, 1));
  U.uScatter.value = s;

  smooth.lerp(mouseNdc.x > 5 ? new THREE.Vector2() : mouseNdc, .05);
  holo.position.lerpVectors(home, new THREE.Vector3(0, 0, -2), s);
  holo.scale.setScalar(homeScale);
  holo.rotation.y = smooth.x * .45 + Math.sin(t * .3) * .32;
  holo.rotation.x = -smooth.y * .12 + Math.sin(t * .23) * .03;
  motes.material.uniforms.uA.value = ease(assemble) * (1 - s) * .5;
  // cursor -> point on the hologram plane, in the figure's local space
  if (mouseNdc.x < 5) {
    holo.updateMatrixWorld();
    ray.setFromCamera(mouseNdc, camera);
    plane.set(new THREE.Vector3(0, 0, 1).applyQuaternion(holo.quaternion), -holo.position.dot(new THREE.Vector3(0, 0, 1).applyQuaternion(holo.quaternion)));
    if (ray.ray.intersectPlane(plane, hit)) { U.uMouse.value.copy(holo.worldToLocal(hit)); mouseOnT = 1; } else mouseOnT = 0;
  }
  U.uMouseOn.value = lerp(U.uMouseOn.value, mouseOnT * (1 - s), .08);

  // waves: Siri-style attenuated sines driven by the voice amplitude
  const vis = ease(assemble) * (1 - s);
  waves.forEach((w, k) => {
    for (let i = 0; i < WP; i++) {
      const u = i / (WP - 1), x = (u - .5) * WAVE_W;
      const att = Math.pow(1 - Math.pow(2 * u - 1, 2), 2);
      const y = Math.sin(u * Math.PI * 2 * w.f + t * w.s + w.ph) * att * w.a * (.06 + amp * 1.5);
      w.arr[i * 3] = x; w.arr[i * 3 + 1] = y; w.arr[i * 3 + 2] = 0;
    }
    w.g.attributes.position.needsUpdate = true;
    w.m.opacity = w.o * vis;
    w.mirror.material.opacity = w.o * .35 * vis;
  });
  waveBase.material.opacity = .25 * vis;
  halo.material.opacity = (.2 + amp * .15 + U.uHover.value * .15) * ease(assemble) * (1 - s * .7);

  dust.rotation.y = t * .01; grid.position.x = smooth.x * -.4; grid.position.y = smooth.y * -.3;
  camera.position.x = smooth.x * .35; camera.position.y = smooth.y * .25; camera.lookAt(0, 0, 0);

  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
