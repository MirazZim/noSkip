import type { PileTomato } from "@/lib/tomatoPile";

// A small physics world for the tomato pile: soft round tomatoes in a box,
// position-based (Verlet) with a fixed step. Gravity comes from the phone's
// tilt (or points down), tomatoes roll as they move, squash a little when they
// land, and a finished set pulls its tomatoes together into one big tomato.
// No DOM in here; the component draws `bodies` and `sparks`.

const STEP = 1 / 120;          // s per physics step
const GRAVITY = 2400;          // px/s² with the screen upright
const AIR = 0.999;             // velocity kept per step in flight…
const CONTACT = 0.982;         // …and while touching something (rolling friction)
const ITERATIONS = 4;          // collision passes per step
const MERGE_WAIT = 1.1;        // s: let the newest tomato land before its set merges
const MERGE_PULL = 0.45;       // s: the set's tomatoes drawn together
const POP_TIME = 0.5;          // s: a tomato swelling in
const FILL = 0.4;              // tomatoes cover at most this share of the box; beyond that they shrink

export interface Body {
  id: string;
  size: number;                // Pomodoros it stands for: 1, or the set size
  look: number;                // hash of the id: picks colour, face and a little size variety
  x: number; y: number;        // position (px, y down)
  px: number; py: number;      // previous position — velocity is the difference
  r: number;                   // collision radius now
  goal: number;                // radius it settles to
  angle: number;               // rolled so far (rad)
  squash: number;              // 0..~0.2, from a hard landing
  alpha: number;
  pop: number;                 // 0 → 1 while swelling in
  merging: { x: number; y: number; t: number } | null;
  touching: boolean;
  vx0: number; vy0: number;    // velocity before collisions this step (for squash)
  lx: number; ly: number; la: number;   // position and angle one step back, to draw between steps
}

/**
 * Where to draw a tomato: between its last two physics steps, `blend` of the
 * way along. Screen refreshes don't line up with the fixed 1/120 s steps (a
 * 60 Hz frame holds 1–3 of them, a 120 Hz frame 0–2), so drawing the raw step
 * positions would judder.
 */
export function drawnAt(b: Body, blend: number) {
  return { x: b.lx + (b.x - b.lx) * blend, y: b.ly + (b.y - b.ly) * blend, angle: b.la + (b.angle - b.la) * blend };
}

export interface Spark { x: number; y: number; vx: number; vy: number; life: number; gold: boolean }

interface Merge { tomato: PileTomato; at: number; pulling: boolean; cx: number; cy: number }

/** FNV-1a: a stable number per tomato id. */
export function hashId(id: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic 0..1 sequence from a seed, so a pile lays out the same way every time. */
function seeded(seed: number) {
  let s = seed || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Overshoots a little before settling at 1. */
function backOut(t: number) {
  const c = 1.9, u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class PileWorld {
  w = 0;
  h = 0;
  gx = 0;                      // gravity, in screen directions; length 1 = screen upright
  gy = 1;
  bodies: Body[] = [];
  sparks: Spark[] = [];
  private pointer: { x: number; y: number; r: number } | null = null;
  private merges: Merge[] = [];
  private unit = 11;           // a single tomato's radius at the current fill
  private total = 0;           // Pomodoros in the pile (a set counts as its size)
  private time = 0;
  private still = 0;           // consecutive steps with nothing moving
  private acc = 0;
  private stepGx = 0;          // gravity at the last step: once the pile sleeps, a slow tilt adds up against this
  private stepGy = 1;

  get sized() { return this.w > 0 && this.h > 0; }

  /** How far the clock has run into the next step, 0..1: pass to drawnAt(). */
  get blend() { return Math.min(1, this.acc / STEP); }

  /** Nothing is moving or about to: the component can stop animating. */
  get asleep() {
    return this.still > 60 && !this.pointer && !this.merges.length && !this.sparks.length
      && this.bodies.every((b) => !b.merging && b.pop >= 1 && b.squash < 0.01 && Math.abs(b.r - b.goal) < 0.05);
  }

  wake() { this.still = 0; }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.rescale();
    for (const b of this.bodies) {
      b.x = clamp(b.x, b.r, Math.max(b.r, w - b.r));
      b.y = clamp(b.y, b.r, Math.max(b.r, h - b.r));
      b.px = b.lx = b.x;
      b.py = b.ly = b.y;
    }
    this.wake();
  }

  setGravity(x: number, y: number) {
    this.gx = x;
    this.gy = y;
    // Measured from where the pile last moved, not from the previous reading,
    // so a slow tilt (tiny changes, many readings) still wakes it.
    if (Math.abs(x - this.stepGx) + Math.abs(y - this.stepGy) > 0.015) this.wake();
  }

  /** A finger or the mouse pressed into the pile: a solid circle that shoves tomatoes. */
  setPointer(x: number, y: number) {
    this.pointer = { x, y, r: this.unit * 1.5 };
    this.wake();
  }

  clearPointer() { this.pointer = null; }

  /** A tap: tomatoes near it hop away. */
  poke(x: number, y: number) {
    const reach = this.unit * 6;
    const { ux, uy } = this.down();
    for (const b of this.bodies) {
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy);
      if (d > reach || b.merging) continue;
      const k = (1 - d / reach) * 5, nx = d ? dx / d : 0, ny = d ? dy / d : -1;
      b.px -= nx * k - ux * k * 0.9;   // away from the tap, and up against gravity
      b.py -= ny * k - uy * k * 0.9;
    }
    this.wake();
  }

  /**
   * Bring the bodies in line with the pile. With `animate`, new tomatoes drop
   * in and a newly finished set merges; without it they're laid out at rest.
   */
  sync(pile: PileTomato[], animate: boolean) {
    this.total = pile.reduce((n, t) => n + t.size, 0);
    this.rescale();
    const pending = new Set(this.merges.map((m) => m.tomato.id));
    for (const t of pile) {
      if (this.find(t.id) || pending.has(t.id)) continue;
      if (!animate) { this.place(t); continue; }
      if (t.size > 1) {
        // Drop the set's tomatoes that aren't here yet (the one that just finished it), then merge.
        const missing = t.members.filter((id) => !this.find(id));
        for (const id of missing) this.drop({ id, size: 1, members: [id] });
        this.merges.push({ tomato: t, at: this.time + (missing.length ? MERGE_WAIT : 0.3), pulling: false, cx: 0, cy: 0 });
      } else {
        this.drop(t);
      }
    }
    // Tomatoes no longer in the pile (a new week, a deleted session) go, unless a merge is about to use them.
    const keep = new Set([...pile.map((t) => t.id), ...this.merges.flatMap((m) => m.tomato.members)]);
    this.bodies = this.bodies.filter((b) => keep.has(b.id) || b.merging);
    this.wake();
  }

  /** Let a freshly laid-out pile come to rest without animating it. */
  settle(steps = 240) {
    for (let i = 0; i < steps; i++) this.tick();
    for (const b of this.bodies) { b.px = b.lx = b.x; b.py = b.ly = b.y; b.la = b.angle; b.squash = 0; }
    this.sparks = [];
  }

  /** Advance by real elapsed time (s), in fixed steps. */
  advance(elapsed: number) {
    this.acc += Math.min(elapsed, 0.05);   // after a stall, don't try to catch up
    while (this.acc >= STEP) {
      this.tick();
      this.acc -= STEP;
    }
  }

  // ─── internals ──────────────────────────────────────────────────────────────

  private find(id: string) { return this.bodies.find((b) => b.id === id); }

  /** Unit vector of gravity (straight down when the screen is flat). */
  private down() {
    const g = Math.hypot(this.gx, this.gy);
    return g > 0.05 ? { ux: this.gx / g, uy: this.gy / g } : { ux: 0, uy: 1 };
  }

  private radiusFor(size: number, look: number) {
    const variety = size > 1 ? 1 : 0.92 + 0.16 * (((look >>> 8) % 100) / 100);
    return this.unit * Math.sqrt(size) * variety;   // a set has the area of its tomatoes put together
  }

  private rescale() {
    if (!this.sized) return;
    const base = clamp(this.w / 30, 9, 12.5);
    const fit = Math.sqrt((FILL * this.w * this.h) / (Math.PI * base * base * Math.max(1, this.total)));
    this.unit = base * Math.min(1, fit);
    for (const b of this.bodies) b.goal = this.radiusFor(b.size, b.look);
  }

  private makeBody(t: PileTomato): Body {
    const look = hashId(t.id);
    const r = this.radiusFor(t.size, look);
    const angle = ((look >>> 4) % 60 - 30) * (Math.PI / 180);
    return {
      id: t.id, size: t.size, look, x: 0, y: 0, px: 0, py: 0, r, goal: r,
      angle, squash: 0, alpha: 1, pop: 1,
      merging: null, touching: false, vx0: 0, vy0: 0, lx: 0, ly: 0, la: angle,
    };
  }

  /** Put a new body at a spot, with no motion behind it to draw from. */
  private moveTo(b: Body, x: number, y: number) {
    b.x = b.px = b.lx = x;
    b.y = b.py = b.ly = y;
  }

  /** Lay a tomato on the pile where it would come to rest falling straight down. */
  private place(t: PileTomato) {
    const b = this.makeBody(t);
    const rnd = seeded(b.look);
    b.x = b.r + rnd() * Math.max(0, this.w - 2 * b.r);
    let y = this.h - b.r;
    for (const p of this.bodies) {
      const dx = b.x - p.x, rr = b.r + p.r;
      if (Math.abs(dx) < rr) y = Math.min(y, p.y - Math.sqrt(rr * rr - dx * dx));
    }
    this.moveTo(b, b.x, Math.max(b.r, y));
    this.bodies.push(b);
  }

  /** Drop a tomato in from the edge gravity is pulling away from. */
  private drop(t: PileTomato) {
    const b = this.makeBody(t);
    const { ux, uy } = this.down();
    const along = Math.random();
    if (Math.abs(uy) >= Math.abs(ux)) {
      b.x = b.r + along * Math.max(0, this.w - 2 * b.r);
      b.y = uy >= 0 ? b.r : this.h - b.r;
    } else {
      b.y = b.r + along * Math.max(0, this.h - 2 * b.r);
      b.x = ux >= 0 ? b.r : this.w - b.r;
    }
    this.moveTo(b, b.x, b.y);
    b.px = b.x + (Math.random() - 0.5) * 1.5;   // a little sideways drift
    b.pop = 0.45;
    b.r = b.goal * 0.45;
    this.bodies.push(b);
  }

  private runMerges() {
    for (const m of this.merges) {
      if (this.time < m.at) continue;
      const members = new Set(m.tomato.members);
      const parts = this.bodies.filter((b) => members.has(b.id));
      if (!m.pulling) {
        // Gather at the set's centre, kept far enough from the walls for the big tomato.
        const R = this.radiusFor(m.tomato.size, hashId(m.tomato.id));
        const cx = parts.length ? parts.reduce((s, b) => s + b.x, 0) / parts.length : this.w / 2;
        const cy = parts.length ? parts.reduce((s, b) => s + b.y, 0) / parts.length : this.h - R;
        m.cx = clamp(cx, R, Math.max(R, this.w - R));
        m.cy = clamp(cy, R, Math.max(R, this.h - R));
        for (const b of parts) b.merging = { x: m.cx, y: m.cy, t: 0 };
        m.pulling = true;
        m.at = this.time + MERGE_PULL;
        continue;
      }
      this.bodies = this.bodies.filter((b) => !members.has(b.id));
      const big = this.makeBody(m.tomato);
      this.moveTo(big, m.cx, m.cy);
      big.pop = 0;
      big.r = big.goal * 0.3;
      this.bodies.push(big);
      this.burst(m.cx, m.cy, big.goal);
      m.at = Infinity;   // done
    }
    this.merges = this.merges.filter((m) => m.at !== Infinity);
  }

  private burst(x: number, y: number, r: number) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const v = 90 + Math.random() * 140;
      this.sparks.push({ x: x + Math.cos(a) * r * 0.6, y: y + Math.sin(a) * r * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 1, gold: i % 3 !== 0 });
    }
  }

  private tick() {
    const dt = STEP;
    this.time += dt;
    this.stepGx = this.gx;
    this.stepGy = this.gy;
    for (const b of this.bodies) { b.lx = b.x; b.ly = b.y; b.la = b.angle; }
    this.runMerges();

    const ax = this.gx * GRAVITY * dt * dt, ay = this.gy * GRAVITY * dt * dt;
    for (const b of this.bodies) {
      if (b.pop < 1) b.pop = Math.min(1, b.pop + dt / POP_TIME);
      if (b.merging) {
        const m = b.merging;
        m.t = Math.min(1, m.t + dt / MERGE_PULL);
        const k = m.t * m.t;
        b.x += (m.x - b.x) * (0.06 + 0.3 * k);
        b.y += (m.y - b.y) * (0.06 + 0.3 * k);
        b.px = b.x;
        b.py = b.y;
        b.alpha = 1 - 0.75 * k;
        b.r = b.goal * (1 - 0.45 * k);
        continue;
      }
      b.r += (b.goal * backOut(b.pop) - b.r) * 0.35;
      const vx = (b.x - b.px) * AIR, vy = (b.y - b.py) * AIR;
      b.px = b.x;
      b.py = b.y;
      b.x += vx + ax;
      b.y += vy + ay;
      b.vx0 = b.x - b.px;
      b.vy0 = b.y - b.py;
      b.touching = false;
    }

    for (let i = 0; i < ITERATIONS; i++) this.solve();

    const { ux, uy } = this.down();
    let moving = 0;
    for (const b of this.bodies) {
      if (b.merging) { moving = 1; continue; }
      const dx = b.x - b.px, dy = b.y - b.py;
      b.angle += (dx * uy - dy * ux) / Math.max(1, b.r);   // roll: distance along the ground ÷ radius
      const hit = Math.hypot(dx - b.vx0, dy - b.vy0);       // how hard it was just stopped
      if (hit > 1) b.squash = Math.max(b.squash, Math.min(0.2, hit * 0.035));
      b.squash *= 0.86;
      if (b.touching) {
        b.px = b.x - dx * CONTACT;
        b.py = b.y - dy * CONTACT;
      }
      moving = Math.max(moving, Math.abs(dx) + Math.abs(dy));
    }

    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 260 * dt;
      s.life -= dt / 0.8;
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((s) => s.life > 0);

    this.still = moving < 0.02 ? this.still + 1 : 0;
  }

  /** One pass of pushing overlapping tomatoes apart and keeping them in the box. */
  private solve() {
    const bs = this.bodies, n = bs.length;
    for (let i = 0; i < n; i++) {
      const a = bs[i];
      if (a.merging) continue;
      for (let j = i + 1; j < n; j++) {
        const b = bs[j];
        if (b.merging) continue;
        let dx = b.x - a.x, dy = b.y - a.y;
        const rr = a.r + b.r;
        let d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        if (d2 < 1e-8) { dx = (i % 2 ? 0.01 : -0.01); dy = 0; d2 = 1e-4; }   // exactly on top of each other
        const d = Math.sqrt(d2), push = (rr - d) / d;
        const wa = b.size / (a.size + b.size), wb = 1 - wa;              // the heavier one moves less
        a.x -= dx * push * wa; a.y -= dy * push * wa;
        b.x += dx * push * wb; b.y += dy * push * wb;
        a.touching = b.touching = true;
      }
    }
    const p = this.pointer;
    for (const b of bs) {
      if (b.merging) continue;
      if (p) {
        const dx = b.x - p.x, dy = b.y - p.y, rr = b.r + p.r, d2 = dx * dx + dy * dy;
        if (d2 < rr * rr && d2 > 1e-8) {
          const d = Math.sqrt(d2), k = (rr - d) / d;
          b.x += dx * k;
          b.y += dy * k;
          b.touching = true;
        }
      }
      if (b.x < b.r) { b.x = b.r; b.touching = true; }
      else if (b.x > this.w - b.r) { b.x = this.w - b.r; b.touching = true; }
      if (b.y < b.r) { b.y = b.r; b.touching = true; }
      else if (b.y > this.h - b.r) { b.y = this.h - b.r; b.touching = true; }
    }
  }
}
