// The safety-worker character: a rigged model posed in code, with the same controls as the robot.
// Poses are lists of rotations per bone, blended every frame, so there are no animation clips to load.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Poses are written with the modelling tool's axes: X to the character's left, Y to its back, Z up.
// Turning about X by a positive angle leans forward; a negative angle swings a leg forward.
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const toThree = ([x, y, z]) => new THREE.Vector3(x, z, -y);

export const MODEL_HEIGHT = 1.12;   // feet to helmet top, in model units

const fist = (P, index = true) => {
  const s = P === 'Left' ? 1 : -1;
  const r = { [P + 'Fingers']: [[Y, 105 * s]] };
  if (index) r[P + 'Index'] = [[Y, 105 * s]];
  return r;
};
const armsDown = (t) => ({
  LeftUpperArm: [[Y, 68 + Math.sin(t * 1.6) * 2]], RightUpperArm: [[Y, -68 - Math.sin(t * 1.6) * 2]],
  LeftLowerArm: [[Y, 8], [Z, -14]], RightLowerArm: [[Y, -8], [Z, 14]],
  LeftFingers: [[Y, 35]], LeftIndex: [[Y, 25]], RightFingers: [[Y, -35]], RightIndex: [[Y, -25]],
});
const breathe = (t) => ({ Spine: [[X, Math.sin(t * 1.6) * 1.5]] });

const POSES = {
  idle: (t) => ({ ...armsDown(t), ...breathe(t) }),
  talk: (t) => ({
    LeftUpperArm: [[Y, 50 + Math.sin(t * 3.1) * 8]], LeftLowerArm: [[Z, -58 + Math.sin(t * 4.3) * 18]],
    RightUpperArm: [[Y, -50 - Math.sin(t * 2.7) * 8]], RightLowerArm: [[Z, 58 + Math.sin(t * 3.7) * 18]],
    Spine: [[Z, Math.sin(t * 1.3) * 3]],
  }),
  wave: (t) => ({
    ...armsDown(t),
    RightUpperArm: [[Y, 22]], RightLowerArm: [[Y, 50 + Math.sin(t * 10) * 22]], RightHand: [[Y, -12]],
    RightFingers: [], RightIndex: [], Spine: [[Y, -3]],
  }),
  nod: (t) => ({ ...armsDown(t), Head: [[X, Math.sin(t * 11.5) * 13]] }),
  shake: (t) => ({ ...armsDown(t), Head: [[Z, Math.sin(t * 13) * 22]] }),
  celebrate: (t) => ({
    LeftUpperArm: [[Y, -48 + Math.sin(t * 12) * 8]], RightUpperArm: [[Y, 48 - Math.sin(t * 12) * 8]],
    LeftLowerArm: [[Y, -30]], RightLowerArm: [[Y, 30]], ...fist('Left'), ...fist('Right'),
    Head: [[X, -8]], _hop: Math.abs(Math.sin(t * 6)) * 0.07,
  }),
  think: (t) => ({
    ...armsDown(t),
    RightUpperArm: [[Y, -62]], RightLowerArm: [[Z, 138]], ...fist('Right', false), RightIndex: [],
    LeftUpperArm: [[Y, 62]], LeftLowerArm: [[Z, -55], [Y, 62]], ...fist('Left'),
    Head: [[Y, 8], [X, -6 + Math.sin(t * 1.2) * 3]],
  }),
  present: (t) => ({
    ...armsDown(t), RightUpperArm: [[Y, -30]], RightLowerArm: [[Z, 40 + Math.sin(t * 3) * 6]], RightFingers: [], RightIndex: [],
    Head: [[Z, -14]], Spine: [[Z, -6]],
  }),
  point: (t) => ({
    ...armsDown(t), RightUpperArm: [[Y, 4 + Math.sin(t * 3) * 2]], RightLowerArm: [], ...fist('Right', false), RightIndex: [],
    Head: [[Z, -16]], Spine: [[Z, -6]],
  }),
  spin: (t) => ({ LeftUpperArm: [[Y, 12]], RightUpperArm: [[Y, -12]], LeftLowerLeg: [[X, 50]], _hop: 0.03 }),
  shrug: (t) => ({
    LeftUpperArm: [[Y, 50]], RightUpperArm: [[Y, -50]], LeftLowerArm: [[Y, -70]], RightLowerArm: [[Y, 70]],
    LeftShoulder: [[Y, -14]], RightShoulder: [[Y, 14]], Head: [[Y, 8]],
  }),
  dance: (t) => {
    const b = t * 6.2, s = Math.sin(b);
    return {
      LeftUpperArm: [[Y, 10 - s * 50]], RightUpperArm: [[Y, -10 - s * 50]],
      LeftLowerArm: [[Y, -40]], RightLowerArm: [[Y, 40]], ...fist('Left'), ...fist('Right'),
      Hips: [[Y, s * 9]], Spine: [[Y, -s * 6], [Z, Math.sin(b * 0.5) * 12]], Head: [[Y, s * 8]],
      LeftUpperLeg: [[X, -Math.max(0, s) * 28]], LeftLowerLeg: [[X, Math.max(0, s) * 46]],
      RightUpperLeg: [[X, -Math.max(0, -s) * 28]], RightLowerLeg: [[X, Math.max(0, -s) * 46]],
      _hop: Math.abs(s) * 0.035, _speed: 22,
    };
  },
  // Picked up, or in the air after a hop: arms out, legs loose.
  air: (t, swing = 0) => ({
    LeftUpperArm: [[Y, 22 + Math.sin(t * 5) * 6]], RightUpperArm: [[Y, -22 - Math.sin(t * 5 + 1) * 6]],
    LeftLowerArm: [[Y, -20]], RightLowerArm: [[Y, 20]],
    LeftUpperLeg: [[X, -14 + Math.sin(t * 6) * 12 + swing]], LeftLowerLeg: [[X, 34]],
    RightUpperLeg: [[X, -6 - Math.sin(t * 6) * 12 + swing]], RightLowerLeg: [[X, 26]],
    _speed: 14,
  }),
  // Flying flat out: one fist leading, the other arm back, legs together.
  fly: (t) => ({
    RightUpperArm: [[Y, 84]], RightLowerArm: [], ...fist('Right'),
    LeftUpperArm: [[Y, 76]], LeftLowerArm: [[Y, 6]], ...fist('Left'),
    Head: [[X, -42]], Spine: [[X, -8]],
    LeftUpperLeg: [[X, 6 + Math.sin(t * 9) * 2]], RightUpperLeg: [[X, 10 - Math.sin(t * 9) * 2]],
    LeftLowerLeg: [[X, 8]], RightLowerLeg: [[X, 14]], LeftFoot: [[X, 40]], RightFoot: [[X, 40]],
    _speed: 16,
  }),
  // Dropping feet first, arms flung up.
  fall: () => ({
    LeftUpperArm: [[Y, -50]], RightUpperArm: [[Y, 50]], LeftLowerArm: [[Y, -20]], RightLowerArm: [[Y, 20]],
    ...fist('Left'), ...fist('Right'),
    LeftUpperLeg: [[X, -30]], LeftLowerLeg: [[X, 50]], RightUpperLeg: [[X, -10]], RightLowerLeg: [[X, 40]],
    Head: [[X, 14]], _speed: 20,
  }),
  // The landing: one knee down, a fist on the ground, the other arm thrown back, head up.
  land: () => ({
    Hips: [[X, 24]], Spine: [[X, 12]], Head: [[X, -34]],
    LeftUpperLeg: [[X, -112]], LeftLowerLeg: [[X, 96]],
    RightUpperLeg: [[X, -18]], RightLowerLeg: [[X, 104]], RightFoot: [[X, 30]],
    RightUpperArm: [[Y, -78], [X, -34]], RightLowerArm: [], ...fist('Right'),
    LeftUpperArm: [[Y, -22], [Z, 62]], LeftLowerArm: [[Z, 12]], ...fist('Left'),
    _drop: 0.15, _speed: 34,
  }),
  asleep: (t) => ({ ...armsDown(t), Head: [[X, 24 + Math.sin(t * 1.2) * 2]], Spine: [[X, 6]] }),
};

// What each expression does to the brows, eyelids and mouth.
// relax: how far the brows tip away from their stern rest angle (degrees). lift: brows up or down (model units).
const FACES = {
  neutral: { relax: 10, lift: 0, blinkL: 0, blinkR: 0, mouth: 0 },
  happy: { relax: 22, lift: 0.006, blinkL: 0, blinkR: 0, mouth: 0.25 },
  excited: { relax: 24, lift: 0.014, blinkL: 0, blinkR: 0, mouth: 0.6 },
  sad: { relax: 44, lift: -0.004, blinkL: 0.2, blinkR: 0.2, mouth: 0 },
  angry: { relax: -10, lift: -0.01, blinkL: 0.12, blinkR: 0.12, mouth: 0 },
  surprised: { relax: 26, lift: 0.022, blinkL: 0, blinkR: 0, mouth: 0.85 },
  sleepy: { relax: 26, lift: -0.004, blinkL: 0.62, blinkR: 0.62, mouth: 0.1 },
  thinking: { relax: 6, lift: 0.01, blinkL: 0.15, blinkR: 0, mouth: 0 },
  wink: { relax: 22, lift: 0.006, blinkL: 1, blinkR: 0, mouth: 0.3 },
  love: { relax: 26, lift: 0.012, blinkL: 0, blinkR: 0, mouth: 0.4 },
  asleep: { relax: 26, lift: -0.006, blinkL: 1, blinkR: 1, mouth: 0.05 },
};

// Stands in for the robot's screen face, so the rest of the page can treat both characters alike.
class WorkerFace {
  constructor() {
    this.expression = 'neutral';
    this.defaultExpression = 'neutral';
    this.mouthStyle = 0;
    this.hold = 0;
    this.now = { ...FACES.neutral };
    this.blinks = 0;
    this.blinkT = 0;
    this.nextBlink = 2.5;
    this.eyeMaterial = null;
  }

  setExpression(name, hold = 0) {
    if (!FACES[name]) return;
    this.expression = name;
    this.hold = hold;
  }

  blink(times = 1) { this.blinks = times; }

  setColor(hex) { if (this.eyeMaterial) this.eyeMaterial.color.set(hex); }

  update(dt) {
    if (this.hold > 0) {
      this.hold -= dt;
      if (this.hold <= 0) this.expression = this.defaultExpression;
    }
    const want = FACES[this.expression];
    const k = 1 - Math.exp(-12 * dt);
    for (const key in want) this.now[key] = lerp(this.now[key], want[key], k);

    this.nextBlink -= dt;
    if (this.nextBlink <= 0) { this.blinks = Math.max(this.blinks, 1); this.nextBlink = 2 + Math.random() * 4; }
    if (this.blinks > 0 && this.blinkT <= 0) { this.blinkT = 1; this.blinks--; }
    this.blinkT = Math.max(0, this.blinkT - dt * 7);
    this.lid = Math.sin(this.blinkT * Math.PI);
  }
}

export class Worker {
  constructor() {
    this.group = new THREE.Group();     // origin at the middle of the body, so it turns about its centre
    this.face = new WorkerFace();
    this.bones = {};
    this.morphs = [];
    this.pickables = [];
    this.time = 0;
    this.ready = false;
    this.q = new THREE.Quaternion();
    this.step = new THREE.Quaternion();
    this.target = new THREE.Quaternion();
    this.up = new THREE.Vector3();
  }

  async load(url) {
    const gltf = await new GLTFLoader().loadAsync(url);
    this.model = gltf.scene;
    this.model.position.y = -MODEL_HEIGHT / 2;
    this.group.add(this.model);
    this.group.updateMatrixWorld(true);
    this.model.traverse((o) => {
      if (o.isBone) {
        const restWorld = o.getWorldQuaternion(new THREE.Quaternion());
        this.bones[o.name] = { bone: o, restLocal: o.quaternion.clone(), restWorld, restWorldInv: restWorld.clone().invert(), restPos: o.position.clone() };
      }
      if (o.isMesh) {
        o.frustumCulled = false;
        o.userData.part = 'worker';
        this.pickables.push(o);
        if (o.morphTargetDictionary) this.morphs.push(o);
        if (o.material.name === 'visor') Object.assign(o.material, { transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.05 });
        if (o.material.name === 'eye') this.face.eyeMaterial = o.material;
        if (o.material.name === 'head') o.material.emissive.set(0x2a2a2a);   // keeps the white face from going grey in shade
      }
    });
    this.ready = true;
  }

  setMorph(name, value) {
    for (const m of this.morphs) {
      const i = m.morphTargetDictionary[name];
      if (i !== undefined) m.morphTargetInfluences[i] = value;
    }
  }

  // s: what the character is doing this frame, worked out by the bot that owns it.
  update(dt, s) {
    if (!this.ready) return;
    this.time += dt;
    const t = this.time;

    let pose;
    if (s.power === 'fly') pose = POSES.fly(t);
    else if (s.power === 'fall') pose = POSES.fall(t);
    else if (s.power === 'land') pose = POSES.land(t);
    else if (s.airborne) pose = POSES.air(t, clamp(s.velX * 40, -30, 30));
    else if (s.gesture && POSES[s.gesture]) pose = POSES[s.gesture](s.gestureTime);
    else if (s.asleep) pose = POSES.asleep(t);
    else if (s.talk > 0.12) pose = POSES.talk(t);
    else pose = POSES.idle(t);

    // The head follows whatever the character is looking at, on top of the pose.
    if (!s.power) {
      const head = pose.Head ? [...pose.Head] : [];
      head.push([Z, s.lookYaw * 0.9], [X, s.lookPitch * 0.8]);
      pose = { ...pose, Head: head };
    }

    const f = this.face;
    f.update(dt);
    const relax = f.now.relax;
    pose.BrowL = [[Y, relax]];
    pose.BrowR = [[Y, -relax]];

    const k = 1 - Math.exp(-(pose._speed || 10) * dt);
    for (const name in this.bones) {
      const b = this.bones[name];
      this.q.identity();
      for (const [axis, deg] of pose[name] || []) this.q.premultiply(this.step.setFromAxisAngle(toThree(axis), deg * DEG));
      // The rotation is given in the rest pose's own axes; turn it into this bone's local space.
      this.target.copy(b.restLocal).multiply(b.restWorldInv).multiply(this.q).multiply(b.restWorld);
      b.bone.quaternion.slerp(this.target, k);
    }

    // Crouch and little hops move the hips; brows slide up and down the forehead.
    const hips = this.bones.Hips;
    this.hipY = lerp(this.hipY || 0, (pose._hop || 0) - (pose._drop || 0), 1 - Math.exp(-26 * dt));
    hips.bone.position.copy(hips.restPos);
    hips.bone.position.y += this.hipY;
    for (const name of ['BrowL', 'BrowR']) {
      const b = this.bones[name];
      this.up.set(0, 1, 0).applyQuaternion(this.bones.Head.restWorldInv);
      b.bone.position.copy(b.restPos).addScaledVector(this.up, f.now.lift);
    }

    const lidL = Math.max(f.now.blinkL, f.lid), lidR = Math.max(f.now.blinkR, f.lid);
    const both = Math.min(lidL, lidR);
    this.setMorph('Blink', both);
    this.setMorph('BlinkLeft', lidL - both);
    this.setMorph('BlinkRight', lidR - both);
    const speaking = s.mouth && s.mouth.active ? s.mouth.open * 1.25 : 0;
    this.setMorph('MouthOpen', clamp(Math.max(f.now.mouth, speaking), 0, 1));
  }
}
