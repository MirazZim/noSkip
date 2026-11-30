import { useEffect, useRef } from "react";
import { sunPosition } from "./sky";
import {
  MILKY_WAY, STARS, airmass, altitudeOf, cardPlane, cityGlow, extinction, limitingMag, localSiderealDeg,
  nightDepth, planets, scintillation, skyFrame, starRgb, toLocal, towardWhite, zoneLongitude,
  type Frame, type Local, type Planet, type Star,
} from "./stars";

// ─── The card's night sky ─────────────────────────────────────────────────────
// The real stars over the card, drawn the way a night sky looks rather than as dots:
//  • every naked-eye star in its true place for the moment shown, looking south:
//    rising on the left (east), setting on the right (west) as time passes or as
//    you travel through the day, with the bright planets among them;
//  • each one a sharp point, with a soft glow that grows with its brightness, in
//    its own colour (blue-white Rigel, orange Betelgeuse), the faint ones near
//    white, the way the eye sees them;
//  • they come out brightest-first at dusk. Moonlight, the city's glow over the
//    skyline and the thicker air low down all thin out the faint ones;
//  • they twinkle like real stars, with a quick, restless flicker that is gentle
//    overhead and strong near the horizon, where the brightest ones flash colours.
//    Planets shine steadily;
//  • the Milky Way, with its dark rift, when the sky is truly dark, and now and
//    then a meteor.
// It only runs while the sun is down, pauses when the card is off screen, and
// draws a still frame for people who prefer reduced motion.

interface Props {
  shownAt: number;   // the moment shown (unix ms)
  minute: number;    // its minute of the day: the watch's sun keeps this time
  moon: number;      // moon phase, 0 new … 0.5 full: moonlight drowns the faint stars
  cover: number;     // cloud cover 0..1
}

type Rgb = [number, number, number];
type Stops = [number, number][];

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** A stable pseudo-random 0..1 per star, so each keeps its own twinkle across redraws. */
const hash = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Where the horizon sits: just below the far hills of the skyline. */
const HORIZON_UP = 26;
/** The view reaches 72° up at the top of the card (stereographic: y = 2·tan(alt / 2)). */
const TOP = 2 * Math.tan(36 * RAD);
const MW_PEAK = 0.05;         // one Milky Way patch's opacity at full strength

// Star colours by B−V, from hot blue-white to cool orange; each class gets its own sprites.
const BV_CLASSES = [-0.3, -0.12, 0.05, 0.25, 0.45, 0.65, 0.9, 1.15, 1.45, 1.8];
const bvClass = (bv: number) => {
  let k = 0;
  while (k < BV_CLASSES.length - 1 && bv > (BV_CLASSES[k] + BV_CLASSES[k + 1]) / 2) k++;
  return k;
};
// The point-spread of a star: a sharp core, and a glow whose wings only the bright ones show.
const CORE: Stops = [[0, 1], [0.18, 0.86], [0.38, 0.42], [0.62, 0.1], [1, 0]];
const GLOW: Stops = [[0, 0.75], [0.08, 0.5], [0.2, 0.24], [0.38, 0.09], [0.6, 0.03], [0.85, 0.008], [1, 0]];
const SOFT: Stops = [[0, 1], [0.35, 0.6], [0.7, 0.18], [1, 0]];
const CORE_SIZES = [6, 12, 24];          // device pixels: drawn at the nearest size up, never shrunk hard
const GLOW_SIZES = [16, 32, 64, 128];
// Low bright stars flash these as the air splits their light (chromatic scintillation).
const FLASH: Rgb[] = [[255, 96, 72], [96, 156, 255], [120, 255, 160]];

function sprite(size: number, [r, g, b]: Rgb, stops: Stops) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    const h = size / 2;
    const grad = ctx.createRadialGradient(h, h, 0, h, h, h);
    for (const [at, a] of stops) grad.addColorStop(at, `rgba(${r},${g},${b},${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return c;
}

interface Sprites { core: HTMLCanvasElement[][]; glow: HTMLCanvasElement[][]; flash: HTMLCanvasElement[][]; soft: HTMLCanvasElement }
let sprites: Sprites | null = null;
function getSprites(): Sprites {
  if (!sprites) {
    const tints = BV_CLASSES.map((bv) => starRgb(bv));
    sprites = {
      core: tints.map((t) => CORE_SIZES.map((s) => sprite(s, towardWhite(t, 0.55), CORE))),
      glow: tints.map((t) => GLOW_SIZES.map((s) => sprite(s, towardWhite(t, 0.18), GLOW))),
      flash: FLASH.map((t) => GLOW_SIZES.slice(0, 2).map((s) => sprite(s, t, GLOW))),
      soft: sprite(64, [214, 222, 245], SOFT),
    };
  }
  return sprites;
}
/** The smallest pre-drawn sprite at least as big as the star is drawn. */
const pick = (set: HTMLCanvasElement[], sizes: number[], px: number) => {
  for (let i = 0; i < sizes.length; i++) if (sizes[i] >= px) return set[i];
  return set[set.length - 1];
};

/** One star as it will be drawn this second: where, how bright, and how it twinkles. */
interface Lit {
  x: number; y: number;
  coreD: number; coreA: number;
  glowD: number; glowA: number;
  cls: number;
  amp: number;
  w1: number; w2: number; w3: number; p1: number; p2: number; p3: number;
  chroma: number; w4: number; w5: number; p4: number;
}
type Meteor = { x: number; y: number; dx: number; dy: number; speed: number; len: number; life: number; age: number; bright: number; rgb: string };

export function StarCanvas({ shownAt, minute, moon, cover }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The animation reads the latest props from here, so it never has to restart for them.
  const live = useRef({ shownAt, minute, moon, cover });
  const redraw = useRef<(() => void) | null>(null);   // set while a still (reduced-motion) frame is shown
  useEffect(() => {
    live.current = { shownAt, minute, moon, cover };
    redraw.current?.();
  });
  // Anything to draw at all? Not by day, nor under a full deck of cloud.
  const active = limitingMag(sunPosition(minute).alt, moon) > -4.5 && cover < 0.97;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!active || !canvas || !ctx) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const sp = getSprites();
    const milky = document.createElement("canvas");
    const mctx = milky.getContext("2d");

    // ── This second's sky: recomputed whenever the time shown (or the card's size) changes ──
    let dirty = true;
    let seen: typeof live.current | null = null;
    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      // Layout size, not the bounding box: the card zooms in as it appears.
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
      // Resizing a canvas wipes it, so only when the size really changed.
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = milky.width = cw;
        canvas.height = milky.height = ch;
      }
      dirty = true;
    };
    let lim = 0, starsA = 1, mwA = 0;
    let milkyKey = "";                                    // what the Milky Way layer was last drawn for
    let glow: CanvasGradient | null = null;
    let glowTop = 0;
    const lit: Lit[] = [];
    const pool: Lit[] = [];
    const L: Local = { e: 0, n: 0, u: 0 };
    let shownPlanets: Planet[] = [];
    let planetsAt = -Infinity;

    const place = (s: Star, id: number, planet: boolean, f: Frame, k: number, cx: number, horizon: number, depth: number) => {
      toLocal(s.x, s.y, s.z, f, L);
      if (L.u < -0.01) return;
      const p = cardPlane(L);
      if (!p) return;
      const x = cx + p.x * k, y = horizon - p.y * k;
      if (x < -24 || x > w + 24 || y < -24 || y > h) return;
      const alt = altitudeOf(L);
      const mEff = s.mag + extinction(alt);
      const above = lim - cityGlow(alt) * depth - mEff;   // magnitudes brighter than the faintest visible here
      if (above <= 0) return;
      const ground = clamp01((h - 20 - y) / 24);         // gone behind the hills
      if (ground <= 0) return;
      const o = pool[lit.length] ?? (pool[lit.length] = {} as Lit);
      const speed = 1 + 0.12 * Math.min(airmass(alt), 10);   // low stars flicker faster as well as harder
      o.x = x; o.y = y;
      o.coreA = Math.min(1, 0.25 + 0.75 * Math.pow(clamp01(above / 0.9), 0.7)) * ground;
      o.coreD = Math.min(6.4, 2.9 + 0.5 * Math.max(0, above - 1));
      o.glowA = clamp01((above - 0.8) / 2) * ground;
      o.glowD = Math.max(8, Math.min(52, 8.5 * Math.pow(10, 0.14 * (above - 0.8))));
      o.cls = bvClass(s.bv);
      o.amp = scintillation(alt) * (planet ? 0.2 : 1);   // planets are discs, so they hardly twinkle
      o.w1 = TAU * (1.3 + 2.3 * hash(id, 1)) * speed;
      o.w2 = TAU * (2.1 + 3.1 * hash(id, 2)) * speed;
      o.w3 = TAU * (3.4 + 3.6 * hash(id, 3)) * speed;
      o.p1 = TAU * hash(id, 4); o.p2 = TAU * hash(id, 5); o.p3 = TAU * hash(id, 6);
      o.chroma = planet ? 0 : clamp01((25 - alt) / 18) * clamp01((1.8 - mEff) / 2.2);
      o.w4 = TAU * (2.6 + 2.4 * hash(id, 7)); o.w5 = TAU * (1.7 + 1.6 * hash(id, 8)); o.p4 = TAU * hash(id, 9);
      lit.push(o);
    };

    const recompute = () => {
      const { shownAt: shown, minute: m, moon: phase, cover: cloud } = live.current;
      const sunAlt = sunPosition(m).alt;
      lim = limitingMag(sunAlt, phase);
      const depth = nightDepth(sunAlt);
      const lst = localSiderealDeg(shown, zoneLongitude(new Date(shown)));
      const f = skyFrame(lst);
      const horizon = h - HORIZON_UP, k = horizon / TOP, cx = w / 2;
      starsA = 1 - 0.85 * Math.pow(cloud, 1.2);
      mwA = 0.9 * clamp01((lim - 4.4) / 1.1) * Math.pow(1 - cloud, 2);

      lit.length = 0;
      for (let i = 0; i < STARS.length; i++) {
        const s = STARS[i];
        if (s.mag > lim) break;                          // brightest first: nothing fainter can show
        place(s, i, false, f, k, cx, horizon, depth);
      }
      if (Math.abs(shown - planetsAt) > 600_000) { shownPlanets = planets(shown); planetsAt = shown; }
      shownPlanets.forEach((p, i) => place(p, 9000 + i, true, f, k, cx, horizon, depth));

      // The city's light dome over the skyline, deep in the night.
      glowTop = horizon - h * 0.5;
      glow = null;
      if (depth > 0.01) {
        glow = ctx.createLinearGradient(0, glowTop, 0, horizon + 8);
        glow.addColorStop(0, "rgba(236,196,160,0)");
        glow.addColorStop(0.55, `rgba(236,196,160,${(0.028 * depth).toFixed(3)})`);
        glow.addColorStop(1, `rgba(236,196,160,${(0.09 * depth).toFixed(3)})`);
      }

      // The Milky Way: soft patches along the galactic plane, the dust of the rift cut out of them.
      // Drawn at full strength into its own layer, and only again once the sky has turned a little
      // (or the card has resized): how strongly it shows is applied when the layer is laid on.
      const mw = mctx;
      if (!mw || mwA <= 0.01) return;
      const key = `${Math.round(lst * 20)}|${w}|${h}|${dpr}`;
      if (key === milkyKey) return;
      milkyKey = key;
      mw.setTransform(1, 0, 0, 1, 0, 0);
      mw.clearRect(0, 0, milky.width, milky.height);
      mw.setTransform(dpr, 0, 0, dpr, 0, 0);
      const patches = (list: typeof MILKY_WAY.glow, alpha: (a: number, alt: number) => number) => {
        for (const p of list) {
          toLocal(p.x, p.y, p.z, f, L);
          const alt = altitudeOf(L);
          if (alt < -12) continue;
          const q = cardPlane(L);
          if (!q) continue;
          const r = p.r * RAD * (2 / (1 - L.n)) * k;    // stereographic scale there
          const x = cx + q.x * k, y = horizon - q.y * k;
          if (x + r < 0 || x - r > w || y + r < 0 || y - r > h) continue;
          mw.globalAlpha = alpha(p.a, alt);
          mw.drawImage(sp.soft, x - r, y - r, r * 2, r * 2);
        }
      };
      mw.globalCompositeOperation = "lighter";
      patches(MILKY_WAY.glow, (a, alt) => a * MW_PEAK * clamp01((alt + 3) / 25));
      mw.globalCompositeOperation = "destination-out";
      patches(MILKY_WAY.rift, (a) => a * 0.85);
      mw.globalCompositeOperation = "source-over";
      mw.globalAlpha = 1;
    };

    // ── Meteors: now and then, at random, while the sky is dark and clear ──
    const meteors: Meteor[] = [];
    let nextMeteor = performance.now() + rand(4000, 15000);
    const launch = () => {
      const fireball = Math.random() < 0.06;
      const angle = rand(25, 155) * RAD;                  // mostly falling, either way
      const roll = Math.random();
      meteors.push({
        x: rand(0.08, 0.95) * w, y: rand(0.04, 0.45) * h,
        dx: Math.cos(angle), dy: Math.sin(angle),
        speed: rand(260, 620), len: rand(45, 115) * (fireball ? 1.5 : 1), life: rand(0.35, 0.85) * (fireball ? 1.4 : 1), age: 0,
        bright: fireball ? 1 : rand(0.4, 0.85),
        rgb: roll < 0.8 ? "255,255,255" : roll < 0.92 ? "196,255,210" : "255,214,170",   // magnesium green, sodium orange
      });
    };

    let raf = 0;
    let lastDraw = 0;
    let lastT = performance.now();
    let visible = true;

    const draw = (now: number) => {
      if (dirty || seen !== live.current) { recompute(); dirty = false; seen = live.current; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (mwA > 0.01) { ctx.globalAlpha = mwA; ctx.drawImage(milky, 0, 0, w, h); }
      if (glow) { ctx.globalAlpha = 1; ctx.fillStyle = glow; ctx.fillRect(0, glowTop, w, h - glowTop); }

      const t = still ? 0 : now / 1000;
      for (const s of lit) {
        const n = still ? 0 : 0.5 * Math.sin(s.w1 * t + s.p1) + 0.3 * Math.sin(s.w2 * t + s.p2) + 0.2 * Math.sin(s.w3 * t + s.p3);
        const flux = 1 + s.amp * n;
        if (s.glowA > 0.01) {
          const d = s.glowD * (1 + 0.3 * s.amp * n);
          ctx.globalAlpha = Math.min(1, s.glowA * flux * starsA);
          ctx.drawImage(pick(sp.glow[s.cls], GLOW_SIZES, d * dpr), s.x - d / 2, s.y - d / 2, d, d);
        }
        const cd = s.coreD * (1 + 0.18 * s.amp * n);
        ctx.globalAlpha = Math.min(1, s.coreA * flux * starsA);
        ctx.drawImage(pick(sp.core[s.cls], CORE_SIZES, cd * dpr), s.x - cd / 2, s.y - cd / 2, cd, cd);
        if (s.chroma > 0.02 && !still) {
          // Red, blue and now and then green, flickering through the star as the air splits its light.
          const c1 = Math.sin(s.w4 * t + s.p4), c2 = Math.sin(s.w5 * t + s.p1);
          const fd = cd * 2.8;
          ctx.globalCompositeOperation = "lighter";
          for (const [i, a] of [[0, Math.max(0, c1) ** 2 * 0.7], [1, Math.max(0, -c1) ** 2 * 0.7], [2, Math.max(0, c2 - 0.55) * 1.2]] as const) {
            if (a <= 0.01) continue;
            ctx.globalAlpha = Math.min(1, s.chroma * a * starsA);
            ctx.drawImage(pick(sp.flash[i], GLOW_SIZES, fd * dpr), s.x - fd / 2, s.y - fd / 2, fd, fd);
          }
          ctx.globalCompositeOperation = "source-over";
        }
      }

      // Meteors: a quick streak with a bright head, flaring and fading as it burns up.
      // Never backwards: frame timestamps can trail the clock a resize redraw was stamped with.
      const dt = Math.max(0, Math.min(0.05, (now - lastT) / 1000));
      lastT = Math.max(lastT, now);
      const clear = lim > 3.8 && live.current.cover < 0.5;
      if (!still && clear && now >= nextMeteor) {
        launch();
        nextMeteor = now + 3000 - Math.log(1 - Math.random()) * 22000;   // ~25 s apart on average, at random
      }
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.age += dt;
        if (m.age >= m.life) { meteors.splice(i, 1); continue; }
        const env = Math.pow(Math.max(0, Math.sin((Math.PI * m.age) / m.life)), 0.8) * m.bright * starsA;
        const hx = m.x + m.dx * m.speed * m.age, hy = m.y + m.dy * m.speed * m.age;
        const tail = m.len * Math.min(1, m.age / (m.life * 0.4));
        const tx = hx - m.dx * tail, ty = hy - m.dy * tail;
        const g = ctx.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, `rgba(${m.rgb},0)`);
        g.addColorStop(1, `rgba(${m.rgb},${env.toFixed(3)})`);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.1;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        ctx.globalAlpha = Math.min(1, env);
        ctx.drawImage(pick(sp.glow[2], GLOW_SIZES, 7 * dpr), hx - 3.5, hy - 3.5, 7, 7);
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      raf = visible ? requestAnimationFrame(frame) : 0;            // next frame first: one bad frame can't stop the sky
      if (now - lastDraw >= 32) { lastDraw = now; draw(now); }   // ~30 fps is plenty for a twinkle
    };

    resize();
    // Redraw straight away (this runs before paint), so a resize never shows a wiped canvas,
    // even while the loop is paused off screen.
    const ro = new ResizeObserver(() => { resize(); draw(performance.now()); });
    ro.observe(canvas);
    if (still) {
      draw(performance.now());
      redraw.current = () => draw(performance.now());
    } else {
      raf = requestAnimationFrame(frame);
    }
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !still) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
    });
    io.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      redraw.current = null;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [active]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />;
}
