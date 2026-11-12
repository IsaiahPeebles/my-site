// Contact marks in 3D: each flat mark (in, IP, </>) becomes a thick one that
// floats, swivels and breathes under the pointer. main.js loads this lazily; the flat SVG marks stay
// on screen until the first frame is drawn, and stay for good if WebGL fails.
// The marks are read from the SVGs, so the HTML is the one source.
import * as THREE from "./vendor/three.module.min.js";

const TEX = 512; // texture size in px
const SANS = '"Schibsted Grotesk", system-ui, sans-serif';
const SERIF = '"Literata", Georgia, serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

function texture(draw) {
  const c = document.createElement("canvas");
  c.width = c.height = TEX;
  const ctx = c.getContext("2d");
  ctx.translate(TEX / 2, TEX / 2);
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// The mark in white on clear; each layer's material tints it
function markTexture(text, kind) {
  return texture((ctx) => {
    ctx.font = {
      sans: `700 ${TEX * 0.6}px ${SANS}`,
      code: `600 ${TEX * 0.38}px ${MONO}`,
      serif: `600 ${TEX * 0.56}px ${SERIF}`,
    }[kind];
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, TEX * 0.03);
  });
}

function buildCoin(link, index) {
  const main = link.classList.contains("seal--main");
  const markEl = link.querySelector(".seal-mark");
  const kind = markEl.classList.contains("seal-mark--sans")
    ? "sans"
    : markEl.classList.contains("seal-mark--code")
      ? "code"
      : "serif";

  // shortcut: thickness is a stack of flat copies, not a true extrusion; it
  // holds up to about 45 degrees of swivel. Use real text geometry if the
  // marks ever need to spin all the way round.
  const group = new THREE.Group();
  const map = markTexture(markEl.textContent, kind);
  const material = (color) => new THREE.MeshBasicMaterial({ map, color, alphaTest: 0.5 });
  const front = material(main ? 0xffe14d : 0xffffff);
  const side = material(main ? 0x8f7800 : 0x6f6f6f);
  const plane = new THREE.PlaneGeometry(2, 2);
  const LAYERS = 18;
  const depth = 0.26; // of a unit half-width; the group is scaled to the mark
  for (let i = 0; i < LAYERS; i++) {
    const mesh = new THREE.Mesh(plane, i === LAYERS - 1 ? front : side);
    mesh.position.z = (i / (LAYERS - 1) - 0.5) * depth;
    group.add(mesh);
  }

  const coin = { link, group, box: link.querySelector("svg"), hover: 0, hovered: false, phase: index * 2.1 };
  const set = (on) => () => (coin.hovered = on);
  link.addEventListener("pointerenter", set(true));
  link.addEventListener("pointerleave", set(false));
  link.addEventListener("focus", set(true));
  link.addEventListener("blur", set(false));
  return coin;
}

export async function start(list) {
  await Promise.all([
    document.fonts.load(`600 40px ${SANS}`),
    document.fonts.load(`600 40px ${SERIF}`),
  ]).catch(() => {});

  const canvas = document.createElement("canvas");
  canvas.className = "seals-3d";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  // One world unit is one CSS pixel, so coins sit exactly on their links
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
  const coins = [...list.querySelectorAll(".seal")].map(buildCoin);
  coins.forEach((coin) => scene.add(coin.group));
  list.append(canvas);

  const pointer = { x: 0, y: 0, active: false };
  function layout() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(box.width, box.height, false);
    camera.left = -box.width / 2;
    camera.right = box.width / 2;
    camera.top = box.height / 2;
    camera.bottom = -box.height / 2;
    camera.updateProjectionMatrix();
    coins.forEach((coin) => {
      const r = coin.box.getBoundingClientRect();
      coin.x = r.left + r.width / 2 - box.left - box.width / 2;
      coin.y = box.height / 2 - (r.top + r.height / 2 - box.top);
      coin.radius = r.width / 2;
    });
  }
  layout();
  new ResizeObserver(layout).observe(list);

  list.addEventListener("pointermove", (e) => {
    const box = canvas.getBoundingClientRect();
    pointer.x = e.clientX - box.left - box.width / 2;
    pointer.y = box.height / 2 - (e.clientY - box.top);
    pointer.active = true;
  });
  list.addEventListener("pointerleave", () => (pointer.active = false));

  let frame = 0;
  let visible = true;
  let shown = false;
  function render(now) {
    const t = now / 1000;
    coins.forEach((coin) => {
      const { group, radius, phase } = coin;
      coin.hover += ((coin.hovered ? 1 : 0) - coin.hover) * 0.12;
      // Float and swivel on their own; lean toward the pointer when it is near
      let ry = Math.sin(t * 0.8 + phase) * 0.55;
      let rx = Math.sin(t * 0.6 + phase * 1.7) * 0.2;
      if (pointer.active) {
        ry = ry * 0.4 + THREE.MathUtils.clamp((pointer.x - coin.x) / 260, -0.7, 0.7);
        rx = rx * 0.4 - THREE.MathUtils.clamp((pointer.y - coin.y) / 260, -0.5, 0.5);
      }
      group.rotation.y += (ry - group.rotation.y) * 0.08;
      group.rotation.x += (rx - group.rotation.x) * 0.08;
      group.position.set(coin.x, coin.y + Math.sin(t * 1.1 + phase) * radius * 0.07, 0);
      // Breathing: a slow swell and release while hovered or focused
      const breath = coin.hover * (0.05 + 0.045 * Math.sin(t * 3));
      group.scale.setScalar(radius * (1 + breath));
    });
    renderer.render(scene, camera);
    if (!shown) {
      shown = true;
      list.classList.add("is-3d");
    }
    frame = visible && !document.hidden ? requestAnimationFrame(render) : 0;
  }

  const wake = () => {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(render);
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  }).observe(list);
  document.addEventListener("visibilitychange", wake);
  wake();
}
