// The home page's 3D: one object per project, and turning each one into its demo.
import * as THREE from "./vendor/three.module.min.js";
export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const W = 2.4, H = (W * 840) / 1442, A = "assets/projects/", D = 9, FOV = 28;

// Calls frame forever. One bad frame is logged and skipped, so the name keeps moving whatever happens to the 3D.
function loop(frame) {
  let last = performance.now(), told = false;
  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    try { frame(now / 1000, dt); } catch (e) { if (!told) console.error(e); told = true; }
  };
  requestAnimationFrame(tick);
}

// No WebGL: the same places and sizes, with the demos as plain flat videos
function flatStage(canvas) {
  const els = ["open-library-docs-site", "amd-zen5-cover", "mdn-docs-metrics-dashboard"].map((n) => {
    const film = n !== "amd-zen5-cover", el = document.createElement(film ? "video" : "img");
    if (film) { Object.assign(el, { muted: true, loop: true, playsInline: true, poster: A + n + ".jpg", src: A + n + ".mp4" }); if (!reduced) el.play().catch(() => {}); }
    else { el.src = A + n + ".jpg"; el.alt = ""; }
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = "position:fixed;left:0;top:0;z-index:1;pointer-events:none;height:auto;display:none";
    canvas.after(el); return el;
  });
  return {
    scene: {},
    get vw() { return document.documentElement.clientWidth; }, get vh() { return innerHeight; },
    place(i, { x, y, w }) {
      const e = els[i].style, book = i === 1; if (book) w *= 0.42; // the cover is tall, the videos are wide
      e.display = w > 2 ? "block" : "none"; e.width = w + "px";
      e.transform = `translate(${x - w / 2}px, ${y - (w * (book ? 1178 / 918 : 840 / 1442)) / 2}px)`;
    },
    edge() {},
    fade(k) { els.forEach((e) => (e.style.opacity = k)); },
    run: loop,
  };
}

export function createStage(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return flatStage(canvas); }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.z = D;

  // Soft studio light, like a product photo: a big panel above, strips at the sides
  const room = new THREE.Scene();
  const panel = (w, h, x, y, z, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  panel(8, 5, 0, 7, 2, 6); panel(1.5, 8, -7, 1, 2, 7); panel(1.5, 8, 7, 0, 0, 3); panel(9, 5, 0, 1, 9, 2.6);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.03).texture; scene.environmentIntensity = 0.6;
  const rim = new THREE.DirectionalLight(0xffffff, 0); rim.position.set(-5, 0.5, -2.2); scene.add(rim);
  const rim2 = rim.clone(); rim2.position.x = 5; scene.add(rim2);

  const loader = new THREE.TextureLoader();
  const prep = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const paper = std({ color: 0xdedede, roughness: 0.75 });
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const face = (map, glow = 0) => { const m = std({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow, roughness: 0.6 }); m.userData.glow = glow; return m; };
  const film = (name) => {
    const v = document.createElement("video");
    Object.assign(v, { src: A + name + ".mp4", muted: true, loop: true, playsInline: true, preload: "auto" });
    if (!reduced) v.play().catch(() => {});
    return { v, t: prep(new THREE.VideoTexture(v)), still: prep(loader.load(A + name + ".jpg")) };
  };

  function rig(lie, lean) { // outer: where it sits. lean: camera looks down. turn: turntable. flat: lying or standing
    const outer = new THREE.Group(), tip = new THREE.Group(), turn = new THREE.Group(), flat = new THREE.Group();
    outer.add(tip); tip.add(turn); turn.add(flat); scene.add(outer);
    return { outer, tip, turn, flat, lie, lean, yaw: 0.6, goal: 0, open: 0 };
  }

  // 1. Docs site: a stack of its own pages
  const docs = rig(-Math.PI / 2, 0.55), dv = film("open-library-docs-site"), pages = [];
  ["docs-errors-guide", "docs-api-reference", "docs-quickstart", "docs-home", null].forEach((n) => {
    const f = face(n ? prep(loader.load(A + n + "-small.jpg")) : dv.still);
    const p = box(W, H, 0.02, [paper, paper, paper, paper, f, paper]); docs.flat.add(p); pages.push(p);
  });
  docs.faces = pages.map((p) => p.material[4]); docs.video = dv.v; docs.film = dv;
  docs.pose = (o) => { const g = 0.3 * (1 - smooth(0, 0.75, o)) + 0.021; pages.forEach((p, i) => (p.position.z = (i - 4) * g + 0.6 * (1 - o))); };

  // 2. AMD guide: a thick printed book
  const guide = rig(0, 0.14), bw = 1.39, bh = 1.78, bd = 0.34;
  const draw = (w, h, fn) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const t = prep(new THREE.CanvasTexture(c)); fn(c.getContext("2d")); return t; };
  const cover = prep(loader.load(A + "amd-zen5-cover.jpg"));
  const edge = draw(128, 8, (g) => { for (let x = 0; x < 128; x++) { const v = 190 + Math.random() * 55; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 8); } });
  const leaf = std({ map: edge, roughness: 0.9 }), cf = face(cover);
  const block = box(bw - 0.05, bh - 0.05, bd - 0.05, [leaf, paper, paper, paper, paper, paper]);
  const front = box(bw, bh, 0.025, [paper, paper, paper, paper, cf, paper]); front.position.z = bd / 2;
  const back = box(bw, bh, 0.025, paper); back.position.z = -bd / 2;
  const label = draw(196, 1024, (g) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 196, 1024); g.fillStyle = "#000"; g.translate(98, 512); g.rotate(Math.PI / 2); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 52px Georgia, serif"; g.fillText("Software Optimization Guide", 0, 0); });
  const spine = box(0.025, bh, bd, [paper, std({ map: label, roughness: 0.75 }), paper, paper, paper, paper]); spine.position.x = -bw / 2;
  guide.flat.add(block, front, back, spine); guide.faces = [cf]; guide.pose = () => {}; guide.k = 0.82;

  // 3. Dashboard: MDN issues closed per week (read off the dashboard's throughput chart), standing on the screen
  const dash = rig(-Math.PI / 2, 0.5), mv = film("mdn-docs-metrics-dashboard");
  const glass = std({ color: 0x1a1a1c, roughness: 0.25, metalness: 0.6 }), sf = face(mv.still, 0.55);
  const slab = box(W, H, 0.07, [glass, glass, glass, glass, sf, glass]); slab.position.z = -0.035; dash.flat.add(slab);
  const tall = std({ color: 0xffffff, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.35 });
  const grey = std({ color: 0x77777c, metalness: 0.3, roughness: 0.4 });
  const bars = [15, 24, 29, 62, 32, 26, 15, 30, 20, 21, 28, 18, 8, 7].map((n, i) => {
    const b = box(0.1, 0.34, 1, n === 62 ? tall : grey); b.position.set((i - 6.5) * 0.158, 0, 0); b.userData.h = n / 55; dash.flat.add(b); return b;
  });
  dash.faces = [sf]; dash.video = mv.v; dash.film = mv;
  dash.pose = (o) => { bars.forEach((b) => { const h = b.userData.h * (1 - smooth(0, 0.6, o)); b.visible = h > 0.004; b.scale.z = Math.max(h, 0.001); b.position.z = h / 2; }); slab.position.z = -0.035 - 0.35 * (1 - o); bars.forEach((b) => (b.position.z -= 0.35 * (1 - o))); };

  const objects = [docs, guide, dash];
  let vw = 1, vh = 1;
  const size = () => { vw = document.documentElement.clientWidth; vh = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(vw, vh, false); camera.aspect = vw / vh; camera.updateProjectionMatrix(); };
  addEventListener("resize", size); size();

  return {
    scene,
    get vw() { return vw; }, get vh() { return vh; },
    // x, y: centre in px. w: width in px of the open demo. open: 0 object, 1 demo
    place(i, { x, y, w, open = 0 }) {
      const o = objects[i], wpp = (2 * D * Math.tan((FOV * Math.PI) / 360)) / vh;
      o.outer.visible = w > 2; if (!o.outer.visible) return;
      if (open > 0.001 && o.open <= 0.001) { o.goal = Math.round(o.yaw / (2 * Math.PI)) * 2 * Math.PI; }
      if (o.film) { const m = o.faces.at(-1), playing = open > 0.45 && !reduced && o.video.readyState > 1; const map = playing ? o.film.t : o.film.still; if (m.map !== map) { if (playing) o.video.currentTime = 0; m.map = m.emissiveMap = map; m.needsUpdate = true; /* video needs its own shader, or it looks washed out */ } }
      o.open = open;
      o.outer.position.set((x - vw / 2) * wpp, -(y - vh / 2) * wpp, 0);
      o.outer.scale.setScalar(((w * wpp) / W) * (o.k ? lerp(1.05, o.k, open) : 1));
      o.tip.rotation.x = o.lean * (1 - open); o.turn.rotation.y = o === guide ? Math.sin(o.yaw) * 0.8 * (1 - open) : lerp(o.yaw, o.goal, open); o.flat.rotation.x = o.lie * (1 - open);
      o.pose(open);
      for (const f of o.faces) { f.emissiveIntensity = lerp(f.userData.glow, o.video ? 1 : 0.9, open); f.color.setScalar(1 - open); }
    },
    edge(k) { rim.intensity = rim2.intensity = k; },
    fade(k, color) { canvas.style.opacity = k; canvas.style.filter = color > 0.995 ? "none" : `grayscale(${1 - color})`; },
    run(frame) {
      let was = true; // stop drawing once nothing is on screen, to save battery
      loop((t, dt) => {
        for (const o of objects) if (!reduced) o.yaw += dt * 0.32 * (1 - o.open);
        frame(t, dt);
        const on = objects.some((o) => o.outer.visible); if (on || was) renderer.render(scene, camera); was = on;
      });
    },
  };
}
// p: 0 huge, 1 tucked into the corner
export function nameAt(el, p, y0) {
  const big = parseFloat(getComputedStyle(el).fontSize), s = lerp(1, 19 / big, p);
  el.style.transform = `translate(0, ${lerp(y0, 21, p)}px) scale(${s})`;
}
