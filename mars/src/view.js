// The picture: the world, the guide's light and speech bubble, the fade to the real room, and
// controller and head input. It works the same in the headset and in the on-screen preview.
// It holds no session logic: it reports input, and draws what the session says.

import * as THREE from 'three';
import { PANEL_W, PANEL_H, drawPanel } from './panel.js';
import { createWorld } from './world.js';
import { createGestureDetector } from './core/gesture.js';

const errText = (e) => String((e && e.message) || e);
const PANEL = { w: 1.2, y: 0.86, z: -1.45, rx: -0.25 };
const GUIDE = { x: -0.66, y: 1.3, z: -1.38, size: 0.26 };
const HOLD_STOP_MS = 800;
const HOLD_GRIP_MS = 1000;

function buildGuide() {
  const mk = (draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mk((g) => {
      const rad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      rad.addColorStop(0, 'rgba(255,248,230,1)');
      rad.addColorStop(0.2, 'rgba(255,238,200,1)');
      rad.addColorStop(0.34, 'rgba(255,214,150,0.9)');
      rad.addColorStop(0.6, 'rgba(255,186,110,0.3)');
      rad.addColorStop(1, 'rgba(255,170,90,0)');
      g.fillStyle = rad;
      g.fillRect(0, 0, 256, 256);
    }),
    transparent: true, depthWrite: false, depthTest: false, fog: false,
  }));
  glow.renderOrder = 955;
  const eyes = new THREE.Sprite(new THREE.SpriteMaterial({
    map: mk((g) => {
      g.fillStyle = 'rgba(92,58,30,0.9)';
      for (const x of [110, 146]) { g.beginPath(); g.ellipse(x, 122, 6.5, 9.5, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = 'rgba(92,58,30,0.75)';
      g.lineWidth = 3.5;
      g.lineCap = 'round';
      g.beginPath(); g.arc(128, 136, 12, Math.PI * 0.2, Math.PI * 0.8); g.stroke();
    }),
    transparent: true, depthWrite: false, depthTest: false, fog: false,
  }));
  eyes.renderOrder = 956;
  const group = new THREE.Group();
  group.add(glow, eyes);
  return { group, glow, eyes };
}

/**
 * handlers: onInput(kind, value), frame(dtMs) → the session's view for this frame,
 *           onVisibility(state), onEnd(), onProblem(text)
 */
export function createView(handlers) {
  let renderer = null;
  let scene, camera, rig, worldGroup, world, veil, veilMat, panel, panelTex, panelCtx, guide;
  const gripMarkers = [];
  let session = null;
  let preview = null;         // { host, onResize }
  let opacity = 0;
  const fade = { active: false, from: 0, to: 0, t0: 0, dur: 1 };
  const held = {};            // per hand: button states and hold timers
  const stick = { x: { dir: 0, next: 0 }, y: { dir: 0, next: 0 } };
  let lastT = 0;
  let lastFrameWall = 0;
  let panelSig = '';
  let panelShown = 0;
  let panelWanted = false;
  let worldOpts = {};
  const gesture = createGestureDetector();
  const head = { pos: new THREE.Vector3(0, 1.2, 0), quat: new THREE.Quaternion(), yaw: 0, pitch: 0 };
  const fwd = new THREE.Vector3();
  const look = { yaw: 0, pitch: 0, dragging: false, x: 0, y: 0 };
  let yawTrack = [];
  let frames = 0;

  function init() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.xr.enabled = true;
    renderer.localClippingEnabled = true;
    renderer.domElement.id = 'xrCanvas';
    renderer.domElement.style.display = 'none';
    document.body.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 600);
    camera.position.set(0, 1.2, 0);
    rig = new THREE.Group();   // lowered as a whole when the headset has no floor-level tracking
    scene.add(rig);
    worldGroup = new THREE.Group();
    rig.add(worldGroup);
    world = createWorld(scene, { ...worldOpts, onArrived: () => handlers.onInput('arrived') });
    worldGroup.add(world.group);
    if (worldOpts.panorama) {
      new THREE.TextureLoader().load(worldOpts.panorama, (tex) => world.setPanorama(tex), undefined, () => handlers.onProblem('The photo backdrop did not load: ' + worldOpts.panorama));
    }

    // The veil fades the whole place to the real room. It is drawn after the world and
    // multiplies colour and alpha by the world's opacity, so at 0 only passthrough is left.
    // The bubble, the guide and the controller shapes are drawn after it and are not faded.
    veilMat = new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 1, depthTest: false, depthWrite: false, side: THREE.BackSide, fog: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    });
    veil = new THREE.Mesh(new THREE.SphereGeometry(60, 16, 12), veilMat);
    veil.renderOrder = 900;
    veil.frustumCulled = false;
    scene.add(veil);

    const pc = document.createElement('canvas');
    pc.width = PANEL_W;
    pc.height = PANEL_H;
    panelCtx = pc.getContext('2d');
    panelTex = new THREE.CanvasTexture(pc);
    panelTex.colorSpace = THREE.SRGBColorSpace;
    panelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    panel = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.w * PANEL_H / PANEL_W), new THREE.MeshBasicMaterial({ map: panelTex, transparent: true, depthTest: false, depthWrite: false, fog: false, opacity: 0 }));
    panel.renderOrder = 950;
    panel.position.set(0, PANEL.y, PANEL.z);
    panel.rotation.x = PANEL.rx;
    rig.add(panel);

    guide = buildGuide();
    guide.group.position.set(GUIDE.x, GUIDE.y, GUIDE.z);
    rig.add(guide.group);

    for (let i = 0; i < 2; i++) {
      const grip = renderer.xr.getControllerGrip(i);
      const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.11, 12), new THREE.MeshBasicMaterial({ color: 0x8fa3b8, transparent: true, depthTest: false, fog: false }));
      marker.rotation.x = Math.PI / 2;
      marker.renderOrder = 960;
      gripMarkers.push(marker);
      grip.add(marker);
      scene.add(grip);
    }
    applyOpacity();
  }

  function applyOpacity() {
    const shown = opacity > 0.001;
    worldGroup.visible = shown;
    veil.visible = shown && opacity < 0.999;
    veilMat.opacity = opacity;
    for (const m of gripMarkers) m.visible = !!session && opacity > 0.5;   // stand-ins while the real controllers are hidden
  }

  function fadeTo(to, ms) {
    if (!ms || ms < 20) { opacity = to; fade.active = false; applyOpacity(); return; }
    fade.active = true;
    fade.from = opacity;
    fade.to = to;
    fade.t0 = performance.now();
    fade.dur = ms;
  }

  /** A scene change from the session. changes: what changed; all: the whole scene; ms: how fast, when given. */
  function applyScene(changes, all, ms) {
    if (!renderer) return;
    if ('place' in changes && changes.place === 'edge' && opacity > 0.5 && all.visor === 'on' && frames > 2) {
      // going back to the start is a cut, so it happens behind a short dip
      const was = opacity;
      opacity = Math.min(was, 0.02);
      applyOpacity();
      fadeTo(1, 1800);
    }
    if ('place' in changes && changes.place !== 'edge' && world.info.photo && opacity > 0.5 && all.visor === 'on') {
      // leaving the photo for the built forest is a cut too, so it also happens behind a short dip
      opacity = Math.min(opacity, 0.02);
      applyOpacity();
      fadeTo(1, 1800);
    }
    world.apply(changes, all, ms);
    if ('visor' in changes) fadeTo(changes.visor === 'on' ? 1 : 0, ms === null || ms === undefined ? 2500 : ms);
  }

  function stickAxis(axis, value, now, kind) {
    const dir = value > 0.6 ? 1 : value < -0.6 ? -1 : 0;
    if (dir === 0) { axis.dir = 0; return; }
    if (dir !== axis.dir) { axis.dir = dir; axis.next = now + 420; handlers.onInput(kind, dir); }
    else if (now >= axis.next) { axis.next = now + 200; handlers.onInput(kind, dir); }
  }

  function pollInput(now) {
    let sx = 0;
    let sy = 0;
    for (const src of session.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const hand = src.handedness || 'none';
      const h = held[hand] || (held[hand] = { b: [], since: {}, fired: {} });
      const cur = [];
      for (let i = 0; i < gp.buttons.length; i++) cur.push(!!gp.buttons[i].pressed);
      // A or X: pause, at once
      if (cur[4] && !h.b[4]) handlers.onInput('pause');
      // B or Y: stop, when held
      // grip: "no" at once (sent by the squeeze event), and "the woods don't feel right" when held
      for (const [i, ms, kind] of [[5, HOLD_STOP_MS, 'stop'], [1, HOLD_GRIP_MS, 'notWoods']]) {
        if (cur[i] && !h.b[i]) { h.since[i] = now; h.fired[i] = false; }
        if (cur[i] && !h.fired[i] && now - h.since[i] >= ms) { h.fired[i] = true; handlers.onInput(kind); }
      }
      h.b = cur;
      const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] || 0;
      const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] || 0;
      if (Math.abs(ax) > Math.abs(sx)) sx = ax;
      if (Math.abs(ay) > Math.abs(sy)) sy = ay;
    }
    stickAxis(stick.x, sx, now, 'stickX');
    stickAxis(stick.y, sy, now, 'stickY');
  }

  function readHead(nowWall, v) {
    const cam = session ? renderer.xr.getCamera() : camera;
    try {
      head.pos.setFromMatrixPosition(cam.matrixWorld);
      head.quat.setFromRotationMatrix(cam.matrixWorld);
    } catch (e) { return; }
    fwd.set(0, 0, -1).applyQuaternion(head.quat);
    head.pitch = THREE.MathUtils.radToDeg(Math.asin(Math.max(-1, Math.min(1, fwd.y))));
    head.yaw = THREE.MathUtils.radToDeg(Math.atan2(fwd.x, -fwd.z));
    if (session) {
      const g = gesture.feed(nowWall, head.pitch, head.yaw);
      if (g) handlers.onInput(g);
    }
    // during a resting set: is the head swinging with the stars? (more than about 10 degrees each way)
    if (v && v.stars && v.stars.set) {
      yawTrack.push({ t: nowWall, y: head.yaw });
      while (yawTrack.length && nowWall - yawTrack[0].t > 4000) yawTrack.shift();
      if (yawTrack.length > 8 && nowWall - yawTrack[0].t > 2500) {
        let lo = 999;
        let hi = -999;
        for (const s of yawTrack) { if (s.y < lo) lo = s.y; if (s.y > hi) hi = s.y; }
        if (hi - lo > 20 && hi - lo < 180) { yawTrack = []; handlers.onInput('headTurn'); }
      }
    } else if (yawTrack.length) yawTrack = [];
  }

  function onFrame(time) {
    const dt = lastT ? Math.min(250, time - lastT) : 0;
    lastT = time;
    const nowWall = performance.now();
    lastFrameWall = nowWall;
    frames += 1;
    let v = null;
    try {
      if (session && session.visibilityState === 'visible') pollInput(nowWall);
      if (fade.active) {
        const k = Math.min(1, (nowWall - fade.t0) / fade.dur);
        opacity = fade.from + (fade.to - fade.from) * (k * k * (3 - 2 * k));
        if (k >= 1) fade.active = false;
        applyOpacity();
      }
      v = handlers.frame(dt);
      readHead(nowWall, v);
      if (!session) {
        camera.rotation.set(0, 0, 0);
        camera.rotateY(-look.yaw);
        camera.rotateX(look.pitch);
      }
      world.update((dt / 1000) * (v && v.timeScale ? v.timeScale : 1), v, { y: head.pos.y - rig.position.y });

      // the bubble
      const sig = v ? JSON.stringify([v.bubble, v.scene && v.scene.card, v.name]) : '';
      if (sig !== panelSig) {
        panelSig = sig;
        panelWanted = v ? drawPanel(panelCtx, v) : false;
        panelTex.needsUpdate = true;
      }
      const k = Math.min(1, dt / (panelWanted ? 180 : 420));
      panelShown += ((panelWanted ? 1 : 0) - panelShown) * k;
      panel.material.opacity = panelShown;
      panel.visible = panelShown > 0.01;

      // the guide: a little brighter while speaking, low and quiet during a star set
      const speaking = !!(v && v.bubble && v.bubble.speaking);
      const inSet = !!(v && v.stars && v.stars.set);
      const bob = Math.sin(nowWall / 1300) * 0.012;
      guide.group.position.set(GUIDE.x, GUIDE.y + bob, GUIDE.z);
      const size = GUIDE.size * (speaking ? 1.06 + 0.05 * Math.sin(nowWall / 170) : 1);
      guide.glow.scale.setScalar(size);
      guide.eyes.scale.setScalar(size);
      const want = inSet ? 0.22 : 1;
      guide.glow.material.opacity += (want - guide.glow.material.opacity) * Math.min(1, dt / 500);
      guide.eyes.material.opacity = guide.glow.material.opacity;
    } catch (e) {
      handlers.onProblem('frame error: ' + errText(e));
    }
    renderer.render(scene, camera);
    if (window.__MARS_PROBE) {
      try {
        const gl = renderer.getContext();
        const px = new Uint8Array(4);
        gl.readPixels(Math.floor(gl.drawingBufferWidth * 0.06), Math.floor(gl.drawingBufferHeight * 0.8), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        window.__MARS_PROBE({ rgba: Array.from(px), opacity, world: world.info, panel: panelShown, head: { yaw: head.yaw, pitch: head.pitch, y: head.pos.y }, guide: guide.glow.material.opacity, set: !!(v && v.stars && v.stars.set) });
      } catch (e) { /* ignore */ }
    }
  }

  /** opts: { renderScale, starAzimuthDeg, starElevationDeg, walkSpeed } */
  async function begin(xrSession, opts = {}) {
    worldOpts = opts;
    init();
    session = xrSession;
    renderer.domElement.style.display = 'none';
    try { renderer.xr.setFramebufferScaleFactor(Math.min(1.5, Math.max(0.7, Number(opts.renderScale) || 1))); } catch (e) { /* keep the default */ }
    let refType = 'local-floor';
    try { await session.requestReferenceSpace('local-floor'); } catch (e) { refType = 'local'; }
    renderer.xr.setReferenceSpaceType(refType);
    rig.position.y = refType === 'local' ? -1.2 : 0;
    await renderer.xr.setSession(session);
    opacity = 0;
    fade.active = false;
    applyOpacity();
    lastT = 0;
    frames = 0;
    lastFrameWall = performance.now();
    for (const k of Object.keys(held)) delete held[k];
    session.addEventListener('selectstart', () => handlers.onInput('primary'));
    session.addEventListener('squeezestart', () => handlers.onInput('secondary'));
    session.addEventListener('visibilitychange', () => handlers.onVisibility(session.visibilityState));
    session.addEventListener('end', () => {
      renderer.setAnimationLoop(null);
      session = null;
      handlers.onEnd();
    });
    renderer.setAnimationLoop(onFrame);
    let size = null;
    try { const bl = session.renderState.baseLayer; size = bl ? [bl.framebufferWidth, bl.framebufferHeight] : null; } catch (e) { /* ignore */ }
    return { refType, blendMode: session.environmentBlendMode || 'unknown', frameRate: session.frameRate || null, framebuffer: size };
  }

  /** The same picture on the page, for looking at it without the headset. host: an element to hold the canvas. */
  function beginPreview(host, opts = {}) {
    worldOpts = opts;
    init();
    const el = renderer.domElement;
    host.appendChild(el);
    el.style.display = 'block';
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.touchAction = 'none';
    const resize = () => {
      const w = Math.max(320, host.clientWidth);
      const h = Math.max(180, host.clientHeight);
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w / h < 1 ? 82 : 66;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    const down = (e) => { look.dragging = true; look.x = e.clientX; look.y = e.clientY; };
    const move = (e) => {
      if (!look.dragging) return;
      look.yaw += (e.clientX - look.x) * 0.004;
      look.pitch = Math.max(-0.9, Math.min(0.9, look.pitch + (e.clientY - look.y) * 0.004));
      look.x = e.clientX;
      look.y = e.clientY;
    };
    const up = () => { look.dragging = false; };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    preview = { host, off: () => { window.removeEventListener('resize', resize); el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); } };
    rig.position.y = 0;
    look.yaw = 0;
    look.pitch = 0;
    opacity = 0;
    fade.active = false;
    applyOpacity();
    lastT = 0;
    frames = 0;
    renderer.setAnimationLoop(onFrame);
  }

  function end() {
    if (session) { session.end().catch(() => {}); return; }
    if (preview) {
      renderer.setAnimationLoop(null);
      preview.off();
      renderer.domElement.style.display = 'none';
      document.body.appendChild(renderer.domElement);
      preview = null;
      handlers.onEnd();
    }
  }

  return {
    begin, beginPreview, end, applyScene,
    setLook(yaw, pitch) { look.yaw = yaw; look.pitch = pitch; },
    /**
     * Six square pictures of the place from the seated eye, for making a 360-degree reference.
     * Preview only. Order: +x, -x, +y, -y, +z, -z. The bubble, the guide and the live sun are left out.
     */
    captureCube(size, eyeY = 1.2) {
      if (!preview) return null;
      const faces = [[1, 0, 0, 0, 1, 0], [-1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, 1, 0], [0, 0, -1, 0, 1, 0]];
      const keep = { fov: camera.fov, aspect: camera.aspect, w: renderer.domElement.width, h: renderer.domElement.height, pr: renderer.getPixelRatio(), panel: panel.visible, guide: guide.group.visible, veil: veil.visible };
      renderer.setPixelRatio(1);
      renderer.setSize(size, size, false);
      camera.fov = 90;
      camera.aspect = 1;
      camera.updateProjectionMatrix();
      panel.visible = false;
      guide.group.visible = false;
      veil.visible = false;
      world.hideLive();
      const out = [];
      for (const [fx, fy, fz, ux, uy, uz] of faces) {
        camera.position.set(0, eyeY, 0);
        camera.up.set(ux, uy, uz);
        camera.lookAt(fx, eyeY + fy, fz);
        renderer.render(scene, camera);
        out.push(renderer.domElement.toDataURL('image/png'));
      }
      camera.up.set(0, 1, 0);
      camera.fov = keep.fov;
      camera.aspect = keep.aspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(keep.pr);
      renderer.setSize(Math.round(keep.w / keep.pr), Math.round(keep.h / keep.pr), false);
      panel.visible = keep.panel;
      guide.group.visible = keep.guide;
      veil.visible = keep.veil;
      return out;
    },
    /** Forget head movement so far, so a nod made while listening is not taken as an answer. */
    resetGesture() { gesture.reset(); },
    get active() { return !!session || !!preview; },
    get inHeadset() { return !!session; },
    get visible() { return !!session && session.visibilityState === 'visible'; },
    get frameRate() { return session && session.frameRate ? session.frameRate : null; },
    get speed() { return world ? world.info.speed : 0; },
    get info() { return world ? world.info : null; },
    msSinceFrame() { return performance.now() - lastFrameWall; },
  };
}
