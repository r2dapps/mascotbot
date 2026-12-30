// The 3D mascot: loads the model, then animates everything procedurally.
// There are no animation clips. The body hovers, leans and looks around, and the arms ride on springs.
// A second character, the safety worker, can stand in for the robot; it shares the movement, touch and powers.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Face } from './face.js';
import { Worker, MODEL_HEIGHT } from './worker.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// Cheap smooth wobble in -1..1, different for each seed.
const wobble = (t, seed) => 0.55 * Math.sin(t * 1.31 + seed * 12.9) + 0.45 * Math.sin(t * 0.73 + seed * 4.1 + 1.7);

export const GESTURES = {
  wave: 2.4, nod: 1.1, shake: 1.2, celebrate: 2.2, think: 2.8, present: 2.4, point: 2.2, spin: 1.1, shrug: 1.5, dance: 3.6,
};

const PART_NAMES = {
  SM_Head: 'head', SM_Face: 'face', SM_back: 'back', SM_FireExhaust_01: 'exhaust', SM_LeftHand: 'armL', SM_RightHand: 'armR',
};

// Ball joints either side of the body that the arms hinge on (metres, model space).
const SHOULDER_X = 0.115;

function decode(base64, Type) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Type(bytes.buffer);
}

class Spring {
  constructor() { this.x = 0; this.v = 0; }
  step(target, k, d, dt) {
    this.v += (k * (target - this.x) - d * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

export class Bot {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.05, 30);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(1.4, 2.2, 2.6);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffb070, 1.1);
    rim.position.set(-2, 0.6, -2);
    this.scene.add(rim);
    this.thrusterLight = new THREE.PointLight(0xff7a1a, 0, 1.2, 2);
    this.scene.add(this.thrusterLight);

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.scene.add(this.root);

    this.home = new THREE.Vector3(0, 0, 0);
    this.pos = new THREE.Vector3(0, -0.9, 0);   // flies up into view on load
    this.vel = new THREE.Vector3();
    this.target = this.home.clone();
    this.dragging = false;
    this.bounds = { x: 0.5, y: 0.3 };

    this.time = Math.random() * 50;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.roll = 0;
    this.pitch = 0;
    this.talk = 0;
    this.thrust = 0.6;
    this.gaze = { x: 0, y: 0 };
    this.mouth = { open: 0, width: 0.5, active: false };
    this.asleep = false;
    this.sleepBlend = 0;

    this.pointer = { active: false, until: 0, world: new THREE.Vector3() };
    this.glance = { yaw: 0, pitch: 0, until: 0 };

    this.springs = { lSwing: new Spring(), lFlap: new Spring(), lReach: new Spring(), rSwing: new Spring(), rFlap: new Spring(), rReach: new Spring() };
    this.gesture = null;

    this.raycaster = new THREE.Raycaster();
    this.pickables = [];
    this.ready = false;

    this.character = 'bot';
    this.worker = null;
    this.workerHeight = 0.66;
    this.edge = { x: 1, y: 1 };       // half the visible width and height at the bot's depth
    this.camDist = 2;
    this.move = null;                 // a power in progress: hero landing or fly-across
    this.flyYaw = 0;
    this.flyPitch = 0;
    this.jet = 0;                     // the worker's boot jets, 0 to 1
    this.boostT = 0;
    this.ringT = 9;
    this.onPower = null;              // told about 'whoosh' and 'slam' so the page can add sound and shake
  }

  // The face of whichever character is showing.
  get face() { return this.character === 'worker' && this.worker ? this.worker.face : this.botFace; }

  get isWorker() { return this.character === 'worker' && !!this.worker; }

  async load(base = 'assets/') {
    const data = await (await fetch(base + 'mascot.json')).json();
    const loader = new THREE.TextureLoader();
    const texture = (file) => {
      const t = loader.load(base + file);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };

    const materials = {
      head: new THREE.MeshStandardMaterial({ map: texture('head.png'), roughness: 0.28, metalness: 0.05 }),
      hands: new THREE.MeshStandardMaterial({ map: texture('hands.png'), roughness: 0.36, metalness: 0.1 }),
      back: new THREE.MeshStandardMaterial({ map: texture('back.png'), roughness: 0.4, metalness: 0.25 }),
    };

    this.armL = new THREE.Group();
    this.armR = new THREE.Group();
    this.armL.position.set(SHOULDER_X, 0, 0);
    this.armR.position.set(-SHOULDER_X, 0, 0);
    this.body.add(this.armL, this.armR);

    for (const part of data.parts) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(decode(part.position, Float32Array), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(decode(part.normal, Float32Array), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(decode(part.uv, Float32Array), 2));
      geo.setIndex(new THREE.BufferAttribute(decode(part.index, Uint16Array), 1));

      const name = PART_NAMES[part.name] || 'body';
      let material = materials.hands;
      if (name === 'head') material = materials.head;
      else if (name === 'back') material = materials.back;
      else if (name === 'face') {
        this.botFace = new Face(geo);
        material = this.botFace.material;
      }

      const mesh = new THREE.Mesh(geo, material);
      mesh.userData.part = name;
      this.pickables.push(mesh);

      if (name === 'armL') { mesh.position.x = -SHOULDER_X; this.armL.add(mesh); }
      else if (name === 'armR') { mesh.position.x = SHOULDER_X; this.armR.add(mesh); }
      else this.body.add(mesh);
    }

    this.buildFlames();
    this.buildShadow();
    this.ready = true;
  }

  buildFlames() {
    const segments = 14, rings = 4;
    const pos = [], uv = [], idx = [];
    for (let r = 0; r <= rings; r++) {
      const v = r / rings;
      let radius = Math.sin((1 - v) * Math.PI * 0.5) * lerp(1, 0.85, v) * (1 - v * v * 0.15);
      if (r === rings) radius = 0;
      for (let s = 0; s <= segments; s++) {
        const a = (s / segments) * Math.PI * 2;
        pos.push(Math.cos(a) * radius, Math.sin(a) * radius, v);
        uv.push(s / segments, v);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segments; s++) {
        const a = r * (segments + 1) + s, b = a + segments + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);

    this.flameMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(1, 0.42, 0.05) }, uCore: { value: new THREE.Color(1, 0.93, 0.75) } },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.xy += sin(uTime * 31.0 + p.z * 40.0) * 0.06 * uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform vec3 uCore;
        varying vec2 vUv;
        void main() {
          float fade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.25);
          float flick = 0.85 + 0.15 * sin(uTime * 47.0 + vUv.y * 9.0);
          vec3 col = mix(uColor, uCore, fade * fade * 0.55);
          gl_FragColor = vec4(col * fade * flick * 1.7, 1.0);
          #include <colorspace_fragment>
        }`,
    });

    // Nozzle centres and facing, measured on the exhaust mesh.
    const nozzles = [
      { p: [0.077, -0.119, -0.062], d: [0.44, -0.82, -0.365] },
      { p: [-0.077, -0.119, -0.062], d: [-0.44, -0.82, -0.365] },
    ];
    this.flames = nozzles.map((n) => {
      const m = new THREE.Mesh(geo, this.flameMaterial);
      m.position.fromArray(n.p);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3().fromArray(n.d).normalize());
      this.body.add(m);
      return m;
    });
    this.flameGeo = geo;
  }

  // Swaps the character on stage. The worker's model is only downloaded the first time it is chosen.
  async setCharacter(name, base = 'assets/') {
    if (name === 'worker' && !this.worker) {
      const worker = new Worker();
      await worker.load(base + 'worker.glb');
      // Jets under the boots, lit while flying.
      worker.jets = [0.1, -0.1].map((x) => {
        const m = new THREE.Mesh(this.flameGeo, this.flameMaterial);
        m.position.set(x, -MODEL_HEIGHT / 2 + 0.03, -0.03);
        m.rotation.x = Math.PI / 2;
        m.visible = false;
        worker.group.add(m);
        return m;
      });
      worker.group.visible = false;
      this.root.add(worker.group);
      this.worker = worker;
    }
    this.character = name === 'worker' ? 'worker' : 'bot';
    this.body.visible = this.character === 'bot';
    if (this.worker) this.worker.group.visible = this.character === 'worker';
    this.move = null;
    this.gesture = null;
    this.place();
  }

  // Brings the character in from above with a hard landing.
  dropIn() {
    if (!this.ready) return;
    this.gesture = null;
    this.pos.set(this.home.x, this.edge.y + 0.6, 0);
    this.vel.set(0, 0, 0);
    this.move = { name: 'landing', t: 0.95, from: this.pos.clone(), stage: 1 };
  }

  // Where the character rests: the robot hovers mid-stage, the worker stands on the floor.
  place() {
    if (this.isWorker) {
      const room = this.edge.y - 0.03 - this.groundY;
      const scale = Math.min(0.6, room / MODEL_HEIGHT);
      this.worker.group.scale.setScalar(scale);
      this.workerHeight = scale * MODEL_HEIGHT;
      this.home.set(0, this.groundY + this.workerHeight / 2, 0);
    } else {
      this.home.set(0, 0, 0);
    }
    if (!this.dragging) this.target.copy(this.home);
  }

  buildShadow() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const map = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({ map, color: 0xff8228, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);

    // A plain dark shadow for the character that stands on the floor.
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.visible = false;
    this.scene.add(this.blob);

    // Shock ring thrown out by a hard landing.
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 56),
      new THREE.MeshBasicMaterial({ color: 0xff8228, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);
  }

  resize(width, height) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;

    // Keep the bot at a comfortable size whatever the shape of the stage.
    const tan = Math.tan((this.camera.fov / 2) * DEG);
    const halfNeeded = 0.44;
    const dist = aspect >= 1 ? halfNeeded / tan : halfNeeded / (tan * Math.max(aspect, 0.45));
    this.camera.position.set(0, 0.02, dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();

    const halfH = dist * tan;
    this.bounds.y = Math.max(0.05, halfH - 0.24);
    this.bounds.x = Math.max(0.05, halfH * aspect - 0.24);
    // The floor sits just above the row of reaction buttons, so feet and the glow are never hidden behind it.
    const clear = Math.min(0.3, 84 / height) * 2 * halfH;
    this.groundY = Math.max(-Math.min(0.42, halfH - 0.04), -halfH + clear);
    this.edge.x = halfH * aspect;
    this.edge.y = halfH;
    this.camDist = dist;
    this.place();

    // Where the floor meets the back of the scene, as a fraction of the stage height, for the backdrop to line up with.
    const far = new THREE.Vector3(0, this.groundY, -2.2).project(this.camera);
    this.horizon = (1 - far.y) / 2;
    this.onResize?.();
  }

  // ------------------------------------------------------------ Pointer help

  ndc(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  }

  // Which part of the bot is under a screen point, if any.
  pick(clientX, clientY) {
    if (!this.ready) return null;
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    if (this.isWorker) {
      const hit = this.raycaster.intersectObjects(this.worker.pickables, false)[0];
      if (!hit) return null;
      const local = this.root.worldToLocal(hit.point.clone());
      const h = this.workerHeight, y = local.y / h;
      let part = 'body';
      if (y > 0.08) part = y < 0.27 && Math.abs(local.x) < 0.14 * h && local.z > 0 ? 'face' : 'head';
      else if (Math.abs(local.x) > 0.16 * h) part = local.x > 0 ? 'armL' : 'armR';
      return { part, local, pet: part === 'head' && y > 0.28 };
    }
    const hit = this.raycaster.intersectObjects(this.pickables, false)[0];
    if (!hit) return null;
    const local = this.root.worldToLocal(hit.point.clone());
    const part = hit.object.userData.part;
    return { part, local, pet: part === 'head' && local.y > 0.07 };
  }

  // The point under the pointer on a plane facing the camera at depth z.
  worldAt(clientX, clientY, z = 0) {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const ray = this.raycaster.ray;
    const t = (z - ray.origin.z) / ray.direction.z;
    return ray.origin.clone().addScaledVector(ray.direction, t);
  }

  // Where the top of the bot is on the page, for floating emotes.
  screenPosition(yOffset = this.isWorker ? this.workerHeight / 2 : 0.24) {
    const v = this.pos.clone();
    v.y += yOffset;
    v.project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  pointerLook(clientX, clientY, seconds = 3.5) {
    this.pointer.world.copy(this.worldAt(clientX, clientY, 0.9));
    this.pointer.active = true;
    this.pointer.until = this.time + seconds;
  }

  startDrag(clientX, clientY) {
    this.move = null;
    this.dragging = true;
    this.grab = this.worldAt(clientX, clientY, 0).sub(this.pos);
  }

  dragTo(clientX, clientY) {
    if (!this.dragging) return;
    const p = this.worldAt(clientX, clientY, 0).sub(this.grab);
    this.target.set(clamp(p.x, -this.bounds.x, this.bounds.x), clamp(p.y, -this.bounds.y, this.bounds.y), 0);
  }

  // Lets go. Returns how fast the bot was moving, in metres per second.
  endDrag() {
    this.dragging = false;
    this.target.copy(this.home);
    return this.vel.length();
  }

  // ------------------------------------------------------------------ Actions

  setExpression(name, hold = 0) { this.face?.setExpression(name, hold); }

  // Colour of the thruster flames, the light they throw and the glow on the floor.
  setFlameColor(hex) {
    const c = new THREE.Color(hex);
    this.flameMaterial.uniforms.uColor.value.copy(c);
    this.flameMaterial.uniforms.uCore.value.copy(c).lerp(new THREE.Color(1, 1, 1), 0.75);
    this.thrusterLight.color.copy(c);
    this.shadow.material.color.copy(c);
    this.ring.material.color.copy(c);
  }

  play(name, mirror = false) {
    if (!GESTURES[name]) return;
    this.gesture = { name, t: 0, duration: GESTURES[name], mirror };
  }

  get isGesturing() { return !!this.gesture || !!this.move; }

  hop(strength = 1) { this.vel.y += (this.isWorker ? 2.1 : 1.5) * strength; }

  boost() {
    this.thrust = 1.6;
    this.boostT = 0.55;
    this.vel.y += this.isWorker ? 3.2 : 1.1;
  }

  // Powers: 'landing' shoots up out of sight and slams back down; 'flyby' flies across the screen and returns.
  power(name) {
    if (!this.ready || this.move || this.dragging || (name !== 'landing' && name !== 'flyby')) return false;
    this.gesture = null;
    this.move = { name, t: 0, from: this.pos.clone(), stage: -1 };
    return true;
  }

  // Moves the character along the path of the power in progress. Returns how it should hold itself, or null.
  stepPower(dt) {
    const M = this.move;
    if (!M) return null;
    M.t += dt;
    const t = M.t, E = this.edge, H = this.home, P = this.pos;
    const prev = P.clone();
    const seg = (a, b) => clamp((t - a) / (b - a), 0, 1);
    // How far to the side is out of sight at a given depth.
    const out = (z) => (E.x * (this.camDist - z)) / this.camDist + 0.5;
    const top = E.y + 0.6;
    let pose = 'fly', yaw = 0, pitch = 0, jet = 1, stage = 0, done = false;

    if (M.name === 'landing') {
      const landY = this.isWorker ? H.y : this.groundY + 0.3;
      if (t < 0.6) {
        const u = seg(0, 0.6);
        P.set(lerp(M.from.x, H.x, u), lerp(M.from.y, top, u * u), 0);
      } else if (t < 0.95) {
        stage = 1;
        P.set(H.x, top, 0);
      } else if (t < 1.2) {
        stage = 2; pose = 'fall'; jet = 0;
        const u = seg(0.95, 1.2);
        P.set(H.x, lerp(top, landY, u * u), 0);
      } else if (t < 2.3) {
        stage = 3; pose = 'land'; jet = 0;
        P.set(H.x, landY, 0);
      } else done = true;
    } else {
      const far = -1.3, near = 0.4;
      if (t < 0.75) {
        const u = seg(0, 0.75);
        P.set(lerp(M.from.x, out(0), u * u), M.from.y + Math.sin(u * Math.PI * 0.5) * 0.22, 0);
        yaw = 90; pitch = 80 * smooth(u * 2.2);
      } else if (t < 1.95) {
        stage = 1; yaw = -90; pitch = 82;
        const u = seg(0.75, 1.95);
        P.set(lerp(out(far), -out(far), u), -E.y * 0.05 + Math.sin(u * Math.PI) * 0.12, far);
      } else if (t < 2.95) {
        stage = 2; yaw = 90; pitch = 82;
        const u = seg(1.95, 2.95);
        P.set(lerp(-out(near), out(near), u), E.y * 0.3 - Math.sin(u * Math.PI) * 0.08, near);
      } else if (t < 4.05) {
        stage = 3;
        const u = seg(2.95, 4.05), e = 1 - (1 - u) * (1 - u);
        P.set(lerp(-out(0), H.x, e), lerp(H.y + 0.3, H.y, smooth(u)), 0);
        const settle = 1 - smooth((u - 0.5) / 0.5);
        yaw = 90 * settle; pitch = 80 * settle; jet = settle;
        if (u > 0.92) pose = null;
      } else done = true;
    }

    if (done) {
      this.move = null;
      this.vel.set(0, 0, 0);
      return null;
    }
    if (stage !== M.stage) {
      M.stage = stage;
      if (M.name === 'landing' && stage === 3) {
        this.ringT = 0;
        this.ring.position.set(P.x, this.groundY + 0.004, 0);
        this.onPower?.('slam');
      } else if (M.name === 'flyby' || stage === 0) {
        this.onPower?.('whoosh');
      }
    }
    if (dt > 0) this.vel.copy(P).sub(prev).divideScalar(dt).clampLength(0, 3);
    return { pose, yaw, pitch, jet };
  }

  glanceAt(yawDeg, pitchDeg, seconds = 1.2) {
    this.glance = { yaw: yawDeg, pitch: pitchDeg, until: this.time + seconds };
  }

  setAsleep(value) { this.asleep = value; }

  // ------------------------------------------------------------------- Update

  update(dt) {
    if (!this.ready) return;
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    const t = this.time;
    const S = this.springs;

    this.sleepBlend = lerp(this.sleepBlend, this.asleep ? 1 : 0, damp(3, dt));
    const awake = 1 - this.sleepBlend;

    const isWorker = this.isWorker;
    const power = this.stepPower(dt);
    let airborne = false;
    if (!power) {
      // Float towards the target on a soft spring, so the bot overshoots a touch and settles.
      const k = this.dragging ? 150 : 46;
      const c = this.dragging ? 19 : 9.5;
      const goal = this.target.clone();
      if (!isWorker) goal.y -= this.sleepBlend * 0.05;
      this.vel.addScaledVector(goal.sub(this.pos), k * dt).multiplyScalar(Math.max(0, 1 - c * dt));
      this.pos.addScaledVector(this.vel, dt);
      if (isWorker) {
        // The worker stands on the floor: no sinking through it, and no bounce.
        if (this.pos.y <= this.home.y) { this.pos.y = this.home.y; this.vel.y = Math.max(0, this.vel.y); }
        airborne = this.dragging || this.pos.y > this.home.y + 0.015;
      }
    }
    this.flyYaw = lerp(this.flyYaw, power ? power.yaw : 0, damp(10, dt));
    this.flyPitch = lerp(this.flyPitch, power ? power.pitch : 0, damp(10, dt));
    this.boostT = Math.max(0, this.boostT - dt);

    const still = isWorker || power ? 0 : 1;
    const bob = (Math.sin(t * 0.42 * Math.PI * 2) * 0.02 * lerp(0.5, 1, awake) + wobble(t * 0.5, 1) * 0.008) * still;
    this.root.position.set(this.pos.x + wobble(t * 0.4, 2) * 0.007 * still, this.pos.y + bob, this.pos.z);

    // Lean into movement.
    const lk = damp(7, dt);
    this.roll = lerp(this.roll, power ? 0 : clamp(-this.vel.x * 20, -30, 30), lk);
    this.pitch = lerp(this.pitch, power ? 0 : clamp(-this.vel.y * 9, -18, 18), lk);

    // Look: at the pointer while it is around, otherwise at the viewer.
    if (this.pointer.active && t > this.pointer.until) this.pointer.active = false;
    const lookAt = this.pointer.active ? this.pointer.world : this.camera.position;
    const dx = lookAt.x - this.pos.x, dy = lookAt.y - this.pos.y, dz = Math.max(0.2, lookAt.z - this.pos.z);
    let wantYaw = Math.atan2(dx, dz) / DEG;
    let wantPitch = -Math.atan2(dy, Math.hypot(dx, dz)) / DEG;
    if (t < this.glance.until) { wantYaw += this.glance.yaw; wantPitch -= this.glance.pitch; }
    wantYaw *= awake;
    wantPitch = wantPitch * awake + this.sleepBlend * 14;

    const lookK = damp(6, dt);
    this.lookYaw = lerp(this.lookYaw, clamp(wantYaw, -34, 34), lookK);
    this.lookPitch = lerp(this.lookPitch, clamp(wantPitch, -22, 22), lookK);
    // The eyes cover whatever the head has not turned yet.
    this.gaze.x = clamp((wantYaw - this.lookYaw) / 32, -1, 1) * awake;
    this.gaze.y = clamp(-(wantPitch - this.lookPitch) / 32, -1, 1) * awake;

    // Talking moves the body and arms.
    const energy = this.mouth.active ? this.mouth.open : 0;
    this.talk = lerp(this.talk, energy, damp(energy > this.talk ? 14 : 5, dt));
    const talk = this.talk;

    const sway = 2.2 * lerp(0.35, 1, awake);
    let ex = this.pitch + this.lookPitch + wobble(t * 0.37, 3) * sway - talk * 3.5 + Math.sin(t * 6.1) * talk * 1.6;
    let ey = this.lookYaw + wobble(t * 0.29, 4) * sway + Math.sin(t * 2.3) * talk * 3;
    let ez = this.roll + wobble(t * 0.33, 5) * sway + Math.sin(t * 3.1 + 1.3) * talk * 2.2;
    let by = talk * 0.006;
    let bx = 0;

    // Arms: idle drift, drag from movement, talking.
    const speed = this.vel.length();
    const lift = clamp(-this.vel.y * 26, 0, 50) + clamp(speed * 7, 0, 22);
    const side = clamp(this.vel.x * 14, -26, 26);
    const idle = 4 * lerp(0.3, 1, awake);
    const lTalk = 0.5 + 0.5 * wobble(t * 1.7, 6), rTalk = 0.5 + 0.5 * wobble(t * 1.5, 7);

    let lSwing = Math.sin(t * 0.9) * idle + talk * (3 + 8 * lTalk);
    let rSwing = Math.sin(t * 0.9 + 2.1) * idle + talk * (3 + 8 * rTalk);
    let lFlap = idle * 0.6 + Math.sin(t * 0.7 + 0.6) * idle * 0.5 + lift + Math.max(0, -side) + talk * (8 + 20 * lTalk);
    let rFlap = idle * 0.6 + Math.sin(t * 0.7 + 3.4) * idle * 0.5 + lift + Math.max(0, side) + talk * (8 + 20 * rTalk);
    let lReach = talk * 22 * lTalk;
    let rReach = talk * 22 * rTalk;

    // Gesture on top.
    let spin = 0;
    let gestureName = null, gestureTime = 0;
    if (this.gesture) {
      const G = this.gesture;
      G.t += dt;
      if (G.t >= G.duration) {
        this.gesture = null;
      } else {
        let p = gesturePose(G.name, G.t, G.duration);
        if (G.mirror) p = mirrorPose(p);
        gestureName = G.name; gestureTime = G.t;
        const w = p.w;
        lSwing = lerp(lSwing, p.lSwing, w); rSwing = lerp(rSwing, p.rSwing, w);
        lFlap = lerp(lFlap, p.lFlap, w); rFlap = lerp(rFlap, p.rFlap, w);
        lReach = lerp(lReach, p.lReach, w); rReach = lerp(rReach, p.rReach, w);
        ex += p.ex * w; ey = ey * (1 - 0.4 * w) + p.ey * w; ez += p.ez * w;
        by += p.by * w; bx += p.bx * w;
        spin = p.spin;
      }
    }

    const K = 70, Dm = 9;
    S.lSwing.step(lSwing, K, Dm, dt); S.rSwing.step(rSwing, K, Dm, dt);
    S.lFlap.step(lFlap, K, Dm, dt); S.rFlap.step(rFlap, K, Dm, dt);
    S.lReach.step(lReach, K, Dm, dt); S.rReach.step(rReach, K, Dm, dt);

    // In flight the robot turns to face where it is going; after a slam it throws its arms out.
    ex += this.flyPitch * 0.62;
    ey += this.flyYaw * 0.72;
    if (power && power.pose === 'land') { by -= 0.03; ex += 12; }

    if (isWorker) {
      const W = this.worker;
      W.group.rotation.set(this.flyPitch * DEG, (this.flyYaw + this.lookYaw * 0.3 * (power ? 0 : 1) + spin) * DEG, (airborne ? this.roll * 0.6 : 0) * DEG, 'YXZ');
      W.update(dt, {
        power: power ? power.pose : null, airborne, velX: this.vel.x, asleep: this.asleep, talk,
        gesture: gestureName, gestureTime, lookYaw: this.lookYaw * 0.7, lookPitch: this.lookPitch, mouth: this.mouth,
      });
      this.jet = lerp(this.jet, power ? power.jet : (this.boostT > 0 ? 1 : 0), damp(12, dt));
      W.jets.forEach((f, i) => {
        const n = 1 + wobble(t * 23, 8 + i) * 0.25;
        f.visible = this.jet > 0.02;
        f.scale.set(0.07 * (1.4 - 0.4 * n), 0.07 * (1.4 - 0.4 * n), 0.55 * this.jet * n);
      });
    }

    this.body.position.set(bx, by, 0);
    this.body.rotation.set(ex * DEG, (ey + spin) * DEG, ez * DEG, 'YXZ');
    // Swing is around X, opening outward around Z, reaching forward around Y; the last two mirror per side.
    this.armL.rotation.set(-clamp(S.lSwing.x, -60, 20) * DEG, -S.lReach.x * DEG, clamp(S.lFlap.x, 0, 130) * DEG, 'YXZ');
    this.armR.rotation.set(-clamp(S.rSwing.x, -60, 20) * DEG, S.rReach.x * DEG, -clamp(S.rFlap.x, 0, 130) * DEG, 'YXZ');

    // Thrusters work harder when climbing or accelerating.
    let want = clamp(0.8 * lerp(0.45, 1, awake) + clamp(speed / 2.5, 0, 0.5) + clamp(this.vel.y * 0.5, -0.25, 0.5), 0.15, 1.6);
    if (power) want = power.jet ? 1.7 : 0.5;
    this.thrust = lerp(this.thrust, want, damp(power ? 12 : 5, dt));
    this.flameMaterial.uniforms.uTime.value = t;
    this.flames.forEach((f, i) => {
      const n = 1 + wobble(t * 23, 8 + i) * 0.25;
      const wide = 0.024 * (1.5 - 0.5 * n) * (0.8 + 0.25 * this.thrust);
      f.scale.set(wide, wide, 0.26 * this.thrust * n);
    });
    this.thrusterLight.position.set(this.root.position.x, this.root.position.y - 0.24, this.root.position.z - 0.05);
    this.thrusterLight.intensity = isWorker ? 1.6 * this.jet : 0.9 * this.thrust;

    // Glow on the floor, tighter and brighter the lower the bot hovers.
    const height = clamp(this.root.position.y - this.groundY, 0.05, 1.2);
    const size = 0.5 + height * 0.5;
    this.shadow.position.set(this.root.position.x, this.groundY, this.root.position.z);
    this.shadow.scale.set(size, size, 1);
    this.shadow.material.opacity = clamp(0.75 - height * 0.5, 0.12, 0.7) * (isWorker ? this.jet : 0.6 + 0.4 * this.thrust);
    this.shadow.visible = this.root.position.z > -0.5;

    // The worker's own shadow on the floor, fainter the higher it is.
    const feet = clamp(this.root.position.y - this.workerHeight / 2 - this.groundY, 0, 2);
    this.blob.visible = isWorker && this.root.position.z > -0.5;
    this.blob.position.set(this.root.position.x, this.groundY + 0.002, this.root.position.z);
    this.blob.scale.set(0.46 + feet * 0.3, 0.3 + feet * 0.2, 1);
    this.blob.material.opacity = clamp(0.55 - feet * 0.7, 0, 0.55);

    this.ringT += dt;
    const ringLife = 0.7;
    this.ring.visible = this.ringT < ringLife;
    if (this.ring.visible) {
      const u = this.ringT / ringLife, size = 0.12 + (1 - (1 - u) * (1 - u)) * 0.9;
      this.ring.scale.set(size, size * 0.8, 1);
      this.ring.material.opacity = (1 - u) * 0.9;
    }

    if (!isWorker) this.botFace.update(dt, this.gaze, this.mouth);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

// Arm angles are in degrees. "r" is the bot's own right arm, which is on the viewer's left.
function gesturePose(name, t, duration) {
  const p = { lSwing: 0, lFlap: 0, lReach: 0, rSwing: 0, rFlap: 0, rReach: 0, ex: 0, ey: 0, ez: 0, bx: 0, by: 0, spin: 0, w: 0 };
  const n = clamp(t / duration, 0, 1);
  const tau = Math.PI * 2;
  p.w = smooth(t / 0.28) * smooth((duration - t) / 0.35);

  switch (name) {
    case 'wave':
      p.rFlap = 104 + Math.sin(t * 11) * 20; p.rReach = 24; p.lFlap = 6;
      p.ex = -3; p.ey = -6; p.ez = 7;
      break;
    case 'nod':
      p.ex = Math.sin(n * tau * 2) * 13; p.lFlap = p.rFlap = 6;
      break;
    case 'shake':
      p.ey = Math.sin(n * tau * 2.5) * 20; p.lFlap = p.rFlap = 10;
      break;
    case 'celebrate':
      p.lFlap = 100 + Math.sin(t * 13) * 22; p.rFlap = 100 + Math.sin(t * 13 + 1.4) * 22;
      p.lReach = p.rReach = 15;
      p.by = Math.abs(Math.sin(t * 5.2)) * 0.07;
      p.ex = -6; p.ez = Math.sin(t * 9) * 8;
      break;
    case 'think':
      p.rFlap = 36; p.rReach = 50 + Math.sin(t * 2.2) * 5; p.lFlap = 4;
      p.ex = -9; p.ey = 12; p.ez = -9 + Math.sin(t * 1.6) * 2;
      break;
    case 'present':
      p.rFlap = 62; p.rReach = 30 + Math.sin(t * 3) * 5; p.lFlap = 6;
      p.ey = -14; p.ez = 5;
      break;
    case 'point':
      p.rFlap = 80 + Math.sin(t * 7) * 3; p.rReach = 64; p.lFlap = 4;
      p.ex = 2; p.ez = 3;
      break;
    case 'spin':
      p.lFlap = p.rFlap = 80;
      p.spin = 360 * smooth(n);
      p.by = Math.sin(n * Math.PI) * 0.05;
      break;
    case 'shrug':
      p.lFlap = p.rFlap = 42; p.lReach = p.rReach = 12;
      p.by = 0.018; p.ex = -4; p.ez = 6;
      break;
    case 'dance': {
      const beat = t * 6.2;
      p.lFlap = 62 + Math.sin(beat) * 44; p.rFlap = 62 - Math.sin(beat) * 44;
      p.lReach = 18 + Math.cos(beat) * 14; p.rReach = 18 - Math.cos(beat) * 14;
      p.ez = Math.sin(beat) * 13; p.ey = Math.sin(beat * 0.5) * 16;
      p.bx = Math.sin(beat * 0.5) * 0.05;
      p.by = Math.abs(Math.sin(beat)) * 0.045;
      break;
    }
  }
  return p;
}

function mirrorPose(p) {
  return {
    ...p,
    lSwing: p.rSwing, lFlap: p.rFlap, lReach: p.rReach,
    rSwing: p.lSwing, rFlap: p.lFlap, rReach: p.lReach,
    ey: -p.ey, ez: -p.ez, bx: -p.bx, spin: -p.spin,
  };
}
