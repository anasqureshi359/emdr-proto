// The place: a meadow at the forest edge, a path that moves through the woods, a clearing with
// a bench, the sun that breathes and the two stars. Everything is built in code, so there are
// no pictures or models to load. It draws what the session's scene state says and nothing else.

import * as THREE from 'three';

const TILE = 24;            // metres of path in one piece of forest
const AHEAD = 4;            // pieces kept in front (beyond the haze, so new ones are never seen arriving)
const CLEARING_LEN = 46;
const BENCH_IN = 10;        // the bench sits this far into the clearing
const HOLD_AT = 12;         // while a question is open the walk waits this far from the bench

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (h) => new THREE.Color(h);

// Light and sky for each time of day. The haze colour is also the sky's colour near the
// horizon, so things beyond the haze cannot be told from the sky.
const TOD = {
  dawn: { top: 0x6f93c8, haze: 0xf3cdb0, near: 16, far: 74, sky: 0xffe6cf, ground: 0x6b7350, hemi: 1.05, sunCol: 0xffd2a4, sunInt: 0.95, glow: 1, stars: 0 },
  day: { top: 0x4c8fdc, haze: 0xd3e8f3, near: 16, far: 44, sky: 0xf4fbff, ground: 0x6f7d55, hemi: 1.25, sunCol: 0xfff1da, sunInt: 1.3, glow: 0.25, stars: 0 },
  dusk: { top: 0x3b4a8c, haze: 0xeeb089, near: 20, far: 92, sky: 0xffd9b8, ground: 0x5d6150, hemi: 0.9, sunCol: 0xffb27a, sunInt: 0.7, glow: 0.7, stars: 0.2 },
  night: { top: 0x0d1638, haze: 0x2a3768, near: 18, far: 96, sky: 0x8fa4e6, ground: 0x2b3350, hemi: 0.62, sunCol: 0x9fb4ff, sunInt: 0.28, glow: 0, stars: 1 },
  morning: { top: 0x6ea6e2, haze: 0xf6e2c6, near: 16, far: 62, sky: 0xfff3e0, ground: 0x6b7650, hemi: 1.15, sunCol: 0xffe3bd, sunInt: 1.1, glow: 0.8, stars: 0 },
};
const TOD_KEYS = ['top', 'haze', 'sky', 'ground', 'sunCol'];
const TOD_NUMS = ['near', 'far', 'hemi', 'sunInt', 'glow', 'stars'];

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture(stops) {
  return canvasTexture(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, col] of stops) grad.addColorStop(at, col);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

function starTexture() {
  return canvasTexture(256, 256, (g) => {
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.06, 'rgba(255,250,235,0.95)');
    grad.addColorStop(0.2, 'rgba(255,236,190,0.36)');
    grad.addColorStop(0.5, 'rgba(255,226,170,0.09)');
    grad.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    // four soft rays
    g.globalCompositeOperation = 'lighter';
    for (const [w, h] of [[250, 5], [5, 250]]) {
      const r = g.createRadialGradient(128, 128, 0, 128, 128, 125);
      r.addColorStop(0, 'rgba(255,246,220,0.55)');
      r.addColorStop(1, 'rgba(255,246,220,0)');
      g.fillStyle = r;
      g.fillRect(128 - w / 2, 128 - h / 2, w, h);
    }
  });
}

function groundTexture() {
  const t = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#6a984a';
    g.fillRect(0, 0, w, h);
    const r = rng(7);
    // broad, soft patches of lighter and darker grass (drawn across the edges so the tile repeats cleanly)
    for (let i = 0; i < 70; i++) {
      const x = r() * w;
      const y = r() * h;
      const rad = 30 + r() * 70;
      const light = r() < 0.5;
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
        const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        grad.addColorStop(0, light ? 'rgba(150,190,96,0.16)' : 'rgba(60,104,50,0.18)');
        grad.addColorStop(1, 'rgba(100,150,70,0)');
        g.fillStyle = grad;
        g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
    // fine blades
    for (let i = 0; i < 9000; i++) {
      g.strokeStyle = `hsla(${86 + r() * 36}, ${36 + r() * 24}%, ${28 + r() * 30}%, 0.35)`;
      g.lineWidth = 1;
      const x = r() * w;
      const y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y + 2 + r() * 4);
      g.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function pathTexture() {
  const t = canvasTexture(256, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(178,150,110,0)');
    grad.addColorStop(0.24, 'rgba(178,150,110,0.96)');
    grad.addColorStop(0.76, 'rgba(178,150,110,0.96)');
    grad.addColorStop(1, 'rgba(178,150,110,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const r = rng(11);
    for (let i = 0; i < 2600; i++) {
      const x = w * (0.2 + r() * 0.6);
      const edge = Math.min(1, Math.min(x / w - 0.2, 0.8 - x / w) / 0.08);
      g.fillStyle = `rgba(${126 + r() * 70},${100 + r() * 56},${66 + r() * 44},${0.32 * edge})`;
      const sz = 1 + r() * 2.5;
      g.beginPath();
      g.arc(x, r() * h, sz, 0, 6.3);
      g.fill();
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function creekTexture() {
  const t = canvasTexture(64, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(120,170,205,0)');
    grad.addColorStop(0.3, 'rgba(120,176,212,0.9)');
    grad.addColorStop(0.7, 'rgba(120,176,212,0.9)');
    grad.addColorStop(1, 'rgba(120,170,205,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const r = rng(23);
    g.strokeStyle = 'rgba(235,246,255,0.55)';
    for (let i = 0; i < 40; i++) {
      const x = w * (0.3 + r() * 0.4);
      const y = r() * h;
      g.lineWidth = 1 + r() * 1.5;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 10, y + 10, x, y + 18 + r() * 14);
      g.stroke();
    }
  });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------------------------------------
// Pieces of landscape
// ---------------------------------------------------------------------------------------------

const GEO = {};
function geos() {
  if (GEO.trunk) return GEO;
  GEO.trunk = new THREE.CylinderGeometry(0.72, 1, 1, 7, 1, true).translate(0, 0.5, 0);
  GEO.cone = new THREE.ConeGeometry(1, 1, 8, 1, false).translate(0, 0.5, 0);
  GEO.blob = new THREE.IcosahedronGeometry(1, 1);
  GEO.bit = new THREE.IcosahedronGeometry(1, 0);
  return GEO;
}

function instanced(geo, mat, items) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  items.forEach((it, i) => {
    e.set(it.rx || 0, it.ry || 0, it.rz || 0);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.sx, it.sy, it.sz));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, it.color);
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * One piece of landscape. kind: 'forest', 'meadow' or 'clearing'. Local z runs from 0 (near
 * edge) to -len. keep(x, z) says where trees may stand.
 */
function buildPiece(kind, seed, len) {
  const G = geos();
  const r = rng(seed);
  const trunks = [];
  const cones = [];
  const blobs = [];
  const bits = [];
  const col = new THREE.Color();
  const green = (h0, h1, s, l0, l1) => col.clone().setHSL(h0 + r() * (h1 - h0), s + r() * 0.12, l0 + r() * (l1 - l0));

  const inClearing = (x, z) => {
    // an opening that is long in the direction the bench faces, so the sky is wide open in front
    const cz = -(len * 0.5 + 1);
    const dx = x / 17;
    const dz = (z - cz) / (len * 0.5 - 2.5);
    return dx * dx + dz * dz < 1;
  };

  function tree(x, z, scale) {
    const conifer = r() < 0.52;
    const ry = r() * 6.28;
    if (conifer) {
      const h = (7 + r() * 6) * scale;
      const tr = 0.13 + r() * 0.1;
      trunks.push({ x, y: 0, z, sx: tr, sy: h * 0.42, sz: tr, ry, color: col.clone().setHSL(0.07 + r() * 0.03, 0.3, 0.2 + r() * 0.08) });
      const c = green(0.3, 0.4, 0.34, 0.19, 0.3);
      for (let k = 0; k < 3; k++) {
        const y = h * (0.22 + k * 0.23);
        const rad = h * (0.2 - k * 0.045) * (0.9 + r() * 0.25);
        cones.push({ x, y, z, sx: rad, sy: h * (0.36 - k * 0.03), sz: rad, ry, color: c.clone().offsetHSL(0, 0, k * 0.025) });
      }
    } else {
      const h = (6 + r() * 4.5) * scale;
      const tr = 0.15 + r() * 0.13;
      trunks.push({ x, y: 0, z, sx: tr, sy: h * 0.62, sz: tr, ry, color: col.clone().setHSL(0.06 + r() * 0.04, 0.28, 0.24 + r() * 0.1) });
      const warm = r() < 0.16;
      const c = warm ? col.clone().setHSL(0.13 + r() * 0.04, 0.6, 0.45) : green(0.2, 0.3, 0.42, 0.28, 0.4);
      const n = 2 + Math.floor(r() * 2);
      const reach = Math.min(2.4, Math.max(1, Math.abs(x) - 1.2));   // crowns stay clear of the path
      for (let k = 0; k < n; k++) {
        const rad = Math.min(reach, (1.3 + r() * 1.2) * scale);
        blobs.push({ x: x + (r() - 0.5) * 1.2, y: h * (0.62 + r() * 0.26), z: z + (r() - 0.5) * 1.2, sx: rad, sy: rad * (0.7 + r() * 0.25), sz: rad, ry: r() * 6.28, color: c.clone().offsetHSL(0, 0, (r() - 0.5) * 0.06) });
      }
    }
  }

  const count = kind === 'forest' ? 66 : kind === 'clearing' ? 150 : 9;
  for (let i = 0; i < count; i++) {
    const side = r() < 0.5 ? -1 : 1;
    let ax;
    let z = -r() * len;
    if (kind === 'meadow') ax = 30 + r() * 20;
    else ax = 2.9 + Math.pow(r(), 1.55) * 44;
    const x = side * ax;
    if (x > 7.0 && x < 10.4) continue;   // the creek
    if (kind === 'clearing') {
      if (inClearing(x, z)) continue;
      const far = z < -(BENCH_IN + 22) && Math.abs(x) < 22;
      tree(x, z, far ? 0.6 : 0.9);
    } else tree(x, z, 1);
  }

  // small things near the path: flowers, mossy stones, low bushes
  const FLOWERS = [0x9a6ad8, 0xf3d23c, 0xf6f2e4, 0xe98bb6, 0xf0883e];
  const flowerPatches = kind === 'meadow' ? 16 : kind === 'clearing' ? 18 : 8;
  for (let p = 0; p < flowerPatches; p++) {
    const px = (r() < 0.5 ? -1 : 1) * (2.2 + r() * (kind === 'forest' ? 5 : 12));
    const pz = -r() * len;
    if (px > 7.2 && px < 10.2) continue;
    const c = hex(FLOWERS[Math.floor(r() * FLOWERS.length)]);
    const n = 7 + Math.floor(r() * 9);
    for (let k = 0; k < n; k++) {
      const s = 0.028 + r() * 0.026;
      bits.push({ x: px + (r() - 0.5) * 1.5, y: 0.07 + r() * 0.16, z: pz + (r() - 0.5) * 1.3, sx: s, sy: s, sz: s, color: c });
    }
  }
  for (let i = 0; i < (kind === 'forest' ? 9 : 4); i++) {
    const x = (r() < 0.5 ? -1 : 1) * (1.8 + r() * 6);
    if (x > 7.2 && x < 10.2) continue;
    const s = 0.18 + r() * 0.4;
    const mossy = r() < 0.6;
    bits.push({ x, y: s * 0.25, z: -r() * len, sx: s * (1 + r() * 0.6), sy: s * 0.6, sz: s, ry: r() * 6, color: mossy ? col.clone().setHSL(0.27, 0.42, 0.3 + r() * 0.08) : col.clone().setHSL(0.09, 0.06, 0.42 + r() * 0.1) });
  }
  for (let i = 0; i < (kind === 'forest' ? 22 : 10); i++) {
    const x = (r() < 0.5 ? -1 : 1) * (2.3 + r() * (kind === 'forest' ? 14 : 24));
    const z = -r() * len;
    if (x > 7.2 && x < 10.2) continue;
    if (kind === 'clearing' && inClearing(x, z) && Math.abs(x) < 9) continue;
    const s = 0.35 + r() * 0.5;
    blobs.push({ x, y: s * 0.45, z, sx: s * 1.3, sy: s * 0.75, sz: s * 1.3, ry: r() * 6, color: green(0.26, 0.36, 0.4, 0.2, 0.3) });
  }

  const group = new THREE.Group();
  const mats = [];
  const mat = () => { const m = new THREE.MeshLambertMaterial({ flatShading: true }); mats.push(m); return m; };
  if (trunks.length) group.add(instanced(G.trunk, mat(), trunks));
  if (cones.length) group.add(instanced(G.cone, mat(), cones));
  if (blobs.length) group.add(instanced(G.blob, mat(), blobs));
  if (bits.length) group.add(instanced(G.bit, mat(), bits));

  if (kind === 'clearing') {
    const bench = buildBench();
    bench.position.set(0, 0, -BENCH_IN);
    group.add(bench);
  }
  return { group, mats, kind, len };
}

function buildBench() {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x9a6b42 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x4a3524 });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  for (let i = 0; i < 4; i++) box(1.7, 0.035, 0.1, 0, 0.44, -0.2 + i * 0.125, wood);         // seat slats
  for (let i = 0; i < 3; i++) box(1.7, 0.1, 0.03, 0, 0.62 + i * 0.14, 0.27 + i * 0.03, wood);  // backrest, behind the sitter
  for (const x of [-0.78, 0.78]) {
    box(0.06, 0.44, 0.06, x, 0.22, -0.22, dark);
    box(0.06, 0.95, 0.06, x, 0.475, 0.26, dark);
    box(0.07, 0.04, 0.56, x, 0.64, 0.02, dark);   // armrests, in view at each side
    box(0.06, 0.2, 0.06, x, 0.54, -0.22, dark);
  }
  return g;
}

function buildBigTree() {
  const G = geos();
  const g = new THREE.Group();
  const bark = new THREE.MeshLambertMaterial({ color: 0x6a4a33, flatShading: true });
  const trunk = new THREE.Mesh(G.trunk, bark);
  trunk.scale.set(0.62, 6.4, 0.62);
  g.add(trunk);
  const r = rng(99);
  for (let i = 0; i < 4; i++) {
    const root = new THREE.Mesh(G.cone, bark);
    const a = (i / 4) * 6.28 + 0.4;
    root.scale.set(0.34, 1.3, 0.34);
    root.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62);
    g.add(root);
  }
  const leaves = [];
  const col = new THREE.Color();
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28;
    const d = r() * 2.6;
    const s = 1.9 + r() * 1.3;
    leaves.push({ x: Math.max(-2.2, Math.cos(a) * d), y: 6.6 + r() * 2.6, z: Math.sin(a) * d, sx: s, sy: s * 0.72, sz: s, ry: r() * 6, color: col.clone().setHSL(0.25 + r() * 0.05, 0.46, 0.31 + r() * 0.08) });
  }
  g.add(instanced(G.blob, new THREE.MeshLambertMaterial({ flatShading: true }), leaves));
  return g;
}

function buildRock() {
  const g = new THREE.Group();
  const stone = new THREE.Mesh(geos().blob, new THREE.MeshLambertMaterial({ color: 0x8c8a82, flatShading: true }));
  stone.scale.set(0.85, 0.24, 0.65);
  stone.position.y = 0.2;
  g.add(stone);
  const moss = new THREE.Mesh(geos().blob, new THREE.MeshLambertMaterial({ color: 0x5f8f45, flatShading: true }));
  moss.scale.set(0.5, 0.1, 0.4);
  moss.position.set(-0.18, 0.4, 0.05);
  g.add(moss);
  return g;
}

function buildSky() {
  const uniforms = {
    uTop: { value: hex(TOD.dawn.top) },
    uHaze: { value: hex(TOD.dawn.haze) },
    uSunDir: { value: new THREE.Vector3(0, 0.13, -1).normalize() },
    uSunCol: { value: hex(0xffe2b8) },
    uGlow: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uTop; uniform vec3 uHaze; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uGlow;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = smoothstep(0.27, 0.95, d.y);               // the haze colour holds up to about 15 degrees
        vec3 c = mix(uHaze, uTop, pow(h, 0.75));
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        c += uSunCol * uGlow * (0.34 * pow(s, 10.0) + 0.16 * pow(s, 3.0)) * (1.0 - h * 0.6);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

function buildStarField() {
  const r = rng(5);
  const n = 620;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const az = r() * Math.PI * 2;
    const el = Math.asin(0.12 + r() * 0.88);
    pos[i * 3] = 240 * Math.cos(el) * Math.sin(az);
    pos[i * 3 + 1] = 240 * Math.sin(el);
    pos[i * 3 + 2] = -240 * Math.cos(el) * Math.cos(az);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xdfe6ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -9;
  return pts;
}

// ---------------------------------------------------------------------------------------------

/** scene3: the THREE.Scene (for the haze). opts: { starAzimuthDeg, starElevationDeg, walkSpeed, onArrived } */
export function createWorld(scene3, opts = {}) {
  const group = new THREE.Group();
  const speedBase = opts.walkSpeed || 0.9;
  const az = THREE.MathUtils.degToRad(Math.min(30, opts.starAzimuthDeg || 24));
  const el = THREE.MathUtils.degToRad(opts.starElevationDeg || 17);

  const fog = new THREE.Fog(TOD.dawn.haze, TOD.dawn.near, TOD.dawn.far);
  const hemi = new THREE.HemisphereLight(TOD.dawn.sky, TOD.dawn.ground, TOD.dawn.hemi);
  const sunLight = new THREE.DirectionalLight(TOD.dawn.sunCol, TOD.dawn.sunInt);
  sunLight.position.set(-6, 9, -14);
  group.add(hemi, sunLight);

  // everything that a photo backdrop replaces lives in `land`
  const land = new THREE.Group();
  group.add(land);
  const sky = buildSky();
  land.add(sky.mesh);
  const starField = buildStarField();
  land.add(starField);

  const groundTex = groundTexture();
  groundTex.repeat.set(52, 52);
  const GROUND_REPEAT_M = 520 / 52;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshLambertMaterial({ map: groundTex }));
  ground.rotation.x = -Math.PI / 2;
  land.add(ground);

  const pathTex = pathTexture();
  pathTex.repeat.set(1, 400 / 5);
  const pathMat = new THREE.MeshLambertMaterial({ map: pathTex, transparent: true, opacity: 0, depthWrite: false });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 400), pathMat);
  path.rotation.x = -Math.PI / 2;
  path.position.y = 0.012;
  path.renderOrder = 1;
  land.add(path);

  const creekTex = creekTexture();
  creekTex.repeat.set(1, 400 / 6);
  const creek = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 400), new THREE.MeshLambertMaterial({ map: creekTex, transparent: true, depthWrite: false }));
  creek.rotation.x = -Math.PI / 2;
  creek.position.set(8.7, 0.014, 0);
  creek.renderOrder = 1;
  land.add(creek);

  // the sun: a soft disc that grows and shrinks with the breath
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture([[0, 'rgba(255,253,240,1)'], [0.3, 'rgba(255,238,188,0.98)'], [0.44, 'rgba(255,214,140,0.5)'], [0.7, 'rgba(255,196,120,0.14)'], [1, 'rgba(255,190,110,0)']]),
    transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
  }));
  sun.renderOrder = 800;
  const SUN_DIST = 150;
  const SUN_EL = THREE.MathUtils.degToRad(8);
  sun.position.set(0, 1.2 + SUN_DIST * Math.sin(SUN_EL), -SUN_DIST * Math.cos(SUN_EL));
  group.add(sun);

  // the two bright stars, fixed in the sky
  const starTex = starTexture();
  const mkStar = () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    s.renderOrder = 801;
    group.add(s);
    return s;
  };
  const stars = { L: mkStar(), R: mkStar() };
  const STAR_DIST = 120;
  function placeStars(eyeY) {
    const y = eyeY + STAR_DIST * Math.sin(el);
    const flat = STAR_DIST * Math.cos(el);
    stars.L.position.set(-flat * Math.sin(az), y, -flat * Math.cos(az));
    stars.R.position.set(flat * Math.sin(az), y, -flat * Math.cos(az));
  }
  placeStars(1.2);

  // pieces of landscape
  const pool = [];
  for (let i = 0; i < 6; i++) pool.push(buildPiece('forest', 101 + i * 17, TILE));
  const meadows = [buildPiece('meadow', 31, TILE), buildPiece('meadow', 47, TILE)];
  const clearingPiece = buildPiece('clearing', 71, CLEARING_LEN);
  for (const p of [...pool, ...meadows, clearingPiece]) { p.group.visible = false; p.active = false; land.add(p.group); }
  const clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e6);

  const bigTree = buildBigTree();
  const rock = buildRock();
  bigTree.visible = false;
  rock.visible = false;
  land.add(bigTree, rock);

  // A 360-degree photo that stands in for the built landscape at the forest edge (a test).
  // The sun and the two stars are still drawn live on top of it.
  let photo = null;
  let photoOn = false;
  let placeNow = 'edge';
  function setPanorama(texture) {
    if (photo) { land.parent.remove(photo); photo.geometry.dispose(); photo.material.dispose(); photo = null; }
    if (!texture) return;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const geo = new THREE.SphereGeometry(220, 64, 32);
    geo.scale(-1, 1, 1);   // seen from inside, unmirrored
    photo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, fog: false, depthWrite: false }));
    photo.rotation.y = -Math.PI / 2;   // the middle of the picture is straight ahead
    photo.renderOrder = -8;
    photo.frustumCulled = false;
    photo.visible = false;
    group.add(photo);
  }

  let segs = [];           // { piece, z0 } in order, nearest first; z0 is the near edge
  let nextForest = 0;
  let clipped = null;
  let speed = 0;           // metres a second, right now
  let distance = 0;
  let walking = false;
  let pace = 1;
  let clearingMode = null; // null | 'ahead' | 'arrive' | 'seated' | 'pass'
  let arrivedSent = false;
  let eyeY = 1.2;

  // time of day, eased toward a target
  const cur = { top: hex(TOD.dawn.top), haze: hex(TOD.dawn.haze), sky: hex(TOD.dawn.sky), ground: hex(TOD.dawn.ground), sunCol: hex(TOD.dawn.sunCol) };
  for (const k of TOD_NUMS) cur[k] = TOD.dawn[k];
  let todName = 'dawn';
  let todFrom = null;
  let todK = 1;
  let todDur = 1;

  const target = { path: 0, sun: 0, skyStars: 0, stars2: 'off', starsMs: 1500 };
  const shown = { path: 0, sun: 0, sunLevel: 0, skyStars: 0, L: 0, R: 0 };

  function setClip(piece, on) {
    for (const m of piece.mats) { m.clippingPlanes = on ? [clip] : null; m.needsUpdate = true; }
  }

  function release(seg) {
    seg.piece.group.visible = false;
    seg.piece.active = false;
    if (clipped === seg.piece) { setClip(seg.piece, false); clipped = null; }
  }

  function takeForest() {
    for (let i = 0; i < pool.length; i++) {
      const p = pool[(nextForest + i) % pool.length];
      if (!p.active) { nextForest = (nextForest + i + 1) % pool.length; return p; }
    }
    return null;
  }

  function place(piece, z0) {
    piece.active = true;
    piece.group.visible = true;
    piece.group.position.z = z0;
    segs.push({ piece, z0 });
  }

  function farEdge() {
    const last = segs[segs.length - 1];
    return last.z0 - last.piece.len;
  }

  function fill() {
    while (segs.length && farEdge() > -(AHEAD * TILE)) {
      const p = takeForest();
      if (!p) break;
      place(p, farEdge());
    }
    while (segs.length > 1 && segs[0].z0 - segs[0].piece.len > TILE + 4) {
      const s = segs.shift();
      if (s.piece === clearingPiece) { clearingMode = null; clip.constant = 1e6; }
      release(s);
    }
  }

  /** Back to the start: sitting in the meadow, with the forest ahead. */
  function resetToEdge() {
    for (const s of segs) release(s);
    segs = [];
    nextForest = 0;
    clearingMode = null;
    clip.constant = 1e6;
    speed = 0;
    place(meadows[0], TILE);
    place(meadows[1], 0);
    fill();
    bigTree.visible = false;
    rock.visible = false;
  }

  function clearingSeg() {
    return segs.find((s) => s.piece === clearingPiece) || null;
  }

  /** Bring the clearing in just beyond the haze: forest past that point is cut away, unseen. */
  function openClearing() {
    if (clearingSeg()) {
      const s = clearingSeg();
      if (s.z0 - BENCH_IN < -1) { clearingMode = 'ahead'; return; }   // still in front: use it
      return;
    }
    const z0 = -(cur.far + 2);
    const keep = [];
    for (const s of segs) {
      if (s.z0 <= z0) release(s);
      else keep.push(s);
    }
    segs = keep;
    const last = segs[segs.length - 1];
    if (last && last.z0 - last.piece.len < z0) { clipped = last.piece; setClip(last.piece, true); }
    place(clearingPiece, z0);
    clip.constant = -z0;
    clearingMode = 'ahead';
    arrivedSent = false;
    fill();
  }

  function benchDistance() {
    const s = clearingSeg();
    return s ? -(s.z0 - BENCH_IN) : null;
  }

  function setTod(name, ms) {
    if (!TOD[name] || name === todName) return;
    todFrom = { ...cur, top: cur.top.clone(), haze: cur.haze.clone(), sky: cur.sky.clone(), ground: cur.ground.clone(), sunCol: cur.sunCol.clone() };
    todName = name;
    todK = 0;
    todDur = Math.max(0.01, (ms === null || ms === undefined ? 16000 : ms) / 1000);
  }

  /** Scene changes from the session. changes: only what changed; all: the whole scene state. */
  function apply(changes, all, ms) {
    if ('place' in changes) placeNow = changes.place;
    if ('place' in changes && changes.place === 'edge') { resetToEdge(); walking = false; }
    if ('tod' in changes) setTod(changes.tod, changes.place === 'edge' && 'place' in changes ? 1500 : null);
    if ('walk' in changes) walking = !!changes.walk;
    if ('pace' in changes) pace = changes.pace || 1;
    if ('path' in changes) target.path = changes.path ? 1 : 0;
    if ('sun' in changes) target.sun = changes.sun ? 1 : 0;
    if ('skyStars' in changes) target.skyStars = changes.skyStars ? 1 : 0;
    if ('stars2' in changes) { target.stars2 = changes.stars2; target.starsMs = ms || 1500; }
    if ('clearing' in changes) {
      if (changes.clearing === 'ahead') openClearing();
      else if (changes.clearing === 'arrive') { if (!clearingSeg()) openClearing(); clearingMode = 'arrive'; arrivedSent = false; walking = true; }
      else if (changes.clearing === 'pass') { if (clearingMode) clearingMode = 'pass'; }
    }
    if ('prop' in changes) {
      bigTree.visible = false;
      rock.visible = false;
      if (changes.prop === 'bigtree') { bigTree.visible = true; bigTree.position.set(-3.6, 0, -(cur.far + 3)); }
      if (changes.prop === 'rock') { rock.visible = true; rock.position.set(2.3, 0, -24); }
    }
  }

  const tmp = new THREE.Color();
  /** dt in seconds. view: { sun (0..1 or null), stars: { L, R, set, line } }. head: { y } */
  function update(dt, view, head) {
    if (head && head.y > 0.6 && head.y < 2.1) eyeY += (head.y - eyeY) * Math.min(1, dt * 0.5);
    photoOn = !!photo && placeNow === 'edge';
    land.visible = !photoOn;
    if (photo) { photo.visible = photoOn; photo.position.set(0, eyeY, 0); }

    // time of day
    if (todK < 1 && todFrom) {
      todK = Math.min(1, todK + dt / todDur);
      const k = todK * todK * (3 - 2 * todK);
      const to = TOD[todName];
      for (const key of TOD_KEYS) cur[key].copy(todFrom[key]).lerp(tmp.set(to[key]), k);
      for (const key of TOD_NUMS) cur[key] = todFrom[key] + (to[key] - todFrom[key]) * k;
    }
    fog.color.copy(cur.haze);
    fog.near = cur.near;
    fog.far = cur.far;
    scene3.fog = fog;
    hemi.color.copy(cur.sky);
    hemi.groundColor.copy(cur.ground);
    hemi.intensity = cur.hemi;
    sunLight.color.copy(cur.sunCol);
    sunLight.intensity = cur.sunInt;
    sky.uniforms.uTop.value.copy(cur.top);
    sky.uniforms.uHaze.value.copy(cur.haze);
    sky.uniforms.uSunCol.value.copy(cur.sunCol);
    sky.uniforms.uGlow.value = cur.glow;

    // walking: ease the speed, never jerk it
    let want = walking ? speedBase * pace : 0;
    const bd = benchDistance();
    if (clearingMode === 'ahead' && bd !== null && walking) {
      want = Math.min(want, Math.max(0, (bd - HOLD_AT) * 0.5));      // wait a little way off while the question is open
    } else if (clearingMode === 'arrive' && bd !== null) {
      want = bd > 0.02 ? Math.min(2.1, 0.12 + Math.sqrt(Math.max(0, 2 * 0.42 * bd))) : 0;   // the bench comes closer
    }
    const accel = want > speed ? 0.45 : 0.9;
    speed += Math.sign(want - speed) * Math.min(Math.abs(want - speed), accel * dt);
    let step = speed * dt;
    if (clearingMode === 'arrive' && bd !== null) {
      if (step >= bd || bd < 0.03) {
        step = Math.max(0, bd);
        speed = 0;
        clearingMode = 'seated';
        walking = false;
        placeStars(eyeY);
        if (!arrivedSent) { arrivedSent = true; if (opts.onArrived) opts.onArrived(); }
      }
    }
    if (step > 0) {
      distance += step;
      for (const s of segs) { s.z0 += step; s.piece.group.position.z = s.z0; }
      if (clipped) { const c = clearingSeg(); if (c) clip.constant = -c.z0; }
      groundTex.offset.y -= step / GROUND_REPEAT_M;
      pathTex.offset.y -= step / 5;
      if (bigTree.visible) { bigTree.position.z += step; if (bigTree.position.z > 30) bigTree.visible = false; }
      if (rock.visible) { rock.position.z += step; if (rock.position.z > 30) rock.visible = false; }
      fill();
    }
    creekTex.offset.y -= (step / 6) - dt * 0.09;   // the water runs toward you, a little faster than the bank

    // fades
    const ease = (from, to, rate) => from + (to - from) * Math.min(1, dt * rate);
    shown.path = ease(shown.path, target.path, 0.5);
    pathMat.opacity = shown.path;
    shown.sun = ease(shown.sun, target.sun, 0.7);
    if (view && view.sun !== null && view.sun !== undefined) shown.sunLevel = view.sun;
    else shown.sunLevel = ease(shown.sunLevel, 0, 0.8);
    const sunSize = 13 + 27 * shown.sunLevel;     // metres across at 150 m: about 5 to 15 degrees with its halo
    sun.scale.set(sunSize, sunSize, 1);
    sun.material.opacity = shown.sun * (0.82 + 0.18 * shown.sunLevel);
    sun.visible = sun.material.opacity > 0.004;

    shown.skyStars = ease(shown.skyStars, target.skyStars, 0.25);
    starField.material.opacity = Math.min(1, shown.skyStars * (0.35 + 0.65 * cur.stars));
    starField.visible = starField.material.opacity > 0.01;

    // the two stars: the session gives the brightness during a set or a spoken line
    let wantL = 0;
    let wantR = 0;
    const mode = target.stars2;
    if (mode === 'even') { wantL = 0.62; wantR = 0.62; }
    else if (mode === 'dim') { wantL = 0.3; wantR = 0.3; }
    else if (mode === 'set') { wantL = 0.16; wantR = 0.16; }
    const live = view && view.stars && (view.stars.set || view.stars.line);
    if (live && mode !== 'off') {
      const base = mode === 'set' ? 0.16 : mode === 'dim' ? 0.3 : 0.4;
      wantL = base + (1 - base) * view.stars.L;
      wantR = base + (1 - base) * view.stars.R;
      // the swell comes straight from the session clock; only the resting level is eased
      shown.L = wantL;
      shown.R = wantR;
    } else {
      const rate = 1000 / Math.max(300, target.starsMs) * 2.2;
      shown.L = ease(shown.L, wantL, rate);
      shown.R = ease(shown.R, wantR, rate);
    }
    for (const side of ['L', 'R']) {
      const b = shown[side];
      const s = stars[side];
      s.material.opacity = Math.min(1, b);
      const size = 5 + 13 * b;
      s.scale.set(size, size, 1);
      s.visible = b > 0.004;
    }
  }

  resetToEdge();

  return {
    group, apply, update, setPanorama,
    /** For making a reference picture: the live sun and stars are hidden for one render. */
    hideLive() { sun.visible = false; stars.L.visible = false; stars.R.visible = false; },
    get info() {
      return { distance, speed, walking, clearingMode, bench: benchDistance(), tod: todName, far: cur.far, segs: segs.map((s) => [s.piece.kind, Math.round(s.z0 * 10) / 10]), stars: { L: shown.L, R: shown.R, lx: stars.L.position.x, ly: stars.L.position.y, lz: stars.L.position.z }, sun: { level: shown.sunLevel, shown: shown.sun }, path: shown.path, eyeY, photo: photoOn };
    },
  };
}

export const WORLD = { TILE, CLEARING_LEN, BENCH_IN, HOLD_AT };
