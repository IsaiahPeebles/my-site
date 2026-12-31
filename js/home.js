// Home page: the name shrinks into the corner, and scrolling picks the project on stage.
import { createStage, clamp, smooth, lerp, nameAt, reduced } from "./stage.js?v=1";
const s = createStage(document.getElementById("c")), name = document.querySelector(".name"), work = document.getElementById("projects");
const items = [...work.querySelectorAll("li")], btns = items.map((li) => li.querySelector("button"));
const STEP = 0.85; // screens of scrolling per project
let sel = -1, shown = 0, since = 0, wasIn = false, k = 1, open = 0;
btns.forEach((b, i) => (b.onclick = () => scrollTo({ top: work.offsetTop + (i + 0.45) * STEP * innerHeight, behavior: reduced ? "auto" : "smooth" })));
s.run((t, dt) => {
  const { vw, vh } = s, phone = vw < 704, y = scrollY, top = work.offsetTop, now = performance.now();
  // reduced motion: the name and object jump to their places instead of following the scroll
  nameAt(name, reduced ? +(y > 40) : smooth(0, vh * 0.6, y), phone ? 104 : 76);
  const next = clamp(Math.floor((y - top) / (STEP * vh)), 0, 2);
  if (next !== sel) { sel = next; items.forEach((li, n) => { li.classList.toggle("on", n === sel); btns[n].setAttribute("aria-expanded", n === sel); }); }
  // one at a time: the old project fades to black, the next comes out of the dark
  const go = (v, to, rate) => (reduced ? to : lerp(v, to, 1 - Math.exp(-rate * dt)));
  k = go(k, sel === shown ? 1 : 0, sel === shown ? 2.6 : 11);
  if (sel !== shown && k < 0.04) { shown = sel; open = 0; since = now; }
  const isIn = y > top - vh * 0.3; if (isIn !== wasIn) { wasIn = isIn; since = now; }
  open = go(open, isIn && sel === shown && now - since > 1700 ? 1 : 0, 3); // turns for a moment, then opens by itself
  const o = open * open * (3 - 2 * open), p = reduced ? +(y > 40) : smooth(0, vh * 0.9, y), away = Math.max(0, y - (top + work.offsetHeight - vh));
  const x = phone ? vw * 0.5 : lerp(vw * 0.5, lerp(vw * 0.71, vw * 0.7, o), p), h = phone ? lerp(vh * 0.6, vh * 0.32, p) : lerp(vh * 0.66, vh * 0.5, p);
  const w = (phone ? lerp(vw * 0.55, vw * 0.92, o) : lerp(vw * 0.29, vw * 0.54, o)) * lerp(0.86, 1, k);
  for (let i = 0; i < 3; i++) s.place(i, { x, y: h - away, w: i === shown && away < vh ? w : 0, open: i === shown ? o : 0 });
  s.fade(k, o);
  const light = lerp(0.012, 0.48, p); s.scene.environmentIntensity = light; s.edge(7 * (1 - p)); // white edge light in the dark
});
