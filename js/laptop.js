/* Logic Computer: the 3D laptop on the repair mat.
   mount(stage, site) is called by site.js for every [data-stage] element.
   Story mode (home page): the scroll position drives the repair steps.
   Single mode (service pages): a Before / After toggle drives one repair. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const DEG = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const smooth = (a, b, x) => ease(clamp((x - a) / (b - a)));

const ORANGE = new THREE.Color(0xf48c1b);
const KEY_DARK = new THREE.Color(0x1a1c21);
const PASTE_OLD = new THREE.Color(0x8b877c);
const PASTE_NEW = new THREE.Color(0xc6c9ce);
const FONT = '"Unbounded", "Segoe UI", system-ui, sans-serif';

/* ---------------- keyframes ----------------
   Laptop size: 3.2 wide, 2.2 deep. World y = 0 is the top of the mat.
   When the laptop is flipped, a point (x, y, z) of the inside parts sits at world (x, y + GUTS_Y, z). */
const GUTS_Y = 0.196;
const BASE = {
  tx: 0, ty: 0.25, tz: 0, az: -28, el: 30, r: 7.2,
  lid: 0, flip: 0, screws: 0, cover: 0, crack: 0, thermal: 0, heat: 0.2,
  cooler: 0, paste: 0, ram: 0, ramAway: 0, ssd: 0, flow: 0, lens: 0, missing: 0, bent: 0,
  mouseOpen: 0, mouseSw: 0,
  // Home page, wide screens: how far the picture sits to the right, as a part of the window width.
  // 0.2 leaves the left side to the text. A step with a text card gets its own value when the page
  // starts and after every change of the window size (solveCards in mount).
  vx: 0.2,
  screen: 'pattern', callouts: []
};
const NUM_KEYS = Object.keys(BASE).filter((k) => typeof BASE[k] === 'number');
const OPENED = { flip: 1, screws: 1, cover: 1 };
const KF = {
  hero: { lens: 1 },
  lcd: { tx: 0, ty: 1.12, tz: -1.38, az: 0, el: 5, r: 5.4, lid: 1, crack: 1 },
  keyboard: { tx: 0, ty: 0.2, tz: -0.25, az: 0, el: 60, r: 4.6, lid: 1 },
  hinge: { tx: 0.8, ty: 0.45, tz: -1.0, az: 64, el: 14, r: 4.8, lid: 0.45, callouts: ['hinge'] },
  open: { ...OPENED, tx: 0, ty: 0.2, tz: 0.1, az: -20, el: 55, r: 7.0, callouts: ['screws', 'battery'] },
  ram: { ...OPENED, tx: 0.55, ty: GUTS_Y + 0.05, tz: 0.45, az: -14, el: 52, r: 3.8, ram: 1, callouts: ['ram'] },
  ssd: { ...OPENED, tx: 0.7, ty: GUTS_Y + 0.05, tz: 0.05, az: 22, el: 50, r: 3.6, ssd: 1, callouts: ['ssd'] },
  thermal: { ...OPENED, tx: -0.45, ty: GUTS_Y + 0.05, tz: 0.35, az: -6, el: 64, r: 4.4, thermal: 1, heat: 1, callouts: ['cpu', 'fan'] },
  paste: { ...OPENED, tx: -0.3, ty: GUTS_Y + 0.05, tz: 0.35, az: 8, el: 56, r: 3.3, cooler: 1, paste: 1, callouts: ['paste'] },
  board: { ...OPENED, tx: 0, ty: GUTS_Y + 0.05, tz: 0.3, az: 0, el: 72, r: 5.4, flow: 1, paste: 1 },
  mouse: { tx: 2.3, ty: 0.1, tz: 0.8, az: 28, el: 50, r: 2.6, lid: 1, paste: 1, mouseOpen: 1, callouts: ['switch'] },
  mousefix: { tx: 2.25, ty: 0.08, tz: 0.75, az: 10, el: 58, r: 2.3, lid: 1, paste: 1, mouseOpen: 1, mouseSw: 1, callouts: ['switch'] },
  visit: { tx: 0, ty: 0.75, tz: -0.5, az: 24, el: 12, r: 7.6, lid: 1, paste: 1, mouseSw: 1, screen: 'visit' }
};
const SINGLE = {
  lcd: [{ ...KF.lcd, crack: 1 }, { ...KF.lcd, crack: 0 }],
  keyboard: [{ ...KF.keyboard, missing: 1 }, { ...KF.keyboard, missing: 0 }],
  hinge: [{ ...KF.hinge, lid: 0.62, bent: 1 }, { ...KF.hinge, lid: 0.62, bent: 0 }],
  ram: [{ ...KF.ram, ram: 0, ramAway: 1 }, { ...KF.ram, ram: 0, ramAway: 0 }],
  ssd: [{ ...KF.ssd, ssd: 1 }, { ...KF.ssd, ssd: 0 }],
  thermal: [{ ...KF.thermal }, { ...KF.paste }],
  board: [{ ...KF.board, flow: 0 }, { ...KF.board, flow: 1 }],
  mouse: [{ ...KF.mouse }, { ...KF.mousefix }]
};
/* Some changes run in order inside one transition (close the lid, flip, unscrew, lift the cover).
   Each window is the part of the transition [0..1] in which that value changes. */
const SEQUENCES = [
  {
    when: (A, B) => A.flip !== B.flip || A.cover !== B.cover,
    back: (A, B) => B.cover < A.cover || B.flip < A.flip,
    // the SSD comes out last, after the cover has left: before that it would stick out through the cover
    win: { lid: [0, 0.32], flip: [0.26, 0.62], screws: [0.56, 0.82], cover: [0.78, 1], ssd: [0.86, 1] }
  },
  {
    when: (A, B) => A.paste !== B.paste && A.cover === B.cover,
    back: (A, B) => B.paste < A.paste,
    win: { thermal: [0, 0.35], cooler: [0.1, 0.55], paste: [0.55, 1] }
  }
];

/* The SSD in the space of the inside parts: the top edge of the card at its slot, how far the card
   tips up there, and how far it then slides out along its own length. */
const SSD_SLOT = { x: 0.2, y: 0.0255 };
const SSD_TIP = 22 * DEG;
const SSD_OUT = 0.3;

function full(kf) { return { ...BASE, ...kf }; }

function evaluate(seq, f, out) {
  const n = seq.length;
  const i = Math.min(n - 1, Math.max(0, Math.floor(f)));
  const t = clamp(f - i);
  const A = seq[i];
  const B = seq[Math.min(n - 1, i + 1)];
  const rule = SEQUENCES.find((s) => s.when(A, B));
  const back = rule ? rule.back(A, B) : false;
  for (const p of NUM_KEYS) {
    let tt = t;
    const w = rule && rule.win[p];
    if (w) {
      const a = back ? 1 - w[1] : w[0];
      const b = back ? 1 - w[0] : w[1];
      tt = smooth(a, b, t);
    }
    out[p] = A[p] + (B[p] - A[p]) * tt;
  }
  out.screen = t < 0.5 ? A.screen : B.screen;
  out.A = A; out.B = B; out.t = t;
  return out;
}

function snapshot(st) {
  const o = {};
  for (const p of NUM_KEYS) o[p] = st[p];
  o.screen = st.screen;
  o.callouts = st.t < 0.5 ? st.A.callouts : st.B.callouts;
  o.beat = st.t < 0.5 ? st.A.beat : st.B.beat;
  return o;
}

function calloutWeight(state, name) {
  return (state.A.callouts.includes(name) ? 1 - state.t : 0) + (state.B.callouts.includes(name) ? state.t : 0);
}

/* ---------------- shaders ---------------- */
const lensUniform = { value: new THREE.Vector3(0, 0, 0) };
function withLens(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLens = lensUniform;
    shader.fragmentShader = 'uniform vec3 uLens;\n' + shader.fragmentShader.replace(
      'void main() {',
      'void main() {\n  if (uLens.z > 0.0 && distance(gl_FragCoord.xy, uLens.xy) < uLens.z) discard;'
    );
  };
  mat.customProgramCacheKey = () => 'lens';
  return mat;
}

const THERMAL_VERT = /* glsl */`
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const THERMAL_FRAG = /* glsl */`
uniform float uHeat;
uniform float uGain;
uniform vec3 uHot;
uniform float uHotAmt;
uniform float uLinear;
varying vec3 vN;
varying vec3 vW;
vec3 ironbow(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.02, 0.01, 0.10), c1 = vec3(0.30, 0.03, 0.50), c2 = vec3(0.76, 0.12, 0.36);
  vec3 c3 = vec3(0.96, 0.45, 0.10), c4 = vec3(1.00, 0.82, 0.26), c5 = vec3(1.00, 0.98, 0.88);
  if (t < 0.2) return mix(c0, c1, t / 0.2);
  if (t < 0.4) return mix(c1, c2, (t - 0.2) / 0.2);
  if (t < 0.6) return mix(c2, c3, (t - 0.4) / 0.2);
  if (t < 0.8) return mix(c3, c4, (t - 0.6) / 0.2);
  return mix(c4, c5, (t - 0.8) / 0.2);
}
void main() {
  float d = distance(vW, uHot);
  float h = uHeat * uGain + uHotAmt * exp(-d * d * 3.0);
  float rim = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW)));
  h += rim * 0.05;
  h += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.02;
  vec3 col = ironbow(h);
  if (uLinear > 0.5) col = pow(col, vec3(2.2)) * 1.5; // the output pass tone-maps and converts to sRGB
  gl_FragColor = vec4(col, 1.0);
}`;

/* ---------------- look: beam, dust, colour grade, reflections ---------------- */
const BEAM_VERT = /* glsl */`
uniform float uLen;
varying vec3 vN;
varying vec3 vV;
varying float vH;
void main() {
  vH = position.z / uLen;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uPower;
varying vec3 vN;
varying vec3 vV;
varying float vH;
void main() {
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float a = pow(facing, 2.0) * (1.0 - vH) * smoothstep(0.0, 0.1, vH) * uPower;
  gl_FragColor = vec4(uColor, a);
}`;
const DUST_VERT = /* glsl */`
attribute float aSeed;
uniform float uTime;
uniform float uScale;
uniform vec3 uLampPos;
uniform vec3 uLampDir;
varying float vA;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.11 + aSeed * 31.0) * 0.25;
  p.y += sin(uTime * 0.07 + aSeed * 17.0) * 0.2;
  p.z += cos(uTime * 0.09 + aSeed * 23.0) * 0.25;
  vec4 w = modelMatrix * vec4(p, 1.0);
  float c = dot(normalize(w.xyz - uLampPos), uLampDir);
  vA = smoothstep(0.86, 0.97, c) * (0.45 + 0.55 * sin(uTime * 0.6 + aSeed * 90.0));
  vec4 mv = viewMatrix * w;
  gl_PointSize = (0.012 + 0.02 * fract(aSeed * 7.3)) * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const DUST_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uPower;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.0, 0.5, d)) * max(vA, 0.0) * uPower;
  gl_FragColor = vec4(uColor, a);
}`;
const SPARK_VERT = /* glsl */`
attribute float aSeed;
uniform float uTime;
uniform float uScale;
uniform float uPower;
varying float vA;
void main() {
  float ph = fract(uTime * 1.7 + aSeed * 13.0);
  float turn = aSeed * 31.4159;
  vec3 dir = vec3(cos(turn) * 0.35, 0.5 + fract(aSeed * 7.7) * 0.9, sin(turn) * 0.35);
  vec3 p = position + dir * ph * 0.22 - vec3(0.0, 0.32 * ph * ph, 0.0);
  vA = (1.0 - ph) * uPower;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = 0.012 * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const SPARK_FRAG = /* glsl */`
uniform vec3 uColor;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(uColor, (1.0 - smoothstep(0.0, 0.5, d)) * vA);
}`;
const SCAN_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SCAN_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uPower;
varying vec2 vUv;
void main() {
  float ends = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x));
  gl_FragColor = vec4(uColor, pow(1.0 - vUv.y, 3.0) * ends * uPower);
}`;
const GRADE_SHADER = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  vec2 c = vUv - 0.5;
  float d = dot(c, c);
  vec2 off = c * d * 0.008;                       // slight colour fringing toward the corners
  vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
  col *= mix(1.0, 0.6, smoothstep(0.08, 0.62, d)); // vignette
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  col = max(col * (1.0 + (n - 0.5) * 0.07) + (n - 0.5) * 0.0008, 0.0); // fine grain
  gl_FragColor = vec4(col, 1.0);
}`
};

/* Reflection map: a dark studio with one warm softbox and two strips in the brand colours. */
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x030305);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const panel = (hex, power, pos, scale) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(power) }));
    m.position.set(...pos);
    m.scale.set(...scale);
    env.add(m);
  };
  panel(0xffe2c2, 9, [-2, 9, 3], [7, 0.2, 4]);
  panel(0x4f7dff, 7, [-9, 3, -6], [0.3, 6, 3]);
  panel(0xff8a2a, 6, [9, 2.5, -5], [0.3, 5, 2.5]);
  panel(0x8fa6d8, 1.2, [0, 3, 11], [10, 4, 0.3]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  return tex;
}

function brushedTexture(low) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const rand = mulberry32(11);
  for (let y = 0; y < 256; y++) {
    const v = Math.round(150 + rand() * 105);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, y, 64, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = low ? 1 : 8;
  return tex;
}

function softShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(0,0,0,0.9)';
  g.shadowBlur = 34;
  g.shadowOffsetX = 512; // draw the shape off-canvas, keep only its blurred shadow
  g.fillStyle = '#000';
  g.fillRect(52 - 512, 52, 152, 152);
  return new THREE.CanvasTexture(c);
}

/* ---------------- canvas textures ---------------- */
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCrack() {
  const rand = mulberry32(29);
  const cx = 0.66, cy = 0.4;
  const lines = [];
  for (let i = 0; i < 15; i++) {
    let a = (i / 15) * Math.PI * 2 + rand() * 0.3;
    let x = cx, y = cy;
    const pts = [[x, y]];
    const len = 0.15 + rand() * 0.55;
    for (let s = 0; s < 9; s++) {
      a += (rand() - 0.5) * 0.5;
      x += Math.cos(a) * len / 9;
      y += Math.sin(a) * len / 9 * 1.6;
      pts.push([x, y]);
    }
    lines.push(pts);
  }
  const rings = [];
  for (let i = 0; i < 9; i++) {
    const r = 0.03 + rand() * 0.07;
    const a0 = rand() * Math.PI * 2;
    rings.push([r, a0, a0 + 0.6 + rand() * 1.2]);
  }
  return { cx, cy, lines, rings };
}

/* Mat: the printed repair mat. Canvas x/y maps to world x/z. */
const MAT = { w: 7.2, d: 6, z: -0.9 };
const SCREW_SPOTS = Array.from({ length: 8 }, (_, i) => [-1.05 + i * 0.3, 1.62]);

function drawMat(ctx, W, H) {
  const s = W / MAT.w;
  const X = (x) => (x + MAT.w / 2) * s;
  const Y = (z) => (z - (MAT.z - MAT.d / 2)) * s;
  ctx.fillStyle = '#213f96';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += s * 0.25) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += s * 0.25) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // rulers along the left and the near edge
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i * s * 0.05 < H; i++) {
    const len = i % 10 === 0 ? 34 : i % 5 === 0 ? 22 : 12;
    ctx.beginPath(); ctx.moveTo(0, i * s * 0.05); ctx.lineTo(len, i * s * 0.05); ctx.stroke();
  }
  for (let i = 0; i * s * 0.05 < W; i++) {
    const len = i % 10 === 0 ? 34 : i % 5 === 0 ? 22 : 12;
    ctx.beginPath(); ctx.moveTo(i * s * 0.05, H); ctx.lineTo(i * s * 0.05, H - len); ctx.stroke();
  }
  // brand along the far edge
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = `600 ${Math.round(s * 0.34)}px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('LOGIC COMPUTER', X(-3.3), Y(-3.35));
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `500 ${Math.round(s * 0.12)}px ${FONT}`;
  ctx.fillText('Jl. Hayam Wuruk 29, Yogyakarta  /  0851-0364-1188', X(-3.3), Y(-3.12));
  ctx.fillStyle = '#f48c1b';
  ctx.fillRect(X(-3.3), Y(-3.0), s * 0.9, s * 0.03);
  // numbered screw spots near the front edge
  ctx.font = `600 ${Math.round(s * 0.06)}px ${FONT}`;
  ctx.textAlign = 'center';
  SCREW_SPOTS.forEach(([x, z], i) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(X(x), Y(z), s * 0.1, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(String(i + 1), X(x), Y(z) + s * 0.2);
  });
  ctx.textAlign = 'left';
  // corner marks
  ctx.strokeStyle = '#f48c1b';
  ctx.lineWidth = 6;
  [[0.06, 0.06, 1, 1], [W - 0.06 * s, 0.06, -1, 1]].forEach(([x, y, dx, dy]) => {
    ctx.beginPath(); ctx.moveTo(x, y + dy * s * 0.3); ctx.lineTo(x, y); ctx.lineTo(x + dx * s * 0.3, y); ctx.stroke();
  });
}

/* ---------------- keyboard layout ---------------- */
function keyRows() {
  const row = (codes, labels) => codes.map((c, i) => [c, 1, labels[i]]);
  const letters = (s) => s.split('').map((ch) => ['Key' + ch, 1, ch]);
  return [
    [['Backquote', 1, '`'], ...'1234567890'.split('').map((d) => ['Digit' + d, 1, d]), ['Minus', 1, '-'], ['Equal', 1, '='], ['Backspace', 2, 'Backspace']],
    [['Tab', 1.5, 'Tab'], ...letters('QWERTYUIOP'), ...row(['BracketLeft', 'BracketRight'], ['[', ']']), ['Backslash', 1.5, '\\']],
    [['CapsLock', 1.75, 'Caps Lock'], ...letters('ASDFGHJKL'), ...row(['Semicolon', 'Quote'], [';', "'"]), ['Enter', 2.25, 'Enter']],
    [['ShiftLeft', 2.25, 'Shift'], ...letters('ZXCVBNM'), ...row(['Comma', 'Period', 'Slash'], [',', '.', '/']), ['ShiftRight', 2.75, 'Shift']],
    [['ControlLeft', 1.5, 'Ctrl'], ['MetaLeft', 1.25, 'Win'], ['AltLeft', 1.25, 'Alt'], ['Space', 6, 'Space'], ['AltRight', 1.25, 'Alt'],
      ['ArrowLeft', 1.25, '\u2190'], ['ArrowDown', 1.25, '\u2193'], ['ArrowRight', 1.25, '\u2192']]
  ];
}
const MISSING_KEYS = ['KeyE', 'KeyH', 'KeyJ', 'Digit7', 'Comma', 'KeyQ'];

/* ---------------- the model ---------------- */
function buildScene(ctx) {
  const { scene, thermalList, anchors } = ctx;
  const U = 0.17;

  const std = (o) => new THREE.MeshStandardMaterial(o);
  function add(parent, geo, mat, heat, o = {}) {
    const mesh = o.instanced ? new THREE.InstancedMesh(geo, mat, o.instanced) : new THREE.Mesh(geo, mat);
    mesh.castShadow = o.cast !== false;
    mesh.receiveShadow = true;
    if (o.pos) mesh.position.set(...o.pos);
    if (o.rot) mesh.rotation.set(...o.rot);
    parent.add(mesh);
    const thermal = new THREE.ShaderMaterial({
      uniforms: { uHeat: { value: heat }, uGain: ctx.hot.uGain, uHot: ctx.hot.uHot, uHotAmt: ctx.hot.uHotAmt, uLinear: ctx.hot.uLinear },
      vertexShader: THERMAL_VERT,
      fragmentShader: THERMAL_FRAG
    });
    thermalList.push({ mesh, normal: mat, thermal });
    return mesh;
  }

  // desk and mat
  const desk = add(scene, new THREE.PlaneGeometry(60, 60), std({ color: 0x0f0d0c, roughness: 0.58 }), 0.03, { rot: [-Math.PI / 2, 0, 0], cast: false });
  desk.position.y = -0.004;
  const matCanvas = document.createElement('canvas');
  const matW = ctx.low ? 1024 : 2048;
  matCanvas.width = matW; matCanvas.height = Math.round(matW * MAT.d / MAT.w);
  const matTex = new THREE.CanvasTexture(matCanvas);
  matTex.colorSpace = THREE.SRGBColorSpace;
  matTex.anisotropy = ctx.low ? 1 : 8;
  ctx.drawMat = () => { drawMat(matCanvas.getContext('2d'), matCanvas.width, matCanvas.height); matTex.needsUpdate = true; };
  ctx.drawMat();
  add(scene, new THREE.PlaneGeometry(MAT.w, MAT.d), std({ map: matTex, roughness: 0.95 }), 0.07,
    { rot: [-Math.PI / 2, 0, 0], pos: [0, 0.001, MAT.z], cast: false });

  // pivot (flip) > laptop > parts
  const pivot = new THREE.Group();
  pivot.position.y = 0.138;
  scene.add(pivot);
  const laptop = new THREE.Group();
  laptop.position.y = -0.108;
  pivot.add(laptop);

  // parts that are only for looks (glow, soft shadows, light beam); hidden in the thermal view
  const fx = [];
  ctx.fx = fx;
  function addFx(parent, obj, o = {}) {
    if (o.pos) obj.position.set(...o.pos);
    if (o.rot) obj.rotation.set(...o.rot);
    parent.add(obj);
    fx.push(obj);
    return obj;
  }
  const shadowTex = softShadowTexture();
  const contact = (w, d) => new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({
    map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }));
  const laptopShadow = addFx(scene, contact(5.2, 3.7), { pos: [0, 0.003, 0], rot: [-Math.PI / 2, 0, 0] });

  const brushed = brushedTexture(ctx.low);
  const shell = () => withLens(std({ color: 0x2a2d34, metalness: 0.85, roughness: 0.46, roughnessMap: brushed }));
  // the lid: blue anodised aluminium in the brand colour, with a thin clear coat
  const lidShell = withLens(new THREE.MeshPhysicalMaterial({
    color: 0x24409c, metalness: 0.9, roughness: 0.34, roughnessMap: brushed, clearcoat: 0.35, clearcoatRoughness: 0.25
  }));
  const deck = add(laptop, new RoundedBoxGeometry(3.2, 0.12, 2.2, 3, 0.035), shell(), 0.18, { pos: [0, 0.11, 0] });
  const cover = add(laptop, new RoundedBoxGeometry(3.2, 0.08, 2.2, 3, 0.03), shell(), 0.2, { pos: [0, 0.01, 0] });
  const footMat = std({ color: 0x0c0c0e, roughness: 0.95 });
  [[-1.35, -0.85], [1.35, -0.85], [-1.35, 0.85], [1.35, 0.85]].forEach(([x, z]) => {
    add(cover, new THREE.BoxGeometry(0.5, 0.012, 0.08), footMat, 0.15, { pos: [x * 0.92, -0.045, z] });
  });
  const ventMat = std({ color: 0x0a0b0d, roughness: 0.8 });
  for (let i = 0; i < 9; i++) {
    add(cover, new THREE.BoxGeometry(0.05, 0.004, 0.5), ventMat, 0.3, { pos: [-1.25 + i * 0.07, -0.041, -0.45], cast: false });
  }

  // keyboard
  const rows = keyRows();
  const keys = [];
  rows.forEach((r, ri) => {
    let x = -7.5 * U;
    r.forEach(([code, w, label]) => {
      keys.push({ code, label, x: x + (w * U) / 2, z: -0.78 + ri * U, w: w * U - 0.022 });
      x += w * U;
    });
  });
  const keyMat = withLens(std({ color: 0xffffff, roughness: 0.5 }));
  const keyMesh = add(laptop, new THREE.BoxGeometry(1, 1, 1), keyMat, 0.15, { instanced: keys.length });
  keys.forEach((k, i) => keyMesh.setColorAt(i, KEY_DARK));
  const missingIdx = new Set(MISSING_KEYS.map((c) => keys.findIndex((k) => k.code === c)));
  const keyState = { pressed: new Float32Array(keys.length), tested: new Set(), missing: -1 };
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  ctx.updateKeys = (missing) => {
    keys.forEach((k, i) => {
      const gone = missingIdx.has(i) ? 1 - missing : 1;
      v3.set(k.x, 0.167 - 0.007 * keyState.pressed[i], k.z);
      s3.set(Math.max(0.0001, k.w * gone), 0.016, Math.max(0.0001, (U - 0.022) * gone));
      keyMesh.setMatrixAt(i, m4.compose(v3, q0, s3));
      keyMesh.setColorAt(i, keyState.tested.has(i) ? ORANGE : KEY_DARK);
    });
    keyMesh.instanceMatrix.needsUpdate = true;
    keyMesh.instanceColor.needsUpdate = true;
  };
  ctx.updateKeys(0);
  // key legends, lit from below, and the brand-coloured glow that shows between the keys
  const kbW = 15 * U, kbD = 5 * U, kbZ = -0.78 + 2 * U;
  const legendCanvas = document.createElement('canvas');
  legendCanvas.width = ctx.low ? 1024 : 2048;
  legendCanvas.height = Math.round(legendCanvas.width * kbD / kbW);
  const legendTex = new THREE.CanvasTexture(legendCanvas);
  legendTex.colorSpace = THREE.SRGBColorSpace;
  legendTex.anisotropy = ctx.low ? 1 : 4;
  ctx.drawLegends = (hideMissing) => {
    const g = legendCanvas.getContext('2d');
    const W = legendCanvas.width, H = legendCanvas.height, px = W / kbW;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    keys.forEach((k, i) => {
      if (hideMissing && missingIdx.has(i)) return;
      const long = k.label.length > 1 && !/^[\u2190-\u2193]$/.test(k.label);
      g.font = `600 ${Math.round(px * (long ? 0.036 : 0.062))}px ${FONT}`;
      g.fillText(k.label, (k.x + kbW / 2) * px, (k.z - (kbZ - kbD / 2)) * px);
    });
    legendTex.needsUpdate = true;
  };
  ctx.drawLegends(false);
  const legendMat = withLens(new THREE.MeshBasicMaterial({
    map: legendTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }));
  addFx(laptop, new THREE.Mesh(new THREE.PlaneGeometry(kbW, kbD), legendMat), { pos: [0, 0.1757, kbZ], rot: [-Math.PI / 2, 0, 0] });
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64; glowCanvas.height = 4;
  const gg = glowCanvas.getContext('2d');
  const grad = gg.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, '#3559c9'); grad.addColorStop(0.55, '#5f7fe6'); grad.addColorStop(1, '#f48c1b');
  gg.fillStyle = grad; gg.fillRect(0, 0, 64, 4);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glowMat = withLens(new THREE.MeshBasicMaterial({
    map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }));
  addFx(laptop, new THREE.Mesh(new THREE.PlaneGeometry(kbW + 0.03, kbD + 0.03), glowMat), { pos: [0, 0.1704, kbZ], rot: [-Math.PI / 2, 0, 0] });
  add(laptop, new THREE.BoxGeometry(1.05, 0.004, 0.62), withLens(std({ color: 0x24272d, metalness: 0.4, roughness: 0.3 })), 0.16, { pos: [0, 0.171, 0.5] });

  // ports on the right side (where the port blocks sit inside) and the power light on the front edge
  const holeMat = std({ color: 0x050506, roughness: 0.6 });
  [-0.62, -0.12].forEach((z) => add(laptop, new THREE.BoxGeometry(0.006, 0.032, 0.16), holeMat, 0.25, { pos: [1.6, 0.105, z], cast: false }));
  add(laptop, new THREE.BoxGeometry(0.006, 0.02, 0.07), holeMat, 0.25, { pos: [1.6, 0.105, 0.25], cast: false });
  add(laptop, new THREE.BoxGeometry(0.006, 0.026, 0.11), holeMat, 0.25, { pos: [-1.6, 0.105, -0.7], cast: false });
  const powerMat = new THREE.MeshBasicMaterial({ color: 0xbfd0ff });
  addFx(laptop, new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.008, 0.004), powerMat), { pos: [-1.25, 0.12, 1.1] });

  // hinges
  const hingeMat = std({ color: 0x1b1d22, metalness: 0.8, roughness: 0.4 });
  const hinges = [-1.05, 1.05].map((x) =>
    add(laptop, new THREE.CylinderGeometry(0.055, 0.055, 0.42, 20), hingeMat, 0.2, { pos: [x, 0.176, -1.05], rot: [0, 0, Math.PI / 2] }));
  anchors.hinge = hinges[1];

  // lid
  const lid = new THREE.Group();
  lid.position.set(0, 0.176, -1.05);
  laptop.add(lid);
  add(lid, new RoundedBoxGeometry(3.2, 0.07, 2.1, 3, 0.03), lidShell, 0.16, { pos: [0, 0.035, 1.05] });
  add(lid, new THREE.PlaneGeometry(3.12, 2.02), withLens(std({ color: 0x050506, roughness: 0.25, metalness: 0.2 })), 0.2,
    { pos: [0, -0.001, 1.05], rot: [Math.PI / 2, 0, 0], cast: false });
  add(lid, new THREE.CircleGeometry(0.016, 20), withLens(std({ color: 0x0b1024, roughness: 0.1, metalness: 0.6 })), 0.2,
    { pos: [0, -0.0016, 2.0], rot: [Math.PI / 2, 0, 0], cast: false });
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = ctx.low ? 512 : 1024; screenCanvas.height = ctx.low ? 320 : 640;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = withLens(new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  add(lid, new THREE.PlaneGeometry(2.86, 1.79), screenMat, 0.3, { pos: [0, -0.002, 1.05], rot: [Math.PI / 2, 0, 0], cast: false });
  ctx.screen = { canvas: screenCanvas, tex: screenTex };
  const logoTex = new THREE.TextureLoader().load(new URL('../assets/logic-mark.svg', import.meta.url).href, () => ctx.invalidate());
  logoTex.colorSpace = THREE.SRGBColorSpace;
  add(lid, new THREE.PlaneGeometry(0.52, 0.54), withLens(std({ map: logoTex, transparent: true, roughness: 0.4, metalness: 0.2 })), 0.16,
    { pos: [0, 0.0712, 1.05], rot: [-Math.PI / 2, 0, 0], cast: false });

  // screws: children of the laptop, so they can leave the cover
  const screwMat = std({ color: 0x9aa1aa, metalness: 1, roughness: 0.3 });
  const slotMat = std({ color: 0x2a2c30, metalness: 0.6, roughness: 0.5 });
  const screws = [];
  [-1.45, -0.5, 0.5, 1.45].forEach((x) => [-0.95, 0.95].forEach((z) => {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.018, 18), screwMat, 0.2);
    add(g, new THREE.BoxGeometry(0.06, 0.004, 0.01), slotMat, 0.2, { pos: [0, -0.008, 0], cast: false });
    add(g, new THREE.BoxGeometry(0.01, 0.004, 0.06), slotMat, 0.2, { pos: [0, -0.008, 0], cast: false });
    g.userData.rest = new THREE.Vector3(x, -0.039, z);
    g.position.copy(g.userData.rest);
    laptop.add(g);
    screws.push(g);
  }));
  // sort by x so screw i goes to mat spot i
  screws.sort((a, b) => a.userData.rest.x - b.userData.rest.x || a.userData.rest.z - b.userData.rest.z);
  screws.forEach((g, i) => {
    const [wx, wz] = SCREW_SPOTS[i];
    g.userData.spot = new THREE.Vector3(wx, 0.246 - 0.012, -wz); // laptop space when flipped
  });
  anchors.screws = screws[4];

  /* inside parts. "guts" space: y up from the underside of the deck; after the flip it faces the camera */
  const guts = new THREE.Group();
  guts.position.y = 0.05;
  guts.rotation.x = Math.PI;
  laptop.add(guts);
  const boardMat = withLens(std({ color: 0x10261f, roughness: 0.7, metalness: 0.1 }));
  add(guts, new THREE.BoxGeometry(2.8, 0.012, 1.25), boardMat, 0.38, { pos: [0, 0.006, 0.325] });
  anchors.battery = add(guts, new THREE.BoxGeometry(2.7, 0.05, 0.55), std({ color: 0x23262c, roughness: 0.6 }), 0.3, { pos: [0, 0.025, -0.68] });
  add(guts, new THREE.BoxGeometry(0.5, 0.002, 0.18), std({ color: 0xd9dde4, roughness: 0.6 }), 0.3, { pos: [-0.7, 0.051, -0.68], cast: false });
  add(guts, new THREE.BoxGeometry(0.18, 0.02, 0.08), std({ color: 0xe8e2d2, roughness: 0.5 }), 0.3, { pos: [0, 0.022, -0.34] });
  const portMat = std({ color: 0xa8adb5, metalness: 1, roughness: 0.35 });
  [0.62, 0.12].forEach((z) => add(guts, new THREE.BoxGeometry(0.12, 0.05, 0.2), portMat, 0.3, { pos: [1.33, 0.037, z] }));

  // processor, paste, cooler
  add(guts, new THREE.BoxGeometry(0.42, 0.014, 0.42), std({ color: 0x1d3a2c, roughness: 0.6 }), 0.6, { pos: [-0.25, 0.019, 0.35] });
  anchors.cpu = add(guts, new THREE.BoxGeometry(0.2, 0.01, 0.16), std({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.25 }), 0.9, { pos: [-0.25, 0.031, 0.35] });
  const pasteMat = std({ color: 0x8b877c, roughness: 1 });
  anchors.paste = add(guts, new THREE.CylinderGeometry(0.075, 0.075, 0.006, 28), pasteMat, 0.85, { pos: [-0.25, 0.039, 0.35] });
  const cooler = new THREE.Group();
  cooler.position.set(-0.25, 0.042, 0.35);
  guts.add(cooler);
  const copper = std({ color: 0xb87333, metalness: 1, roughness: 0.32 });
  add(cooler, new THREE.BoxGeometry(0.36, 0.016, 0.3), copper, 0.7, { pos: [0, 0.008, 0] });
  const pipe = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0.022, 0.04), new THREE.Vector3(-0.2, 0.03, 0.08),
    new THREE.Vector3(-0.5, 0.03, 0.12), new THREE.Vector3(-0.74, 0.03, 0.1)
  ]);
  add(cooler, new THREE.TubeGeometry(pipe, 40, 0.022, 10), copper, 0.6);
  add(cooler, new THREE.BoxGeometry(0.1, 0.05, 0.5), std({ color: 0x8d5a2b, metalness: 0.9, roughness: 0.45 }), 0.55, { pos: [-0.8, 0.03, 0.1] });

  // fan
  const fan = new THREE.Group();
  fan.position.set(-1.0, 0, 0.45);
  guts.add(fan);
  anchors.fan = fan;
  const fanDark = std({ color: 0x15171b, roughness: 0.6 });
  add(fan, new THREE.CylinderGeometry(0.31, 0.31, 0.05, 40, 1, true), fanDark, 0.42, { pos: [0, 0.03, 0] });
  add(fan, new THREE.CylinderGeometry(0.31, 0.31, 0.006, 40), fanDark, 0.42, { pos: [0, 0.006, 0] });
  const blades = new THREE.Group();
  blades.position.y = 0.03;
  fan.add(blades);
  add(blades, new THREE.CylinderGeometry(0.09, 0.09, 0.04, 24), fanDark, 0.45);
  const bladeMat = std({ color: 0x23262c, roughness: 0.5 });
  for (let i = 0; i < 11; i++) {
    const b = add(blades, new THREE.BoxGeometry(0.2, 0.03, 0.035), bladeMat, 0.4, { pos: [Math.cos(i / 11 * Math.PI * 2) * 0.18, 0, Math.sin(i / 11 * Math.PI * 2) * 0.18] });
    b.rotation.y = -i / 11 * Math.PI * 2 + 0.5;
  }

  // RAM: pivot at its back edge, so it pops up like a real latch
  add(guts, new THREE.BoxGeometry(1.05, 0.02, 0.06), std({ color: 0x0f1012, roughness: 0.6 }), 0.4, { pos: [0.75, 0.022, 0.33] });
  const ram = new THREE.Group();
  ram.position.set(0.75, 0.036, 0.33);
  guts.add(ram);
  const ramPcb = add(ram, new THREE.BoxGeometry(1.0, 0.012, 0.42), std({ color: 0x1f6b45, roughness: 0.55 }), 0.48, { pos: [0, 0, 0.23] });
  anchors.ram = ramPcb;
  add(ram, new THREE.BoxGeometry(0.96, 0.013, 0.03), std({ color: 0xd4a640, metalness: 1, roughness: 0.3 }), 0.48, { pos: [0, 0, 0.03] });
  const chipMat = std({ color: 0x111215, roughness: 0.45 });
  for (let i = 0; i < 4; i++) add(ram, new THREE.BoxGeometry(0.18, 0.01, 0.12), chipMat, 0.5, { pos: [-0.33 + i * 0.22, 0.011, 0.27] });

  // SSD (M.2). The group sits on the edge of the card at its slot, so the card can tip up there
  // and slide out along its own length, like a real one (see apply). Slid flat across the board,
  // it went through the port block next to it.
  add(guts, new THREE.BoxGeometry(0.06, 0.025, 0.24), std({ color: 0x0f1012, roughness: 0.6 }), 0.45, { pos: [0.17, 0.024, 0] });
  const ssd = new THREE.Group();
  ssd.position.set(SSD_SLOT.x, SSD_SLOT.y, 0);
  guts.add(ssd);
  add(ssd, new THREE.BoxGeometry(0.8, 0.01, 0.22), std({ color: 0x0d1424, roughness: 0.5 }), 0.5, { pos: [0.4, -0.0055, 0] });
  add(ssd, new THREE.BoxGeometry(0.5, 0.003, 0.18), std({ color: 0xf48c1b, roughness: 0.7 }), 0.5, { pos: [0.48, 0.001, 0], cast: false });
  add(ssd, new THREE.BoxGeometry(0.04, 0.011, 0.2), std({ color: 0xd4a640, metalness: 1, roughness: 0.3 }), 0.5, { pos: [0.02, -0.0055, 0] });
  // the label starts near the far end of the card: there it covers the bare end and not the sticker,
  // and it stays clear of the chapter list at the right edge of the window
  anchors.ssd = new THREE.Object3D();
  anchors.ssd.position.set(0.62, 0, 0);
  ssd.add(anchors.ssd);

  // small parts on the board
  const rand = mulberry32(7);
  const busy = [[-0.5, 0.0, 0.12, 0.58], [-1.33, -0.67, 0.12, 0.78], [0.2, 1.3, 0.28, 0.8], [0.12, 1.06, -0.15, 0.15], [1.2, 1.4, 0, 0.75]];
  const bits = [];
  while (bits.length < 46) {
    const x = -1.3 + rand() * 2.6, z = -0.24 + rand() * 1.15;
    if (busy.some(([a, b, c, d]) => x > a && x < b && z > c && z < d)) continue;
    bits.push([x, z, 0.03 + rand() * 0.08, 0.03 + rand() * 0.06]);
  }
  const bitMesh = add(guts, new THREE.BoxGeometry(1, 1, 1), std({ color: 0x17191c, roughness: 0.5 }), 0.42, { instanced: bits.length });
  bits.forEach(([x, z, w, d], i) => bitMesh.setMatrixAt(i, m4.compose(v3.set(x, 0.018, z), q0, s3.set(w, 0.012, d))));

  // copper traces that light up for the mainboard step
  const paths = [
    [[-0.04, 0.42], [0.12, 0.42], [0.12, 0.5], [0.25, 0.5]],
    [[-0.1, 0.18], [-0.1, 0.0], [0.15, 0.0]],
    [[-0.25, 0.13], [-0.25, -0.05], [0.0, -0.05], [0.0, -0.28]],
    [[-0.46, 0.4], [-0.66, 0.4]],
    [[1.05, 0.05], [1.2, 0.05], [1.2, 0.12], [1.27, 0.12]],
    [[-0.25, 0.58], [-0.25, 0.86], [0.6, 0.86], [1.2, 0.86], [1.2, 0.7]],
    [[-0.04, 0.3], [0.05, 0.3], [0.05, 0.2], [0.6, 0.2], [0.6, 0.15]]
  ];
  const segs = [];
  paths.forEach((p) => [-0.025, 0, 0.025].forEach((off) => {
    let dist = 0;
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      segs.push({ ax: ax + off, az: az + off, bx: bx + off, bz: bz + off, len, d0: dist });
      dist += len;
    }
  }));
  const traceMesh = add(guts, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.45, { instanced: segs.length, cast: false });
  const e3 = new THREE.Euler();
  segs.forEach((g, i) => {
    q0.setFromEuler(e3.set(0, -Math.atan2(g.bz - g.az, g.bx - g.ax), 0));
    traceMesh.setMatrixAt(i, m4.compose(v3.set((g.ax + g.bx) / 2, 0.0135, (g.az + g.bz) / 2), q0, s3.set(g.len + 0.012, 0.003, 0.012)));
  });
  q0.identity();
  const maxD = Math.max(...segs.map((g) => g.d0 + g.len));
  const dim = new THREE.Color(0x4a3424), lit = new THREE.Color(0xffb35c).multiplyScalar(2.2), c3 = new THREE.Color();
  ctx.updateTraces = (flow, time, animate) => {
    segs.forEach((g, i) => {
      let k = clamp(flow * (maxD + 0.4) * 1.0 - g.d0 * 1.0);
      if (animate && flow > 0.98) k *= 0.75 + 0.25 * Math.sin(time * 3 - g.d0 * 6);
      traceMesh.setColorAt(i, c3.copy(dim).lerp(lit, k));
    });
    traceMesh.instanceColor.needsUpdate = true;
  };
  ctx.updateTraces(0, 0, false);

  // diagnosis scan: a sheet of light that sweeps across the mainboard (PC only)
  let scan = null, scanMat = null, scanLineMat = null;
  if (!ctx.low) {
    scan = new THREE.Group();
    scanMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1.0, 0.62, 0.22).multiplyScalar(1.6) }, uPower: { value: 0 } },
      vertexShader: SCAN_VERT, fragmentShader: SCAN_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const sheet = new THREE.PlaneGeometry(1.3, 0.14);
    sheet.rotateY(Math.PI / 2);
    const sheetMesh = new THREE.Mesh(sheet, scanMat);
    sheetMesh.position.set(0, 0.082, 0.325);
    scanLineMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const lineMesh = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.002, 1.25), scanLineMat);
    lineMesh.position.set(0, 0.014, 0.325);
    scan.add(sheetMesh, lineMesh);
    addFx(guts, scan);
  }

  // mouse on the mat, front of the mouse toward -z
  const mouse = new THREE.Group();
  mouse.position.set(2.3, 0, 0.8);
  mouse.rotation.y = -0.3;
  scene.add(mouse);
  const graphite = std({ color: 0x1c1f25, roughness: 0.45, metalness: 0.1 });
  add(mouse, new THREE.CylinderGeometry(1, 1, 0.035, 40), graphite, 0.1, { pos: [0, 0.0175, 0] }).scale.set(0.3, 1, 0.5);
  add(mouse, new THREE.BoxGeometry(0.36, 0.012, 0.62), std({ color: 0x1f6b45, roughness: 0.55 }), 0.18, { pos: [0, 0.041, 0] });
  add(mouse, new THREE.BoxGeometry(0.08, 0.02, 0.08), chipMat, 0.2, { pos: [0, 0.057, 0.05] });
  add(mouse, new THREE.CylinderGeometry(0.055, 0.055, 0.04, 24), std({ color: 0x111216, roughness: 0.9 }), 0.12,
    { pos: [0, 0.1, -0.2], rot: [0, 0, Math.PI / 2] });
  function mouseSwitch(bodyColor) {
    const g = new THREE.Group();
    add(g, new THREE.BoxGeometry(0.075, 0.045, 0.11), std({ color: bodyColor, roughness: 0.5 }), 0.15, { pos: [0, 0.0225, 0] });
    add(g, new THREE.BoxGeometry(0.02, 0.012, 0.02), std({ color: 0xf2f2f2, roughness: 0.4 }), 0.15, { pos: [0, 0.051, 0] });
    mouse.add(g);
    return g;
  }
  mouseSwitch(0x101114).position.set(0.085, 0.047, -0.3);
  const oldSwitch = mouseSwitch(0x4a4844);
  const newSwitch = mouseSwitch(0x23408f);
  const switchSeat = new THREE.Object3D();
  switchSeat.position.set(-0.085, 0.08, -0.3);
  mouse.add(switchSeat);
  anchors.switch = switchSeat;
  const mouseShell = new THREE.Group();
  mouse.add(mouseShell);
  add(mouseShell, new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), graphite, 0.12).scale.set(0.3, 0.19, 0.5);

  // sparks while a switch is taken out or put in
  const SPARKS = 48;
  const sparkPos = new Float32Array(SPARKS * 3), sparkSeed = new Float32Array(SPARKS);
  const r3 = mulberry32(9);
  for (let i = 0; i < SPARKS; i++) sparkSeed[i] = r3();
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(sparkSeed, 1));
  const sparkMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.6, 0.2).multiplyScalar(ctx.low ? 1 : 3) }, uPower: { value: 0 }, uTime: { value: 0 }, uScale: { value: 500 } },
    vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const sparks = addFx(mouse, new THREE.Points(sparkGeo, sparkMat), { pos: [-0.085, 0.06, -0.3] });
  sparks.frustumCulled = false;

  // tools on the mat: screwdriver, thermal paste syringe, tweezers
  const steel = std({ color: 0xb9bec6, metalness: 1, roughness: 0.28 });
  const rubber = std({ color: 0x111215, roughness: 0.85 });
  const alongX = [0, 0, Math.PI / 2]; // a cylinder is built upright; this lays it along x, top end toward -x
  const driver = new THREE.Group();
  driver.position.set(2.6, 0.064, -0.5);
  driver.rotation.set(0, 2.2, -0.075, 'YXZ');
  scene.add(driver);
  add(driver, new THREE.CylinderGeometry(0.075, 0.068, 0.5, 24), std({ color: 0xe07a12, roughness: 0.42 }), 0.05, { pos: [-0.32, 0, 0], rot: alongX });
  [-0.46, -0.36, -0.26].forEach((x) => add(driver, new THREE.CylinderGeometry(0.077, 0.077, 0.03, 24), rubber, 0.05, { pos: [x, 0, 0], rot: alongX }));
  add(driver, new THREE.CylinderGeometry(0.04, 0.026, 0.08, 16), steel, 0.05, { pos: [-0.03, 0, 0], rot: alongX });
  add(driver, new THREE.CylinderGeometry(0.016, 0.016, 0.7, 12), steel, 0.05, { pos: [0.36, 0, 0], rot: alongX });
  add(driver, new THREE.CylinderGeometry(0.016, 0.004, 0.06, 12), steel, 0.05, { pos: [0.74, 0, 0], rot: alongX });

  const syringe = new THREE.Group();
  syringe.position.set(2.85, 0.05, -1.75);
  syringe.rotation.y = -0.5;
  scene.add(syringe);
  add(syringe, new THREE.CylinderGeometry(0.05, 0.05, 0.4, 20), std({ color: 0xd5d9e0, roughness: 0.25 }), 0.05, { rot: alongX });
  add(syringe, new THREE.CylinderGeometry(0.0512, 0.0512, 0.16, 20), std({ color: 0x3559c9, roughness: 0.5 }), 0.05, { pos: [0.03, 0, 0], rot: alongX });
  add(syringe, new THREE.CylinderGeometry(0.05, 0.012, 0.07, 20), rubber, 0.05, { pos: [0.235, 0, 0], rot: alongX });
  add(syringe, new THREE.CylinderGeometry(0.012, 0.008, 0.08, 12), rubber, 0.05, { pos: [0.31, 0, 0], rot: alongX });
  add(syringe, new THREE.CylinderGeometry(0.018, 0.018, 0.2, 12), rubber, 0.05, { pos: [-0.3, 0, 0], rot: alongX });
  add(syringe, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), rubber, 0.05, { pos: [-0.4, 0, 0], rot: alongX });

  const tweezers = new THREE.Group();
  tweezers.position.set(-2.5, 0.008, 1.45);
  tweezers.rotation.y = 0.5;
  scene.add(tweezers);
  [0.05, -0.05].forEach((a) => {
    const arm = new THREE.Group();
    arm.rotation.y = a;
    tweezers.add(arm);
    add(arm, new THREE.BoxGeometry(0.55, 0.012, 0.03), steel, 0.05, { pos: [0.275, 0, 0] });
  });

  const ringMat = new THREE.MeshBasicMaterial({ color: 0x4f7dff });
  addFx(mouse, new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 8, 72), ringMat), { pos: [0, 0.012, 0], rot: [Math.PI / 2, 0, 0] }).scale.set(0.303, 0.503, 0.4);
  addFx(scene, contact(1.1, 1.5), { pos: [2.3, 0.003, 0.8], rot: [-Math.PI / 2, -0.3, 0] }).rotation.order = 'YXZ';

  // light beam and dust under the lamp (PC only)
  let beam = null, dust = null;
  if (!ctx.low) {
    const LEN = 7.6;
    const cone = new THREE.ConeGeometry(LEN * Math.tan(0.5), LEN, 48, 1, true);
    cone.translate(0, -LEN / 2, 0);
    cone.rotateX(-Math.PI / 2);
    beam = addFx(scene, new THREE.Mesh(cone, new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xffc98f) }, uPower: { value: 0 }, uLen: { value: LEN } },
      vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    })));
    beam.frustumCulled = false;
    const N = 320, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    const r2 = mulberry32(5);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = -3.2 + r2() * 6.4; pos[i * 3 + 1] = 0.15 + r2() * 3.6; pos[i * 3 + 2] = -2.6 + r2() * 5.2;
      seed[i] = r2();
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    dust = addFx(scene, new THREE.Points(dg, new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffd9b0) }, uPower: { value: 0 }, uTime: { value: 0 }, uScale: { value: 500 },
        uLampPos: { value: new THREE.Vector3() }, uLampDir: { value: new THREE.Vector3(0, -1, 0) }
      },
      vertexShader: DUST_VERT, fragmentShader: DUST_FRAG,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    })));
    dust.frustumCulled = false;
  }

  /* Text cards (home page, wide screens; see "text cards" in mount). For each step with a card:
     pin: the point of the model that the card hangs on.
     focus: boxes that stay in view together with the card, each as [part, lowest corner, highest corner]
            in the space of that part.
     hides: the name bubble that the card stands in for. */
  const pin = (parent, x, y, z) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const DECK = [laptop, [-1.6, 0.05, -1.1], [1.6, 0.17, 1.1]];
  const LID = [lid, [-1.6, 0, 0], [1.6, 0.07, 2.1]];
  const MOUSE = [[mouse, [-0.3, 0, -0.5], [0.3, 0.2, 0.5]], [mouseShell, [-0.3, 0, -0.5], [0.3, 0.19, 0.5]]];
  ctx.cards = {
    lcd: { pin: pin(lid, 1.38, -0.002, 1.5), focus: [LID] }, // right edge of the screen
    keyboard: { pin: pin(laptop, 0.45, 0.171, 0.1), focus: [DECK] }, // below the keys, on the palm rest
    hinge: { pin: anchors.hinge, focus: [DECK, LID], hides: 'hinge' },
    ram: { pin: pin(ram, 0.48, 0.006, 0.23), focus: [[ram, [-0.5, -0.006, 0.02], [0.5, 0.02, 0.44]]], hides: 'ram' }, // right end of the module
    ssd: { pin: pin(ssd, 0.78, 0, 0), focus: [[ssd, [0, -0.011, -0.11], [0.8, 0.003, 0.11]]], hides: 'ssd' }, // far end of the card
    // right edge of the cooler plate; the fan and the cooler stay in view
    thermal: { pin: pin(guts, -0.08, 0.05, 0.35), focus: [[guts, [-1.31, 0, 0.14], [-0.07, 0.08, 0.76]]], hides: 'cpu' },
    paste: {
      pin: pin(guts, -0.18, 0.039, 0.35), // right edge of the paste
      focus: [[cooler, [-0.85, 0, -0.15], [0.18, 0.055, 0.35]], [guts, [-0.46, 0.012, 0.14], [-0.04, 0.04, 0.56]]],
      hides: 'paste'
    },
    board: { pin: pin(guts, 1.37, 0.012, -0.2), focus: [[guts, [-1.6, 0, -1.1], [1.6, 0.06, 1.1]]] }, // right edge of the board, above the ports
    mouse: { pin: anchors.switch, focus: MOUSE, hides: 'switch' },
    mousefix: { pin: anchors.switch, focus: MOUSE, hides: 'switch' }
  };

  Object.assign(ctx.parts, { screenMat, legendMat, glowMat, powerMat, ringMat, scan, scanMat, scanLineMat, sparkMat, laptopShadow, beam, dust, mouseShell, oldSwitch, newSwitch, pivot, laptop, lid, cover, screws, cooler, blades, ram, ssd, pasteMat, keyMesh, keys, keyState, deck });
}

/* ---------------- screen drawing ---------------- */
function drawScreen(ctx, mode, crack, site, kb, crackShape) {
  const { canvas } = ctx.screen;
  const g = canvas.getContext('2d');
  const k = canvas.width / 1024;
  g.setTransform(k, 0, 0, k, 0, 0);
  const W = 1024, H = 640;
  g.fillStyle = '#0b1226';
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  if (mode === 'keys') {
    g.fillStyle = '#f48c1b';
    g.font = `600 ${kb.last.length > 3 ? 120 : 220}px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(kb.last || '?', W / 2, H * 0.52);
    g.fillStyle = '#e9edf6';
    g.font = `500 40px ${FONT}`;
    g.fillText(site.t('kb.count', { n: kb.count, total: kb.total }), W / 2, H * 0.74);
    g.fillStyle = 'rgba(233,237,246,0.6)';
    g.font = `500 26px ${FONT}`;
    g.fillText('Esc', W / 2, H * 0.86);
  } else if (mode === 'visit') {
    g.fillStyle = '#e9edf6';
    g.font = `600 72px ${FONT}`;
    g.fillText('Logic Computer', 70, 150);
    g.fillStyle = '#f48c1b';
    g.fillRect(70, 182, 160, 8);
    const st = site.status();
    g.fillStyle = st.open ? '#ffd08a' : '#e9edf6';
    g.font = `500 34px ${FONT}`;
    wrap(g, st.text, 70, 270, W - 140, 46);
    g.fillStyle = 'rgba(233,237,246,0.75)';
    g.font = `500 30px ${FONT}`;
    g.fillText('Jl. Hayam Wuruk 29, Yogyakarta', 70, 470);
    g.fillText('0851-0364-1188 (WhatsApp)', 70, 520);
  } else {
    const bars = ['#c8c8c8', '#c8c800', '#00c8c8', '#00c800', '#c800c8', '#c80000', '#0000c8'];
    bars.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * W / 7, 0, W / 7 + 1, H * 0.6); });
    g.fillStyle = '#e9edf6';
    g.font = `600 64px ${FONT}`;
    g.fillText('Logic Computer', 60, H * 0.6 + 110);
    g.fillStyle = '#f48c1b';
    g.fillRect(60, H * 0.6 + 140, 120, 8);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `rgb(${i * 36},${i * 36},${i * 36})`;
      g.fillRect(W - 60 - (8 - i) * 44, H * 0.6 + 70, 44, 60);
    }
    if (crack > 0.01) drawCrack(g, W, H, crack, crackShape);
  }
  ctx.screen.tex.needsUpdate = true;
}

function wrap(g, text, x, y, maxW, lineH) {
  const words = String(text).split(' ');
  let line = '';
  for (const w of words) {
    const next = line ? line + ' ' + w : w;
    if (g.measureText(next).width > maxW && line) { g.fillText(line, x, y); y += lineH; line = w; } else line = next;
  }
  if (line) g.fillText(line, x, y);
}

function drawCrack(g, W, H, amount, c) {
  g.save();
  g.globalAlpha = amount;
  const grd = g.createRadialGradient(c.cx * W, c.cy * H, 4, c.cx * W, c.cy * H, W * 0.16);
  grd.addColorStop(0, 'rgba(0,0,0,0.95)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  [['#ff2bd6', 0.21], ['#2bff7a', 0.47], ['#ffffff', 0.83]].forEach(([col, x]) => { g.fillStyle = col; g.fillRect(x * W, 0, 3, H); });
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, col] of [[5, 'rgba(0,0,0,0.7)'], [1.6, 'rgba(255,255,255,0.9)']]) {
    g.lineWidth = w;
    g.strokeStyle = col;
    c.lines.forEach((pts) => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H)));
      g.stroke();
    });
    c.rings.forEach(([r, a0, a1]) => { g.beginPath(); g.ellipse(c.cx * W, c.cy * H, r * W, r * W * 0.9, 0, a0, a1); g.stroke(); });
  }
  g.restore();
}

/* ---------------- mount ---------------- */
export function mount(stage, site) {
  const mode = stage.dataset.mode === 'single' ? 'single' : 'story';
  const canvas = stage.querySelector('.stage__canvas');
  const lensEl = stage.querySelector('.stage__lens');
  const wipeEl = stage.querySelector('.stage__wipe');
  const reduce = site.reduceMotion;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const dpr = window.devicePixelRatio || 1;

  // phones draw 1 pixel per CSS pixel; edge smoothing (MSAA) is cheap on phone graphics chips and hides the jagged edges
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = touch ? 1 : Math.min(dpr, small ? 1.5 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !touch; // shadows double the drawing work; phones go without
  renderer.shadowMap.type = touch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const BG = new THREE.Color(0x07080b);
  const THERMAL_BG = new THREE.Color(0x05020f);
  scene.background = BG;
  scene.fog = new THREE.Fog(0x07080b, 10, 24);
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  const LAMP_POWER = touch ? 95 : 130;
  const lamp = new THREE.SpotLight(0xffd2a1, LAMP_POWER, 0, 0.5, 0.9, 2);
  lamp.position.set(-2.4, 5.6, 2.6);
  lamp.castShadow = !touch;
  lamp.shadow.mapSize.set(touch ? 512 : small ? 1024 : 2048, touch ? 512 : small ? 1024 : 2048);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.02;
  scene.add(lamp, lamp.target);
  // rim lights in the brand colours, from behind. Phones get one cheap light instead of two spots.
  const rims = [];
  if (touch) {
    const rim = new THREE.DirectionalLight(0x6d8cff, 1.5);
    rim.position.set(3, 2.5, -4);
    scene.add(rim);
    rims.push([rim, 1.5]);
  } else {
    const blue = new THREE.SpotLight(0x4f7dff, 70, 0, 0.6, 0.85, 2);
    blue.position.set(-4.2, 2.6, -5);
    const orange = new THREE.SpotLight(0xff8a2a, 55, 0, 0.6, 0.85, 2);
    orange.position.set(4.6, 2.2, -4.4);
    [blue, orange].forEach((l) => { l.target.position.set(0, 0.3, 0); scene.add(l, l.target); });
    rims.push([blue, 70], [orange, 55]);
  }
  scene.add(new THREE.HemisphereLight(0x8899cc, 0x120c08, 0.2));
  let screenLight = null; // added with the post-processing (PC only)
  let composer = null, bloom = null, sceneRT = null;

  const ctx = {
    scene, thermalList: [], anchors: {}, parts: {},
    hot: { uGain: { value: 1 }, uHot: { value: new THREE.Vector3() }, uHotAmt: { value: 0 }, uLinear: { value: 0 } },
    invalidate: () => { dirty = true; }
  };
  ctx.low = touch;
  buildScene(ctx);
  const P = ctx.parts;

  /* ---- timeline ---- */
  let beats = [];
  let seq;
  let anchorsY = [];
  if (mode === 'story') {
    beats = Array.from(document.querySelectorAll('[data-step]')).filter((el) => KF[el.dataset.step]);
    seq = beats.map((el, i) => ({ ...full(KF[el.dataset.step]), beat: i }));
    if (!seq.length) seq = [full(KF.hero)];
  } else {
    const pair = SINGLE[stage.dataset.service] || SINGLE.lcd;
    seq = pair.map(full);
  }
  let fTarget = 0, fShown = 0;
  let jump = null;
  const JUMP_MS = 1100;
  const jumpTo = {};
  const kbIndex = beats.findIndex((b) => b.dataset.step === 'keyboard');
  const hoverNone = window.matchMedia('(hover: none), (pointer: coarse)');
  let lensShown = false;
  const state = evaluate(seq, 0, {});

  function measure() {
    anchorsY = beats.map((el) => {
      const r = el.getBoundingClientRect();
      return r.top + window.scrollY + r.height / 2 - viewH / 2;
    });
  }
  function scrollF() {
    const y = window.scrollY;
    const a = anchorsY;
    if (!a.length || y <= a[0]) return 0;
    const n = a.length;
    if (y >= a[n - 1]) return n - 1;
    let i = 0;
    while (i < n - 2 && y >= a[i + 1]) i++;
    return i + smooth(0.18, 0.82, (y - a[i]) / Math.max(1, a[i + 1] - a[i]));
  }

  /* ---- sizes ---- */
  const wide = window.matchMedia('(min-width: 900px)'); // the same limit as in css/site.css
  let viewShift = null; // how far the picture is moved to the right now, in px (home page, wide screens)
  function setShift(px) {
    viewShift = px;
    camera.setViewOffset(size.w, size.h, -px, 0, size.w, size.h);
  }
  const size = { w: 1, h: 1 };
  let viewH = window.innerHeight;
  const PIXEL_BUDGET = 3.6e6; // drawn pixels on PC; large screens get a lower pixel ratio
  function sizeLook() {
    if (!composer) return;
    const pr = renderer.getPixelRatio();
    composer.setPixelRatio(pr);
    composer.setSize(size.w, size.h);
    sceneRT.setSize(Math.floor(size.w * pr), Math.floor(size.h * pr));
  }
  function resize() {
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
    // On phones the address bar slides in and out while scrolling and changes the height a little.
    // Resizing the drawing buffer on every one of those changes made the page lag, so small
    // height-only changes are ignored.
    if (touch && w === size.w && Math.abs(h - size.h) < size.h * 0.2) return;
    size.w = w; size.h = h;
    viewH = window.innerHeight;
    if (!touch) {
      const pr = Math.min(pixelRatio, Math.max(1, Math.sqrt(PIXEL_BUDGET / (w * h))));
      if (pr !== renderer.getPixelRatio()) renderer.setPixelRatio(pr);
    }
    renderer.setSize(w, h, false);
    sizeLook();
    camera.aspect = w / h;
    const portrait = h > w;
    // Wide screens: the picture is moved sideways, by the value "vx" of the step (see apply).
    // Narrow screens: the picture is moved up and the text sits below it.
    if (mode === 'story' && wide.matches) setShift(viewShift === null ? BASE.vx * w : viewShift);
    else if (mode === 'story') { viewShift = null; camera.setViewOffset(w, h, 0, h * (portrait ? 0.22 : 0.17), w, h); }
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (mode === 'story') { measure(); measureCards(); }
    dirty = true;
  }

  /* ---- input ---- */
  const pointer = { x: 0, y: 0, inside: false, overUI: false, nx: 0, ny: 0, touchUntil: 0 };
  let yaw = 0, pitch = 0, drag = null;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  }
  window.addEventListener('pointermove', (e) => {
    if (touch || e.pointerType === 'touch') return;
    const p = localPoint(e);
    pointer.overUI = !!(e.target.closest && e.target.closest('.panel, .bar, .rail, .svc__text, a, button, select'));
    pointer.x = p.x; pointer.y = p.y;
    pointer.inside = p.x >= 0 && p.y >= 0 && p.x <= p.w && p.y <= p.h;
    pointer.nx = (p.x / p.w) * 2 - 1;
    pointer.ny = (p.y / p.h) * 2 - 1;
    if (drag) {
      yaw -= (e.clientX - drag.x) * 0.3;
      pitch += (e.clientY - drag.y) * 0.2;
      pitch = clamp(pitch, -25, 25);
      drag.x = e.clientX; drag.y = e.clientY;
    }
    dirty = true;
  }, { passive: true });
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) { pointer.inside = false; dirty = true; } });

  canvas.addEventListener('pointerdown', (e) => {
    if (touch || e.pointerType === 'touch') return;
    const p = localPoint(e);
    if (e.pointerType === 'touch') {
      pointer.x = p.x; pointer.y = p.y; pointer.inside = true;
    }
    if (tester.active) {
      ndc.set((p.x / p.w) * 2 - 1, -(p.y / p.h) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObject(P.keyMesh)[0];
      if (hit && hit.instanceId != null) { tester.press(hit.instanceId, P.keys[hit.instanceId].label); return; }
    }
    drag = { x: e.clientX, y: e.clientY };
    stage.classList.add('stage--dragging');
    dirty = true;
  });
  const endDrag = () => { drag = null; stage.classList.remove('stage--dragging'); };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  /* ---- keyboard tester ---- */
  const kbRoot = document.querySelector('[data-kb]');
  const tester = {
    active: false, last: '', count: 0, total: P.keys.length,
    start() {
      this.active = true;
      if (kbRoot) {
        kbRoot.querySelector('[data-kb-start]').hidden = true;
        kbRoot.querySelector('[data-kb-live]').hidden = false;
        kbRoot.querySelector('[data-kb-stop]').focus();
      }
      this.render();
    },
    stop() {
      this.active = false;
      if (kbRoot) {
        kbRoot.querySelector('[data-kb-start]').hidden = false;
        kbRoot.querySelector('[data-kb-live]').hidden = true;
      }
      dirty = true; screenKey = '';
    },
    press(i, label) {
      P.keyState.pressed[i] = 1;
      P.keyState.tested.add(i);
      this.count = P.keyState.tested.size;
      this.last = label;
      setTimeout(() => { P.keyState.pressed[i] = 0; keysDirty = true; dirty = true; }, 140);
      keysDirty = true;
      this.render();
    },
    render() {
      const out = kbRoot && kbRoot.querySelector('[data-kb-count]');
      if (out) out.textContent = site.t('kb.count', { n: this.count, total: this.total });
      screenKey = '';
      dirty = true;
    }
  };
  if (kbRoot) {
    kbRoot.querySelector('[data-kb-start]').addEventListener('click', () => tester.start());
    kbRoot.querySelector('[data-kb-stop]').addEventListener('click', () => tester.stop());
  }
  window.addEventListener('keydown', (e) => {
    if (!tester.active) return;
    if (e.code === 'Escape') { e.preventDefault(); tester.stop(); if (kbRoot) kbRoot.querySelector('[data-kb-start]').focus(); return; }
    const i = P.keys.findIndex((k) => k.code === e.code);
    if (i < 0) return;
    e.preventDefault();
    const label = e.key && e.key.length === 1 ? e.key.toUpperCase() : P.keys[i].label;
    tester.press(i, e.key === ' ' ? 'Space' : label);
  });
  window.addEventListener('keyup', (e) => {
    if (!tester.active) return;
    const i = P.keys.findIndex((k) => k.code === e.code);
    if (i >= 0) { P.keyState.pressed[i] = 0; keysDirty = true; dirty = true; }
  });

  /* ---- single mode toggle ---- */
  stage.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fTarget = Number(btn.dataset.view);
      stage.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      dirty = true;
    });
  });

  /* ---- callouts ---- */
  const callouts = Array.from(stage.querySelectorAll('.callout')).map((el) => ({ el, name: el.dataset.anchor, obj: ctx.anchors[el.dataset.anchor] }));
  const wp = new THREE.Vector3();

  /* ---- text cards (home page, wide screens) ----
     On a wide screen the text of a service step sits in a card that hangs on the part it is about,
     where the name bubble was (ctx.cards in buildScene says where). For such a step the picture is
     moved sideways until the part and its card sit in the middle of the free width: solveCards works
     that out per step and stores it as the value "vx" of the step. Steps with their text at the left
     (top, "inside", location) keep the picture at the right. css/site.css ("text cards") turns the
     panels into cards while <html> has the class "cards"; phones, the light version and pages without
     JavaScript keep the text in the page. */
  const CARD_DX = 22, CARD_DY = -14; // from the pin to the top left corner of the card, as for a name bubble
  const cardAt = beats.map((el) => {
    const def = ctx.cards[el.dataset.step];
    const panel = el.querySelector('.panel');
    return def && panel && 'card' in el.dataset ? { el: panel, def, w: 304, h: 130, shown: '', pos: '' } : null;
  });
  // every card of the page must be known here; if one is not, all text stays where it is
  const cardsOk = mode === 'story' && cardAt.some(Boolean) &&
    document.querySelectorAll('[data-card]').length === cardAt.filter(Boolean).length;
  const hiddenBubbles = new Set(cardAt.filter(Boolean).map((c) => c.def.hides));
  const free = { left: 16, right: 0, top: 0, bottom: 0 }; // where a card may sit, in px of the window
  const railEl = document.querySelector('.rail'), barEl = document.querySelector('.bar');
  const corner = new THREE.Vector3();
  let cardsOn = false;
  let cardsDirty = true; // the window or a card changed its size: work out the places again
  let veilShown = '';
  function measureCards() {
    if (!cardsOk) return;
    // the chapter list at the right edge is not shown below 1100 px
    const rail = railEl && railEl.getClientRects().length ? railEl.getBoundingClientRect() : null;
    free.right = rail ? rail.left - 14 : size.w - 16;
    free.top = (barEl ? barEl.getBoundingClientRect().bottom : 0) + 8;
    free.bottom = viewH - 12;
    cardAt.forEach((c) => { if (c) { c.w = c.el.offsetWidth || c.w; c.h = c.el.offsetHeight || c.h; } });
    cardsDirty = true;
  }
  // The shift (px) that puts the part and the card of step i in the middle of the free width.
  // The model and the camera must stand in that step.
  function shiftFor(i) {
    const c = cardAt[i];
    const toX = (v) => (v.x * 0.5 + 0.5) * size.w - viewShift; // place on screen without the present shift
    c.def.pin.getWorldPosition(wp).project(camera);
    const pinX = toX(wp);
    let lo = pinX, hi = pinX + CARD_DX + c.w;
    for (const [part, a, b] of c.def.focus) {
      part.updateWorldMatrix(true, false);
      for (let n = 0; n < 8; n++) {
        corner.set(n & 1 ? b[0] : a[0], n & 2 ? b[1] : a[1], n & 4 ? b[2] : a[2]).applyMatrix4(part.matrixWorld).project(camera);
        if (corner.z > 1) continue; // behind the camera
        const x = toX(corner);
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
    }
    // Wider than the free width: the right edge, where the card is, stays in view. The 6 px keep the
    // card off the limit while the camera drifts a little.
    const want = hi - lo > free.right - free.left - 6 ? free.right - 6 - hi : (free.left + free.right - lo - hi) / 2;
    return clamp(want, -0.45 * size.w, 0.45 * size.w);
  }
  // Works out "vx" for every step: puts the model and the camera into the step, without drift and
  // without the visitor's turn, and measures. The next drawing puts both back where they belong.
  function solveCards() {
    cardsDirty = false;
    cardsOn = cardsOk && wide.matches;
    if (cardsOn && viewShift === null) setShift(BASE.vx * size.w);
    seq.forEach((st, i) => {
      if (!cardsOn || !cardAt[i]) { st.vx = BASE.vx; return; }
      pose(st);
      aim(st, st.az, st.el);
      st.vx = shiftFor(i) / size.w;
    });
  }
  function layoutCards(s) {
    if (mode !== 'story') return;
    const a = s.A.beat, b = s.B.beat; // the two steps that the model is between
    const share = (i) => (a === b ? (a === i ? 1 : 0) : (a === i ? 1 - s.t : 0) + (b === i ? s.t : 0));
    // the dark side behind the text at the left fades out while a card step shows
    const side = (i) => (cardsOn && cardAt[i] ? 0 : 1);
    const veil = (a === b ? side(a) : side(a) * (1 - s.t) + side(b) * s.t).toFixed(2);
    if (veil !== veilShown) { stage.style.setProperty('--veil', veil); veilShown = veil; }
    cardAt.forEach((c, i) => {
      if (!c) return;
      // A card shows only while the model is at its step or close to it. While the model moves
      // from one step to the next there is no card: text that flies along is hard to read.
      const op = cardsOn ? smooth(0.8, 0.97, share(i)) : 0;
      if (op < 0.01) {
        if (c.shown !== '0') { c.el.style.setProperty('--co', '0'); c.el.classList.remove('is-on'); c.shown = '0'; }
        return;
      }
      c.def.pin.getWorldPosition(wp).project(camera);
      const x0 = (wp.x * 0.5 + 0.5) * size.w + CARD_DX, y0 = (-wp.y * 0.5 + 0.5) * size.h + CARD_DY;
      // the whole card stays inside the free part of the window
      const x = Math.round(clamp(x0, free.left, Math.max(free.left, free.right - c.w)));
      const y = Math.round(clamp(y0, free.top, Math.max(free.top, free.bottom - c.h)));
      const opText = op.toFixed(2);
      if (c.shown !== opText) {
        c.el.style.setProperty('--co', opText);
        c.el.classList.toggle('is-on', op > 0.5);
        c.shown = opText;
      }
      const pos = x + ',' + y;
      if (c.pos !== pos) {
        c.el.style.setProperty('--cx', String(x));
        c.el.style.setProperty('--cy', String(y));
        // the line from the part to the card only fits while the card hangs at its pin
        c.el.classList.toggle('is-moved', Math.abs(x - x0) > 3 || Math.abs(y - y0) > 3);
        c.pos = pos;
      }
    });
  }
  if (cardsOk) {
    document.documentElement.classList.add('cards');
    const cardSizes = new ResizeObserver(() => { measureCards(); dirty = true; });
    cardAt.forEach((c) => { if (c) cardSizes.observe(c.el); });
    wide.addEventListener('change', () => { measureCards(); dirty = true; });
    // The Tab key can reach a link in a card that is not on screen. The page then goes to the step of
    // that card, so the visitor sees what has the focus.
    beats.forEach((el, i) => {
      if (!cardAt[i]) return;
      el.addEventListener('focusin', () => {
        if (cardsOn && Math.abs(fTarget - i) > 0.4) window.scrollTo({ top: anchorsY[i], behavior: 'instant' });
      });
    });
  }

  /* ---- screen redraw bookkeeping ---- */
  const crackShape = makeCrack();
  let screenKey = '';
  let keysDirty = true;
  function refreshScreen(s) {
    const m = tester.active ? 'keys' : s.screen;
    const crackQ = touch ? Math.round(s.crack * 10) / 10 : Math.round(s.crack * 50) / 50;
    const key = m + '|' + crackQ + '|' + site.lang() + '|' + tester.count + '|' + tester.last;
    if (key === screenKey) return;
    screenKey = key;
    drawScreen(ctx, m, crackQ, site, tester, crackShape);
  }
  document.addEventListener('logic:lang', () => { screenKey = ''; dirty = true; });
  document.addEventListener('logic:status', () => { screenKey = ''; dirty = true; });
  if (document.fonts && document.fonts.load) {
    document.fonts.load(`600 64px ${FONT}`).then(() => { ctx.drawMat(); screenKey = ''; dirty = true; if (mode === 'story') measure(); }).catch(() => {});
  }

  /* ---- apply state to the model ---- */
  const cam = new THREE.Vector3();
  const target = new THREE.Vector3();
  const lampAim = { x: 0, z: 0 };
  // Puts the moving parts where the state says. Only places and turns: no colours, no drawing.
  function pose(s) {
    P.lid.rotation.x = -s.lid * 112 * DEG;
    P.lid.rotation.z = s.bent * 4 * DEG;
    P.pivot.rotation.x = s.flip * Math.PI;
    P.pivot.position.y = 0.138 + 1.15 * Math.sin(Math.PI * s.flip);
    // screws: rise and spin, then travel to the numbered spots on the mat
    const k1 = clamp(s.screws / 0.4), k2 = smooth(0.4, 1, s.screws);
    P.screws.forEach((g) => {
      const rest = g.userData.rest, spot = g.userData.spot;
      const risenY = rest.y - 0.16 * ease(k1);
      g.position.set(lerp(rest.x, spot.x, k2), lerp(risenY, spot.y, k2) - 0.35 * Math.sin(Math.PI * k2), lerp(rest.z, spot.z, k2));
      g.rotation.y = ease(k1) * Math.PI * 8;
    });
    // bottom cover: lift, then set down behind the laptop
    const c = ease(s.cover);
    P.cover.position.set(0, 0.01 + 0.196 * c - 0.7 * Math.sin(Math.PI * c), 2.55 * c);
    // inside parts
    P.ram.rotation.x = -s.ram * 26 * DEG;
    P.ram.position.set(0.75, 0.036 + 0.45 * s.ramAway, 0.33 + 0.35 * s.ramAway);
    // SSD: the card tips up at its slot, then slides out along its own length
    const tip = SSD_TIP * smooth(0, 0.55, s.ssd), out = SSD_OUT * smooth(0.4, 1, s.ssd);
    P.ssd.rotation.z = tip;
    P.ssd.position.set(SSD_SLOT.x + out * Math.cos(tip), SSD_SLOT.y + out * Math.sin(tip), 0);
    P.cooler.position.y = 0.042 + 0.3 * ease(s.cooler);
    P.cooler.rotation.z = -0.25 * ease(s.cooler);
    // mouse: the top shell lifts off, the old switch goes to the mat, the new one goes in
    const mo = ease(s.mouseOpen);
    P.mouseShell.position.set(0.7 * mo, 0.035 + 0.3 * Math.sin(Math.PI * mo), 0);
    P.mouseShell.rotation.z = -0.5 * Math.sin(Math.PI * mo);
    const m1 = smooth(0, 0.5, s.mouseSw), m2 = smooth(0.5, 1, s.mouseSw);
    P.oldSwitch.position.set(lerp(-0.085, -0.55, m1), lerp(0.047, 0, m1) + 0.25 * Math.sin(Math.PI * m1), lerp(-0.3, -0.25, m1));
    P.newSwitch.position.set(lerp(-0.55, -0.085, m2), lerp(0, 0.047, m2) + 0.25 * Math.sin(Math.PI * m2), lerp(0.25, -0.3, m2));
  }
  // Points the camera at the target of the state, from the given direction (degrees). Returns the distance.
  function aim(s, azDeg, elDeg) {
    const fit = clamp(1.5 / camera.aspect, 1, 2.2);
    const r = s.r * fit;
    const az = azDeg * DEG, el = clamp(elDeg, 3, 85) * DEG;
    target.set(s.tx, s.ty, s.tz);
    cam.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(r).add(target);
    camera.position.copy(cam);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    return r;
  }
  function apply(s, time, dt) {
    const animate = !reduce.matches;
    pose(s);
    P.pasteMat.color.copy(PASTE_OLD).lerp(PASTE_NEW, s.paste);
    P.pasteMat.roughness = lerp(1, 0.3, s.paste);
    if (animate) P.blades.rotation.y += dt * (2 + 10 * s.heat) * (s.flip > 0.98 || s.lens > 0.5 ? 1 : 0);
    if (s.flow !== lastFlow || (animate && s.flow > 0.98)) { ctx.updateTraces(s.flow, time, animate); lastFlow = s.flow; }
    if (keysDirty || P.keyState.missing !== s.missing) {
      ctx.updateKeys(s.missing);
      P.keyState.missing = s.missing;
      keysDirty = false;
    }
    refreshScreen(s);

    // camera
    const drift = animate && !touch && !drag ? 1 : 0;
    const r = aim(s, s.az + yaw + drift * Math.sin(time * 0.23) * 1.4, s.el + pitch + drift * Math.sin(time * 0.17) * 0.5);
    if (mode === 'story' && wide.matches) {
      const px = s.vx * size.w;
      if (viewShift === null || Math.abs(px - viewShift) > 0.05) setShift(px);
    }
    scene.fog.near = r + 3;
    scene.fog.far = r + 16;

    // lamp follows the pointer a little
    const ax = pointer.inside ? pointer.nx : 0, az2 = pointer.inside ? pointer.ny : 0;
    const k = animate ? 1 - Math.exp(-dt * 3) : 1;
    lampAim.x += (ax - lampAim.x) * k;
    lampAim.z += (az2 - lampAim.z) * k;
    lamp.position.set(-2.4 + lampAim.x * 1.8, 5.6, 2.6 + lampAim.z * 1.2);
    lamp.target.position.set(s.tx * 0.5, 0, s.tz * 0.5);

    // lights come on at first load: the lamp flickers, then the rim lights fade in
    const it = animate ? (performance.now() - introStart) / 1000 : 9;
    const flick = it < 0.25 ? 0 : it < 0.33 ? 0.7 : it < 0.42 ? 0.05 : it < 0.5 ? 0.9 : it < 0.58 ? 0.25 : clamp(0.6 + (it - 0.58) * 1.2);
    lamp.intensity = LAMP_POWER * flick;
    const rimK = smooth(0.7, 1.9, it);
    rims.forEach(([l, power]) => { l.intensity = power * rimK; });
    scene.environmentIntensity = 0.12 + 0.43 * rimK;
    if (P.beam) {
      P.beam.position.copy(lamp.position);
      P.beam.lookAt(lamp.target.position);
      P.beam.material.uniforms.uPower.value = 0.085 * flick;
      const du = P.dust.material.uniforms;
      du.uTime.value = time;
      du.uPower.value = 0.8 * flick;
      du.uScale.value = size.h * renderer.getPixelRatio();
      du.uLampPos.value.copy(lamp.position);
      du.uLampDir.value.copy(lamp.target.position).sub(lamp.position).normalize();
    }
    // sparks while the old switch leaves and while the new one is seated
    const sw = s.mouseSw;
    const su = P.sparkMat.uniforms;
    su.uPower.value = animate ? Math.max(clamp(1 - Math.abs(sw - 0.07) / 0.07), clamp(1 - Math.abs(sw - 0.9) / 0.1)) : 0;
    su.uTime.value = time;
    su.uScale.value = size.h * renderer.getPixelRatio();
    // diagnosis scan across the mainboard
    if (P.scan) {
      const w = animate && s.flip > 0.98 ? s.flow : 0;
      P.scan.position.x = 1.36 * Math.sin(time * 0.8);
      P.scanMat.uniforms.uPower.value = 0.5 * w;
      P.scanLineMat.color.setRGB(1.0, 0.62, 0.22).multiplyScalar(w * (composer ? 3 : 1));
    }
    // the screen and the keyboard switch on as the lid opens
    const on = smooth(0.5, 0.95, s.lid) * (1 - s.flip);
    const boost = composer ? 1.55 : 1;
    P.screenMat.color.setScalar(0.03 + on * boost);
    P.legendMat.color.setRGB(0.8, 0.88, 1).multiplyScalar(on * (composer ? 1.7 : 1));
    P.glowMat.color.setScalar(on * (composer ? 0.9 : 0.6));
    if (screenLight) screenLight.intensity = on * 3.2;
    P.powerMat.color.setRGB(0.75, 0.82, 1).multiplyScalar(rimK * (composer ? 2.2 : 1));
    P.ringMat.color.setRGB(0.1, 0.24, 1).multiplyScalar(rimK * (1 - s.mouseOpen) * (composer ? 2.6 : 1));
    const hideMissing = s.missing > 0.5;
    if (hideMissing !== legendsHidden) { legendsHidden = hideMissing; ctx.drawLegends(hideMissing); }
    P.laptopShadow.material.opacity = 0.85 * (1 - clamp(Math.sin(Math.PI * s.flip) * 1.4));

    // thermal
    ctx.anchors.cpu.getWorldPosition(ctx.hot.uHot.value);
    ctx.hot.uHotAmt.value = 0.95 * s.heat;
    ctx.hot.uGain.value = 0.35 + 0.65 * s.heat;

    // x-ray lens
    const pr = renderer.getPixelRatio();
    const lensOn = s.lens > 0.5 && pointer.inside && !drag && !hoverNone.matches && !pointer.overUI;
    lensShown = lensOn;
    const radius = (size.w < 700 ? 90 : 130);
    lensUniform.value.set(pointer.x * pr, (size.h - pointer.y) * pr, lensOn ? radius * pr * smooth(0.5, 1, s.lens) : 0);
    if (lensEl) {
      lensEl.hidden = !lensOn;
      if (lensOn) {
        lensEl.style.setProperty('--r', radius + 'px');
        lensEl.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
      }
    }
    if (wipeEl) {
      const show = s.thermal > 0.005 && s.thermal < 0.995;
      wipeEl.hidden = !show;
      if (show) wipeEl.style.transform = `translateX(${s.thermal * size.w}px)`;
    }

    layoutCards(s);

    // callouts (a bubble whose part has a text card stays hidden: the card carries the name)
    callouts.forEach((co) => {
      const w = co.obj && !(cardsOn && hiddenBubbles.has(co.name)) ? calloutWeight(s, co.name) : 0;
      if (w < 0.05) {
        if (co.shown !== '0') { co.el.style.opacity = '0'; co.shown = '0'; }
        return;
      }
      co.obj.getWorldPosition(wp);
      wp.project(camera);
      const x = Math.round((wp.x * 0.5 + 0.5) * size.w), y = Math.round((-wp.y * 0.5 + 0.5) * size.h);
      const op = smooth(0.3, 1, w).toFixed(2);
      if (co.shown !== op) { co.el.style.opacity = op; co.shown = op; }
      const tr = `translate(${x}px, ${y}px)`;
      if (co.pos !== tr) { co.el.style.transform = tr; co.pos = tr; }
    });
  }

  function swap(useThermal) {
    for (const item of ctx.thermalList) item.mesh.material = useThermal ? item.thermal : item.normal;
  }
  function thermalLook(on, linear) {
    scene.background = on ? THERMAL_BG : BG;
    swap(on);
    ctx.hot.uLinear.value = linear ? 1 : 0;
    for (const o of ctx.fx) o.visible = !on;
  }
  // Draws the scene into `target` (null = straight to the screen). The thermal view
  // is a second drawing limited to the left part of the picture.
  function drawTo(target, s) {
    const th = s.thermal;
    const bind = () => renderer.setRenderTarget(target);
    if (target) target.scissorTest = false;
    bind();
    if (th <= 0.005) {
      renderer.render(scene, camera);
    } else if (th >= 0.995) {
      thermalLook(true, !!target);
      renderer.render(scene, camera);
      thermalLook(false, false);
    } else {
      renderer.render(scene, camera);
      thermalLook(true, !!target);
      renderer.shadowMap.autoUpdate = false;
      if (target) {
        target.scissor.set(0, 0, Math.round(target.width * th), target.height);
        target.scissorTest = true;
        bind();
      } else {
        renderer.setScissorTest(true);
        renderer.setScissor(0, 0, Math.round(size.w * th), size.h);
      }
      renderer.render(scene, camera);
      if (target) { target.scissorTest = false; bind(); } else renderer.setScissorTest(false);
      renderer.shadowMap.autoUpdate = true;
      thermalLook(false, false);
    }
  }
  function draw(s) {
    if (composer) composer.render();
    else drawTo(null, s);
  }

  /* Post-processing and the screen light load after the first picture, on PC only.
     If they fail to load, the scene simply stays as it is. */
  function loadLook() {
    const base = 'three/addons/';
    Promise.all([
      import(base + 'postprocessing/EffectComposer.js'),
      import(base + 'postprocessing/Pass.js'),
      import(base + 'postprocessing/UnrealBloomPass.js'),
      import(base + 'postprocessing/ShaderPass.js'),
      import(base + 'postprocessing/OutputPass.js'),
      import(base + 'lights/RectAreaLightUniformsLib.js')
    ]).then(([ec, pass, ub, sp, op, ral]) => {
      const pr = renderer.getPixelRatio();
      // The scene is drawn into its own buffer with edge smoothing (MSAA) and a wide brightness
      // range, then copied into the chain: bloom, colour grade, tone mapping.
      sceneRT = new THREE.WebGLRenderTarget(Math.floor(size.w * pr), Math.floor(size.h * pr), { type: THREE.HalfFloatType, samples: 4 });
      const copy = new pass.FullScreenQuad(new THREE.MeshBasicMaterial({ map: sceneRT.texture, depthTest: false, depthWrite: false }));
      class StagePass extends pass.Pass {
        constructor() { super(); this.needsSwap = false; }
        render(r, writeBuffer, readBuffer) {
          drawTo(sceneRT, state);
          r.setRenderTarget(readBuffer);
          copy.render(r);
        }
      }
      const c = new ec.EffectComposer(renderer);
      c.addPass(new StagePass());
      bloom = new ub.UnrealBloomPass(new THREE.Vector2(size.w, size.h), 0.42, 0.75, 0.92);
      c.addPass(bloom);
      c.addPass(new sp.ShaderPass(GRADE_SHADER));
      c.addPass(new op.OutputPass());
      ral.RectAreaLightUniformsLib.init();
      screenLight = new THREE.RectAreaLight(0x9db4ff, 0, 2.86, 1.79);
      screenLight.position.set(0, -0.01, 1.05);
      screenLight.rotation.x = -Math.PI / 2;
      P.lid.add(screenLight);
      composer = c;
      sizeLook();
      dirty = true;
    }).catch((err) => { console.warn('Post-processing not loaded', err); });
  }

  /* ---- loop ---- */
  let dirty = true;
  let lastFlow = -1;
  let legendsHidden = false;
  let introStart = performance.now();
  let lastDraw = 0;
  let running = false;
  let visible = true;
  let last = performance.now();
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (site.isLite && site.isLite()) return; // light version: the 3D view is hidden
    if (dbg) showSpeed(now);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const time = now / 1000;
    if (cardsDirty && mode === 'story') { solveCards(); dirty = true; }
    const prevTarget = fTarget;
    if (mode === 'story') fTarget = scrollF();
    const before = fShown;
    // A link click, Home/End or the scrollbar can move the page by several steps at once.
    // Then the model goes straight to the new step instead of playing every step in between.
    if (mode === 'story' && !reduce.matches && Math.abs(fTarget - prevTarget) > 1.2) {
      jump = { from: snapshot(state), t0: now };
    }
    if (jump) {
      const u = clamp((now - jump.t0) / JUMP_MS);
      evaluate(seq, fTarget, jumpTo);
      evaluate([jump.from, snapshot(jumpTo)], ease(u), state);
      fShown = fTarget;
      dirty = true;
      if (u >= 1) jump = null;
    } else {
      if (reduce.matches) fShown = mode === 'story' ? Math.round(fTarget) : fTarget;
      else fShown += (fTarget - fShown) * (1 - Math.exp(-dt * (mode === 'story' ? 5 : 3)));
      if (Math.abs(fTarget - fShown) < 1e-4) fShown = fTarget;
      evaluate(seq, fShown, state);
    }
    if (mode === 'story' && !drag && (yaw !== 0 || pitch !== 0)) {
      const k = reduce.matches ? 1 : 1 - Math.exp(-dt * 2);
      yaw -= yaw * k; pitch -= pitch * k;
      if (Math.abs(yaw) < 0.01 && Math.abs(pitch) < 0.01) { yaw = 0; pitch = 0; }
      dirty = true;
    }
    // the tester only listens while the keyboard is on screen
    if (tester.active && mode === 'story' && Math.round(fShown) !== kbIndex) tester.stop();
    const intro = !reduce.matches && now - introStart < 2200;
    const busy = !reduce.matches && !touch && (lensShown || (state.flip > 0.98 && (state.flow > 0.98 || state.heat > 0.5)));
    const ambient = !reduce.matches && !touch; // dust in the beam, slow camera drift
    const moving = dirty || busy || intro || before !== fShown;
    const wanted = moving || ambient;
    if (wanted && (touch || !moving) && now - lastDraw < 31) {
      if (moving) dirty = true; // draw on a later frame
    } else if (wanted) {
      const drawDt = Math.min(0.1, (now - lastDraw) / 1000);
      lastDraw = now;
      const t0 = performance.now();
      apply(state, time, drawDt);
      draw(state);
      if (dbg) { dbg.cost += performance.now() - t0; dbg.draws++; }
      dirty = false;
      watchSpeed(dt);
    } else {
      slowFrames = 0; countedFrames = 0;
    }
  }
  // Speed readout for testing on a phone: open the page with ?fps in the address.
  let dbg = null;
  if (new URLSearchParams(location.search).has('fps')) {
    const el = document.createElement('pre');
    el.style.cssText = 'position:fixed;left:8px;top:64px;z-index:9;margin:0;padding:6px 8px;font:12px/1.4 monospace;' +
      'background:rgba(0,0,0,.8);color:#ffd08a;pointer-events:none;white-space:pre';
    document.body.append(el);
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
    dbg = { el, gpu, frames: 0, draws: 0, cost: 0, t0: performance.now() };
  }
  function showSpeed(now) {
    dbg.frames++;
    if (now - dbg.t0 < 1000) return;
    const sec = (now - dbg.t0) / 1000;
    dbg.el.textContent = `${Math.round(dbg.frames / sec)} frames/s, ${Math.round(dbg.draws / sec)} drawings/s\n` +
      `${dbg.draws ? (dbg.cost / dbg.draws).toFixed(1) : '-'} ms per drawing (CPU)\n` +
      `${renderer.info.render.calls} draw calls, ${size.w}x${size.h} at ${renderer.getPixelRatio().toFixed(2)}x\n` +
      `shadows ${lamp.castShadow ? 'on' : 'off'}, bloom ${composer ? (bloom.enabled ? 'on' : 'off') : 'not loaded'}, ${dbg.gpu}`;
    dbg.frames = 0; dbg.draws = 0; dbg.cost = 0; dbg.t0 = now;
  }
  // If frames take longer than 1/40 s on average, render fewer pixels, then drop the bloom, then the shadows.
  let slowFrames = 0, countedFrames = 0;
  function watchSpeed(dt) {
    countedFrames++;
    if (dt > 1 / 40) slowFrames++;
    if (countedFrames < 45) return;
    if (slowFrames > 30) {
      if (renderer.getPixelRatio() > 1) {
        pixelRatio = Math.max(1, renderer.getPixelRatio() - 0.25);
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(size.w, size.h, false);
        sizeLook();
      } else if (bloom && bloom.enabled) {
        bloom.enabled = false;
      } else if (lamp.castShadow) {
        lamp.castShadow = false;
      }
    }
    slowFrames = 0; countedFrames = 0;
  }
  function setRunning(on) {
    if (on === running) return;
    running = on;
    if (on) { last = performance.now(); dirty = true; requestAnimationFrame(frame); }
  }
  document.addEventListener('visibilitychange', () => setRunning(!document.hidden && visible));
  if (mode === 'single' && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      setRunning(!document.hidden && visible);
    }).observe(stage);
  }
  new ResizeObserver(resize).observe(stage);
  if (mode === 'story') new ResizeObserver(() => { measure(); dirty = true; }).observe(document.body);
  window.addEventListener('scroll', () => { dirty = true; }, { passive: true });
  reduce.addEventListener('change', () => { dirty = true; });
  // The loading screen of the home page (js/site.js) has just opened: play the "lights on" opening
  // again from its start, so the visitor sees all of it.
  document.addEventListener('logic:reveal', () => { introStart = performance.now(); dirty = true; });

  resize();
  if (mode === 'story') { measure(); fTarget = scrollF(); fShown = fTarget; solveCards(); }
  // draw once now, so the light version knows the full version is ready
  evaluate(seq, fShown, state);
  apply(state, performance.now() / 1000, 0);
  draw(state);
  setRunning(!document.hidden);
  stage.classList.add('stage--ready');
  document.dispatchEvent(new CustomEvent('logic:ready'));
  introStart = performance.now();
  if (!touch) loadLook();
}
