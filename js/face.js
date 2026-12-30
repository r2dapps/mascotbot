// The screen face: eyes and a mouth drawn by a shader on the visor mesh.
// The picture is projected along the mesh's Z axis, so no special UVs are needed.
import * as THREE from 'three';

const base = { eyeW: 1, eyeH: 1, upper: 0, lower: 0, slant: 0, smile: 0.35, mouthW: 1, mouthOpen: 0, gx: 0, gy: 0, wink: 0, heart: 0, closed: 0 };

export const EXPRESSIONS = {
  neutral: { ...base },
  happy: { ...base, lower: 0.5, smile: 1, mouthW: 1.15, eyeW: 1.05 },
  excited: { ...base, lower: 0.42, smile: 1.2, mouthW: 1.2, eyeW: 1.12, eyeH: 1.1, mouthOpen: 0.45 },
  sad: { ...base, upper: 0.22, slant: -0.55, smile: -0.9, mouthW: 0.8, eyeH: 0.9, gy: -0.35 },
  angry: { ...base, upper: 0.2, slant: 0.75, smile: -0.6, mouthW: 0.8, eyeH: 0.88 },
  surprised: { ...base, eyeW: 1.1, eyeH: 1.22, smile: 0, mouthW: 0.5, mouthOpen: 0.7 },
  sleepy: { ...base, upper: 0.62, smile: 0.1, mouthW: 0.75 },
  thinking: { ...base, upper: 0.18, eyeH: 0.92, smile: 0, mouthW: 0.55, gx: 0.55, gy: 0.6 },
  wink: { ...base, wink: 1, smile: 1, mouthW: 1.1, lower: 0.2 },
  love: { ...base, heart: 1, eyeW: 1.25, eyeH: 1.05, smile: 1.1, mouthW: 1.05 },
  asleep: { ...base, closed: 1, smile: 0.2, mouthW: 0.6 },
};

const vertexShader = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalMatrix * normal;
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uScreen;
  uniform vec3 uEyeColor;
  uniform vec3 uMouthColor;
  uniform float uBrightness;
  uniform float uGlow;
  uniform float uScanlines;
  uniform vec4 uRect;      // centre xy, unused, 1 / half height
  uniform vec4 uEyeA;      // eye on the -x side: centre xy, half size zw
  uniform vec4 uEyeB;      // eye on the +x side
  uniform vec4 uLidA;      // upper, lower, slant, roundness
  uniform vec4 uLidB;
  uniform vec4 uMouth;     // centre xy, half size zw
  uniform vec4 uMouthFx;   // smile, thickness, style, unused
  uniform float uHeart;
  uniform float uTime;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vView;

  float sdRoundBox(vec2 q, vec2 h, float r) {
    vec2 d = abs(q) - (h - r);
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
  }

  float dot2(vec2 v) { return dot(v, v); }

  float sdHeart(vec2 p) {
    p.x = abs(p.x);
    if (p.y + p.x > 1.0) return sqrt(dot2(p - vec2(0.25, 0.75))) - sqrt(2.0) / 4.0;
    return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
  }

  float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }

  float eyeDist(vec2 p, vec4 e, vec4 lid, float side) {
    vec2 q = p - e.xy;
    vec2 h = max(e.zw, vec2(1e-4));
    float r = min(h.x, h.y) * clamp(lid.w, 0.0, 1.0);
    float d = sdRoundBox(q, h, r);

    float nx = q.x / h.x;
    float top = h.y - lid.x * 2.0 * h.y + lid.z * side * q.x;
    float bot = -h.y + lid.y * 2.0 * h.y * (1.0 - 0.55 * nx * nx);
    d = max(d, q.y - top);
    d = max(d, bot - q.y);

    float s = 2.3 * h.y;
    float dh = sdHeart(vec2(q.x, q.y + h.y * 1.05) / s) * s;
    return mix(d, dh, uHeart);
  }

  float mouthDist(vec2 p) {
    vec2 q = p - uMouth.xy;
    float w = max(uMouth.z, 1e-4);
    float h = max(uMouth.w, 1e-4);
    float nx = q.x / w;
    q.y -= uMouthFx.x * (nx * nx - 0.35) * w * 0.55;

    if (uMouthFx.z < 0.5) return sdRoundBox(q, vec2(w, h), min(w, h));

    // Equalizer bars.
    const float N = 9.0;
    float fx = (nx * 0.5 + 0.5) * N;
    float idx = clamp(floor(fx), 0.0, N - 1.0);
    float cell = q.x - ((idx + 0.5) / N * 2.0 - 1.0) * w;
    float env = 1.0 - 0.6 * pow(abs((idx + 0.5) / N * 2.0 - 1.0), 2.0);
    float tt = uTime * 14.0;
    float n = mix(hash11(idx + floor(tt) * 17.0), hash11(idx + (floor(tt) + 1.0) * 17.0), fract(tt));
    float bh = max(uMouthFx.y, h * env * (0.35 + 0.65 * n));
    vec2 e = vec2(abs(cell) - (w / N) * 0.62, abs(q.y) - bh);
    return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
  }

  void main() {
    vec2 p = (vPos.xy - uRect.xy) * uRect.w;
    float aa = length(fwidth(p)) * 0.75 + 1e-4;

    float de = min(eyeDist(p, uEyeA, uLidA, -1.0), eyeDist(p, uEyeB, uLidB, 1.0));
    float dm = mouthDist(p);

    float eye = 1.0 - smoothstep(-aa, aa, de);
    float mouth = 1.0 - smoothstep(-aa, aa, dm);
    float eyeGlow = exp(-max(de, 0.0) * 9.0) * uGlow * 0.45;
    float mouthGlow = exp(-max(dm, 0.0) * 16.0) * uGlow * 0.35;

    vec3 lit = uEyeColor * (eye + eyeGlow * (1.0 - eye)) + uMouthColor * (mouth + mouthGlow * (1.0 - mouth));
    float scan = 1.0 - uScanlines * 0.45 * (0.5 + 0.5 * sin(p.y * 46.0 * 3.14159));
    lit *= scan * uBrightness;

    vec3 col = uScreen + lit;
    float ndv = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
    col += pow(1.0 - ndv, 3.0) * 0.09;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const lerp = (a, b, t) => a + (b - a) * t;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const rand = (a, b) => a + Math.random() * (b - a);

export class Face {
  constructor(geometry) {
    geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    const cx = (bb.min.x + bb.max.x) / 2;
    const cy = (bb.min.y + bb.max.y) / 2;
    const halfH = (bb.max.y - bb.min.y) / 2;

    this.layout = {
      eyeSpacing: 0.62, eyeY: 0.16, eyeSize: [0.2, 0.33], roundness: 0.8,
      mouth: [0, -0.5], mouthWidth: 0.26, mouthOpenHeight: 0.2, line: 0.03, gazeTravel: [0.16, 0.1],
    };
    this.mouthStyle = 0;

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uScreen: { value: new THREE.Color(0.012, 0.014, 0.022) },
        uEyeColor: { value: new THREE.Color(1, 0.52, 0.08) },
        uMouthColor: { value: new THREE.Color(1, 0.52, 0.08) },
        uBrightness: { value: 1.5 },
        uGlow: { value: 0.7 },
        uScanlines: { value: 0.3 },
        uRect: { value: new THREE.Vector4(cx, cy, 0, 1 / halfH) },
        uEyeA: { value: new THREE.Vector4() },
        uEyeB: { value: new THREE.Vector4() },
        uLidA: { value: new THREE.Vector4() },
        uLidB: { value: new THREE.Vector4() },
        uMouth: { value: new THREE.Vector4() },
        uMouthFx: { value: new THREE.Vector4() },
        uHeart: { value: 0 },
        uTime: { value: 0 },
      },
      // Sits a hair in front of the head shell so the two never flicker.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.defaultExpression = 'neutral';
    this.expression = 'neutral';
    this.pose = { ...EXPRESSIONS.neutral };
    this.target = { ...EXPRESSIONS.neutral };
    this.revertAt = 0;
    this.time = 0;

    this.blinkAmount = 0;
    this.blinkT = -1;
    this.blinkQueue = 0;
    this.nextBlink = rand(1.5, 4);

    this.dart = { x: 0, y: 0, tx: 0, ty: 0, next: 1 };
    this.gaze = { x: 0, y: 0 };
  }

  setColor(hex) {
    this.material.uniforms.uEyeColor.value.set(hex);
    this.material.uniforms.uMouthColor.value.set(hex);
  }

  setExpression(name, hold = 0) {
    if (!EXPRESSIONS[name]) return;
    this.expression = name;
    this.target = { ...EXPRESSIONS[name] };
    this.revertAt = hold > 0 ? this.time + hold : 0;
  }

  blink(times = 1) {
    this.blinkQueue = Math.max(0, times - 1);
    this.blinkT = 0;
  }

  // gaze: where the eyes point, -1..1. mouth: { open, width, active } from the lip sync.
  update(dt, gaze, mouth) {
    this.time += dt;
    const L = this.layout;
    const u = this.material.uniforms;
    u.uTime.value = this.time;

    if (this.revertAt && this.time >= this.revertAt) this.setExpression(this.defaultExpression);

    const k = damp(9, dt);
    for (const key in this.pose) this.pose[key] = lerp(this.pose[key], this.target[key], k);
    const P = this.pose;

    // Blink.
    if (this.blinkT < 0 && this.time >= this.nextBlink) {
      this.blinkT = 0;
      if (this.blinkQueue === 0 && Math.random() < 0.18) this.blinkQueue = 1;
    }
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const n = this.blinkT / 0.14;
      const s = (x) => x * x * (3 - 2 * x);
      this.blinkAmount = n < 0.4 ? s(n / 0.4) : 1 - s(Math.min(1, (n - 0.4) / 0.6));
      if (n >= 1) {
        this.blinkAmount = 0;
        this.blinkT = -1;
        if (this.blinkQueue > 0) {
          this.blinkQueue--;
          this.nextBlink = this.time + 0.07;
        } else {
          this.nextBlink = this.time + rand(2.2, 6);
        }
      }
    }

    // Small quick eye movements.
    const D = this.dart;
    if (this.time >= D.next) {
      const still = Math.random() < 0.45;
      D.tx = still ? 0 : rand(-0.22, 0.22);
      D.ty = still ? 0 : rand(-0.14, 0.14);
      D.next = this.time + rand(0.5, 2.4);
    }
    const dk = damp(28, dt);
    D.x = lerp(D.x, D.tx, dk);
    D.y = lerp(D.y, D.ty, dk);

    let gx = P.gx + D.x + (gaze ? gaze.x : 0);
    let gy = P.gy + D.y + (gaze ? gaze.y : 0);
    const gl = Math.hypot(gx, gy);
    if (gl > 1) { gx /= gl; gy /= gl; }
    const gk = damp(20, dt);
    this.gaze.x = lerp(this.gaze.x, gx, gk);
    this.gaze.y = lerp(this.gaze.y, gy, gk);

    const sx = this.gaze.x * L.gazeTravel[0];
    const sy = this.gaze.y * L.gazeTravel[1];
    const hw = L.eyeSize[0] * P.eyeW;
    const hh = L.eyeSize[1] * P.eyeH;
    const shut = L.line * 0.9;

    // Eye A is on the -x side, which is the bot's own right eye. Winks close the other one.
    const blinkA = Math.max(this.blinkAmount, P.closed);
    const blinkB = Math.max(this.blinkAmount, P.wink, P.closed);
    u.uEyeA.value.set(-L.eyeSpacing + sx, L.eyeY + sy, hw, lerp(hh, shut, blinkA));
    u.uEyeB.value.set(L.eyeSpacing + sx, L.eyeY + sy, hw, lerp(hh, shut, blinkB));
    u.uLidA.value.set(P.upper * (1 - blinkA), P.lower * (1 - blinkA), P.slant * (1 - blinkA), L.roundness);
    u.uLidB.value.set(P.upper * (1 - blinkB), P.lower * (1 - blinkB), P.slant * (1 - blinkB), L.roundness);
    u.uHeart.value = P.heart * (1 - Math.max(blinkA, blinkB));

    let open = P.mouthOpen;
    let width = 0.5;
    if (mouth && mouth.active) {
      open = lerp(open * 0.35, 1, mouth.open);
      width = mouth.width;
    }
    let mw = L.mouthWidth * P.mouthW * lerp(0.55, 1.45, width);
    let mh = Math.max(L.line, open * L.mouthOpenHeight);
    if (this.mouthStyle === 1) {
      mw = L.mouthWidth * 1.35;
      mh = Math.max(L.line, open * L.mouthOpenHeight * 1.5);
    }
    const smile = P.smile * lerp(1, 0.45, Math.min(1, open));
    u.uMouth.value.set(L.mouth[0] + sx * 0.45, L.mouth[1] + sy * 0.45, mw, mh);
    u.uMouthFx.value.set(smile, L.line, this.mouthStyle, 0);
  }
}
