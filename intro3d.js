/* BaitBreaker opening intro: a 3D Simba built with three.js.
 *
 * app.js shows the #bb-intro-splash overlay and calls window.BBIntro.play().
 * This module builds Simba out of simple shapes (no model files to download),
 * plays a short timeline, then hides the overlay. If WebGL is unavailable the
 * overlay is simply dismissed, so the site is never blocked.
 */
import * as THREE from "./vendor/three.module.min.js";

const DURATION = 3.45;   // seconds until the overlay is gone
const EXIT_AT = 2.95;    // when the fade-out starts
const IS_DECEMBER = new Date().getMonth() === 11;

/* ---------- small maths helpers ---------- */
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
// Damped spring from 0 to 1, starting at time 0. freq in Hz, damp 0..1.
function spring(t, freq, damp) {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * freq;
  const wd = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * t) * (Math.cos(wd * t) + (damp * w / wd) * Math.sin(wd * t));
}
// A decaying wobble that starts at time 0.
const wobble = (t, freq, decay) => (t <= 0 ? 0 : Math.exp(-decay * t) * Math.sin(2 * Math.PI * freq * t));
// A quick 0 -> 1 -> 0 pulse centred on c.
const pulse = (t, c, half) => { const d = Math.abs(t - c) / half; return d >= 1 ? 0 : 1 - d * d * (3 - 2 * d); };

/* ---------- colours ---------- */
const C = {
  tan: new THREE.Color("#c98f56"),
  tanLight: new THREE.Color("#dcaa6d"),
  cream: new THREE.Color("#ecca95"),
  saddle: new THREE.Color("#6e4528"),
  mask: new THREE.Color("#2a1b12"),
  earOuter: new THREE.Color("#2c2018"),
  earInner: new THREE.Color("#e5a1b0"),
  tongue: new THREE.Color("#e07a8c"),
  collar: new THREE.Color("#7a3b1c"),
  tag: new THREE.Color("#e3393f"),
  gold: new THREE.Color("#e7b548"),
  eye: new THREE.Color("#3b1d0b"),
};

// Paint a geometry with vertex colours from a function of the vertex position.
function paint(geo, fn) {
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const out = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    fn(v, out);
    col[i * 3] = out.r; col[i * 3 + 1] = out.g; col[i * 3 + 2] = out.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}
const mix = (out, a, b, t) => out.copy(a).lerp(b, clamp01(t));

function furMaterial() {
  return new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.66,
    sheen: 0.7,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color("#ffd7a3"),
  });
}

function tagTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff";
  g.font = "900 92px -apple-system, Segoe UI, Roboto, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("S", 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- build Simba ---------- */
function buildSimba() {
  const parts = {};
  const root = new THREE.Group();
  const fur = furMaterial();

  // Body: a neck and a big rounded chest, overlapping so they read as one shape.
  const bodyPaint = (v, o, cx, cz) => {
    const dx = v.x - cx, dz = v.z - cz;
    const r = Math.hypot(dx, dz) || 1;
    const front = dz / r;                          // 1 = facing camera
    o.copy(C.tan);
    mix(o, o, C.saddle, smooth(-0.1, -0.8, front) * 0.85);
    mix(o, o, C.cream, smooth(0.45, 0.9, front) * smooth(0.25, -1.2, v.y) * 0.95);
  };
  const chestGeo = new THREE.SphereGeometry(1, 64, 48);
  chestGeo.scale(1.75, 2.0, 1.3);
  chestGeo.translate(0, -2.2, 0.02);
  paint(chestGeo, (v, o) => bodyPaint(v, o, 0, -0.1));
  const neckGeo = new THREE.SphereGeometry(1, 48, 32);
  neckGeo.scale(0.9, 1.05, 0.84);
  neckGeo.translate(0, -0.5, 0.05);
  paint(neckGeo, (v, o) => bodyPaint(v, o, 0, 0));
  // A column under the widest part of the chest so it never closes into an egg.
  const baseGeo = new THREE.CylinderGeometry(1.745, 1.745, 3.2, 64, 1, true);
  baseGeo.scale(1, 1, 1.3);
  baseGeo.translate(0, -3.85, 0.02);
  paint(baseGeo, (v, o) => bodyPaint(v, o, 0, -0.1));
  const body = new THREE.Group();
  body.add(new THREE.Mesh(chestGeo, fur), new THREE.Mesh(neckGeo, fur), new THREE.Mesh(baseGeo, fur));
  root.add(body);
  parts.body = body;

  // Collar + tag
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.1, 16, 72),
    new THREE.MeshStandardMaterial({ color: C.collar, roughness: 0.55 })
  );
  collar.rotation.x = Math.PI / 2 + 0.22;
  collar.position.set(0, -0.36, 0.06);
  root.add(collar);

  const tagPivot = new THREE.Group();
  tagPivot.position.set(0, -0.6, 1.03);
  root.add(tagPivot);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.018, 8, 24),
    new THREE.MeshStandardMaterial({ color: C.gold, metalness: 0.9, roughness: 0.3 })
  );
  ring.position.y = -0.04;
  tagPivot.add(ring);
  const shield = new THREE.Shape();
  shield.moveTo(0, 0.17);
  shield.bezierCurveTo(0.08, 0.17, 0.15, 0.15, 0.17, 0.12);
  shield.bezierCurveTo(0.17, -0.02, 0.12, -0.13, 0, -0.2);
  shield.bezierCurveTo(-0.12, -0.13, -0.17, -0.02, -0.17, 0.12);
  shield.bezierCurveTo(-0.15, 0.15, -0.08, 0.17, 0, 0.17);
  const tag = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shield, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 16 }),
    new THREE.MeshPhysicalMaterial({ color: C.tag, roughness: 0.32, clearcoat: 0.8 })
  );
  tag.position.set(0, -0.26, -0.02);
  tagPivot.add(tag);
  const letter = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.22),
    new THREE.MeshBasicMaterial({ map: tagTexture(), transparent: true, toneMapped: false })
  );
  letter.position.set(0, -0.27, 0.055);
  tagPivot.add(letter);
  parts.tagPivot = tagPivot;

  // Head pivot sits at the top of the neck.
  const neck = new THREE.Group();
  neck.position.set(0, 0.02, 0.12);
  root.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0);
  neck.add(head);
  parts.neck = neck;
  parts.head = head;

  // Skull
  const skullGeo = new THREE.SphereGeometry(1, 64, 48);
  skullGeo.scale(1, 0.9, 0.94);
  paint(skullGeo, (v, o) => {
    o.copy(C.tan);
    // darker back of the head
    mix(o, o, C.saddle, smooth(-0.1, -0.8, v.z) * 0.8);
    // the forehead stripe, a soft teardrop down the middle
    const stripeW = lerp(0.1, 0.3, smooth(0.0, 0.85, v.y));
    mix(o, o, C.saddle, smooth(stripeW, stripeW * 0.35, Math.abs(v.x)) * smooth(-0.05, 0.45, v.y) * smooth(-0.3, 0.3, v.z) * 0.9);
    // lighter cheeks
    mix(o, o, C.cream, smooth(0.45, 0.9, Math.abs(v.x)) * smooth(0.05, -0.55, v.y));
    // the dark mask spreading up from the muzzle
    mix(o, o, C.mask, smooth(0.5, 0.25, Math.abs(v.x)) * smooth(0.2, -0.25, v.y) * smooth(0.55, 0.85, v.z));
  });
  const skull = new THREE.Mesh(skullGeo, fur);
  head.add(skull);

  // Muzzle
  const muzzleGeo = new THREE.SphereGeometry(1, 48, 32);
  muzzleGeo.scale(0.42, 0.33, 0.74);
  {
    // taper towards the nose
    const p = muzzleGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 - Math.max(0, p.getZ(i) / 0.74) * 0.22;
      p.setX(i, p.getX(i) * k);
    }
    muzzleGeo.computeVertexNormals();
  }
  paint(muzzleGeo, (v, o) => {
    mix(o, C.saddle, C.mask, smooth(-0.35, 0.25, v.z));
    mix(o, o, C.mask, smooth(0.1, -0.3, v.y) * 0.6);
  });
  const muzzle = new THREE.Mesh(muzzleGeo, fur);
  muzzle.position.set(0, -0.28, 0.74);
  head.add(muzzle);

  // Lower jaw (mouth open) and tongue
  const jaw = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20).scale(0.3, 0.13, 0.44),
    new THREE.MeshStandardMaterial({ color: "#2b1a12", roughness: 0.6 })
  );
  jaw.position.set(0, -0.52, 0.86);
  head.add(jaw);

  const tonguePivot = new THREE.Group();
  tonguePivot.position.set(0, -0.53, 1.08);
  head.add(tonguePivot);
  const tongue = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.12, 0.2, 8, 20).scale(1, 1, 0.42),
    new THREE.MeshPhysicalMaterial({ color: C.tongue, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.4 })
  );
  tongue.position.set(0, -0.17, 0.05);
  tongue.rotation.x = 0.18;
  tonguePivot.add(tongue);
  parts.tongue = tonguePivot;

  // Nose
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 24).scale(0.2, 0.135, 0.15),
    new THREE.MeshPhysicalMaterial({ color: "#100b08", roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.25 })
  );
  nose.position.set(0, -0.12, 1.42);
  head.add(nose);

  // Eyes (each in a group so they can blink)
  parts.eyes = [];
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(side * 0.37, 0.1, 0.78);
    g.rotation.y = side * 0.32;
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 32, 24),
      new THREE.MeshPhysicalMaterial({ color: C.eye, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })
    );
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 24, 16),
      new THREE.MeshPhysicalMaterial({ color: "#050302", roughness: 0.1, clearcoat: 1 })
    );
    pupil.position.z = 0.09;
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 12, 8),
      new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false })
    );
    glint.position.set(0.045, 0.06, 0.135);
    g.add(ball, pupil, glint);
    head.add(g);
    parts.eyes.push(g);
  }

  // Cheek fluff
  for (const side of [-1, 1]) {
    const geo = new THREE.SphereGeometry(1, 32, 24).scale(0.22, 0.3, 0.27);
    paint(geo, (v, o) => mix(o, C.tanLight, C.cream, smooth(0.1, -0.3, v.y)));
    const m = new THREE.Mesh(geo, fur);
    m.position.set(side * 0.7, -0.42, 0.28);
    m.rotation.z = side * -0.25;
    head.add(m);
  }

  // Ears: flattened cones with a pink inner, on pivots so they can perk up.
  parts.ears = [];
  const earOuterMat = new THREE.MeshPhysicalMaterial({ color: C.earOuter, roughness: 0.7, sheen: 0.5, sheenColor: new THREE.Color("#6b5240") });
  const earInnerMat = new THREE.MeshStandardMaterial({ color: C.earInner, roughness: 0.75 });
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.45, 0.64, 0.04);
    const tilt = new THREE.Group();
    tilt.rotation.z = side * -0.27;
    tilt.rotation.x = 0.1;
    pivot.add(tilt);
    const outerGeo = new THREE.ConeGeometry(0.47, 1.28, 40, 8);
    outerGeo.translate(0, 0.64, 0);
    outerGeo.scale(1, 1, 0.5);
    const outer = new THREE.Mesh(outerGeo, earOuterMat);
    const innerGeo = new THREE.ConeGeometry(0.26, 0.8, 32, 6);
    innerGeo.translate(0, 0.43, 0);
    innerGeo.scale(1, 1, 0.26);
    const inner = new THREE.Mesh(innerGeo, earInnerMat);
    inner.position.set(0, 0.16, 0.13);
    tilt.add(outer, inner);
    head.add(pivot);
    parts.ears.push(pivot);
  }

  // Santa hat in December, matching the rest of the site.
  if (IS_DECEMBER) {
    const hat = new THREE.Group();
    hat.position.set(0.08, 0.84, 0.06);
    hat.rotation.set(-0.1, 0, -0.22);
    const red = new THREE.MeshPhysicalMaterial({ color: "#c41e2a", roughness: 0.8, sheen: 1, sheenColor: new THREE.Color("#ff6b6b") });
    const white = new THREE.MeshPhysicalMaterial({ color: "#f4f1ec", roughness: 0.9, sheen: 1, sheenColor: new THREE.Color("#ffffff") });
    const coneGeo = new THREE.ConeGeometry(0.4, 0.95, 40, 10);
    coneGeo.translate(0, 0.47, 0);
    {
      // bend the tip over to one side
      const p = coneGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const k = Math.max(0, y) / 0.95;
        p.setX(i, p.getX(i) + Math.pow(k, 2.2) * 0.32);
        p.setY(i, y - Math.pow(k, 3) * 0.12);
      }
      coneGeo.computeVertexNormals();
    }
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.12, 16, 48), white);
    brim.rotation.x = Math.PI / 2;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), white);
    pom.position.set(0.32, 0.86, 0);
    hat.add(new THREE.Mesh(coneGeo, red), brim, pom);
    head.add(hat);
  }

  return { root, parts };
}

/* ---------- the intro player ---------- */
let state = null;

function setup() {
  const splash = document.getElementById("bb-intro-splash");
  const canvas = splash && splash.querySelector(".intro3d-canvas");
  if (!canvas) return null;

  // three.js needs WebGL 2; check with a throwaway canvas before committing.
  try {
    if (!document.createElement("canvas").getContext("webgl2")) return null;
  } catch (e) {
    return null;
  }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight("#fff1e2", "#1b1419", 1.1));
  const key = new THREE.DirectionalLight("#fff3e4", 2.6);
  key.position.set(-3.5, 4.5, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#9fb0ff", 0.55);
  fill.position.set(4, 0.5, 4);
  scene.add(fill);
  const rim = new THREE.DirectionalLight("#ff5a4e", 3.2);
  rim.position.set(3.5, 3, -5);
  scene.add(rim);
  const rim2 = new THREE.DirectionalLight("#ffd2a6", 1.6);
  rim2.position.set(-4, 2.5, -4);
  scene.add(rim2);

  const simba = buildSimba();
  scene.add(simba.root);

  const s = {
    splash, canvas, renderer, scene, camera, simba,
    brand: splash.querySelector(".intro3d-brand"),
    word: splash.querySelector(".intro3d-word"),
    sub: splash.querySelector(".intro3d-sub"),
    rule: splash.querySelector(".intro3d-rule"),
    glow: splash.querySelector(".intro3d-glow"),
    pointer: { x: 0, y: 0, sx: 0, sy: 0 },
    raf: 0, start: 0, playing: false, w: 0, h: 0,
  };

  const onMove = (e) => {
    const p = e.touches ? e.touches[0] : e;
    if (!p) return;
    s.pointer.x = (p.clientX / window.innerWidth) * 2 - 1;
    s.pointer.y = (p.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("touchmove", onMove, { passive: true });
  return s;
}

function resize(s) {
  const w = s.splash.clientWidth || window.innerWidth;
  const h = s.splash.clientHeight || window.innerHeight;
  if (w === s.w && h === s.h) return;
  s.w = w; s.h = h;
  s.renderer.setSize(w, h, false);
  const aspect = w / h;
  s.camera.aspect = aspect;
  // Keep about 5 units of width visible on narrow phones, frame by height on wide screens.
  const fovRad = (s.camera.fov * Math.PI) / 180;
  const distForHeight = 6.4 / (2 * Math.tan(fovRad / 2));
  const distForWidth = 3.7 / (2 * Math.tan(fovRad / 2) * aspect);
  s.dist = Math.max(distForHeight, distForWidth);
  // On tall phone screens, sit Simba higher so the name has room underneath.
  s.lookY = distForWidth > distForHeight ? -0.75 : 0.1;
  s.camera.updateProjectionMatrix();
}

// Pose everything for time t (seconds since the intro started).
function pose(s, t, dt) {
  const { root, parts } = s.simba;

  // Smoothed pointer, only followed once Simba has settled.
  const follow = smooth(1.5, 2.1, t);
  s.pointer.sx += (s.pointer.x * follow - s.pointer.sx) * Math.min(1, dt * 5);
  s.pointer.sy += (s.pointer.y * follow - s.pointer.sy) * Math.min(1, dt * 5);

  // Rise up into frame with a little overshoot, turning to face us.
  const rise = spring(t - 0.05, 1.35, 0.62);
  root.position.y = lerp(-4.2, 0, rise);
  root.rotation.y = lerp(0.55, 0, spring(t - 0.1, 1.1, 0.7));
  // Gentle breathing
  const breathe = Math.sin(t * 6.2) * smooth(0.9, 1.4, t);
  parts.body.scale.set(1 + breathe * 0.008, 1 + breathe * 0.012, 1 + breathe * 0.008);

  // Head: starts looking down, lifts, does a curious tilt, then looks at you.
  const lift = spring(t - 0.3, 1.4, 0.55);
  const tiltIn = spring(t - 0.95, 1.8, 0.6);
  const tiltOut = spring(t - 1.6, 1.6, 0.7);
  const tilt = 0.3 * (tiltIn - tiltOut);
  parts.neck.rotation.x = lerp(0.5, 0, lift) - s.pointer.sy * 0.22 + breathe * 0.01;
  parts.neck.rotation.y = s.pointer.sx * 0.42;
  parts.head.rotation.z = tilt + s.pointer.sx * -0.06;
  parts.head.rotation.x = -0.12 * tilt;

  // Ears start flat and perk up with a snap, then the left one flicks.
  const perk = spring(t - 0.55, 2.6, 0.32);
  parts.ears.forEach((ear, i) => {
    const flick = i === 0 ? wobble(t - 2.05, 7, 9) * 0.35 : 0;
    const cock = i === 1 ? 0.14 * (tiltIn - tiltOut) : 0;   // one ear cocks during the head tilt
    ear.rotation.x = lerp(-1.05, 0, perk) + flick - cock;
    ear.rotation.z = (i === 0 ? 1 : -1) * lerp(0.35, 0, perk);
  });

  // Blinks
  const blink = Math.max(pulse(t, 1.78, 0.08), pulse(t, 2.62, 0.07));
  parts.eyes.forEach((e) => e.scale.set(1, 1 - 0.9 * blink, 1));

  // Panting tongue
  const pant = smooth(1.0, 1.4, t);
  parts.tongue.rotation.x = Math.sin(t * 15) * 0.1 * pant - 0.05;
  parts.tongue.scale.y = 1 + Math.sin(t * 15 + 0.6) * 0.05 * pant;

  // The tag swings when Simba lands, then settles.
  parts.tagPivot.rotation.x = -0.3 + wobble(t - 0.45, 1.6, 2.6) * 0.4 + breathe * 0.02;
  parts.tagPivot.rotation.z = wobble(t - 0.55, 1.3, 2.2) * 0.25 + s.pointer.sx * -0.1;

  // Camera: slow push in, and a small drift away as we leave.
  const exit = easeInOut((t - EXIT_AT) / (DURATION - EXIT_AT));
  const push = easeOut(t / 3.2);
  s.camera.position.set(s.pointer.sx * -0.25, s.lookY + 0.2 + s.pointer.sy * 0.12, s.dist * lerp(1.12, 1.0, push) * lerp(1, 0.9, exit));
  s.camera.lookAt(0, s.lookY, 0);

  // Overlay text, driven from the same clock so it never drifts.
  const wordIn = easeOut((t - 1.2) / 0.6);
  const subIn = easeOut((t - 1.45) / 0.6);
  const ruleIn = easeOut((t - 1.35) / 0.7);
  if (s.word) {
    s.word.style.transform = `translate3d(0, ${(1 - wordIn) * 105}%, 0)`;
  }
  if (s.sub) {
    s.sub.style.opacity = subIn;
    s.sub.style.transform = `translate3d(0, ${(1 - subIn) * 10}px, 0)`;
  }
  if (s.rule) s.rule.style.transform = `scaleX(${ruleIn})`;
  if (s.glow) s.glow.style.opacity = 0.35 + 0.65 * easeOut((t - 0.2) / 1.2);
  s.canvas.style.opacity = easeOut(t / 0.35);
  s.splash.style.opacity = 1 - exit;
}

function frame(now) {
  const s = state;
  if (!s || !s.playing) return;
  const t = (now - s.start) / 1000;
  const dt = Math.min(0.05, (now - (s.last || now)) / 1000) || 0.016;
  s.last = now;
  resize(s);
  pose(s, t, dt);
  s.renderer.render(s.scene, s.camera);
  if (t >= DURATION) { finish(); return; }
  s.raf = requestAnimationFrame(frame);
}

function finish() {
  if (state) {
    state.playing = false;
    cancelAnimationFrame(state.raf);
  }
  if (typeof window.__bbIntroDone === "function") window.__bbIntroDone();
}

function play() {
  if (!state) state = setup();
  if (!state) { finish(); return false; }
  const s = state;
  cancelAnimationFrame(s.raf);
  s.w = s.h = 0;
  s.pointer.sx = s.pointer.sy = 0;
  s.playing = true;
  s.start = performance.now();
  s.last = 0;
  s.raf = requestAnimationFrame(frame);
  return true;
}

function stop() {
  if (!state) return;
  state.playing = false;
  cancelAnimationFrame(state.raf);
}

// Render one exact moment; used for checking frames without real time passing.
function renderAt(t) {
  if (!state) state = setup();
  if (!state) return false;
  stop();
  resize(state);
  state.pointer.sx = state.pointer.sy = 0;
  pose(state, t, 0.016);
  state.renderer.render(state.scene, state.camera);
  return true;
}

window.BBIntro = { play, stop, renderAt, DURATION };
if (typeof window.__bbIntroReady === "function") window.__bbIntroReady();
