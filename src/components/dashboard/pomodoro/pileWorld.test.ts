import { describe, expect, it } from "vitest";
import { PileWorld, drawnAt } from "./pileWorld";
import type { PileTomato } from "@/lib/tomatoPile";

const small = (n: number): PileTomato => ({ id: `t${n}`, size: 1, members: [`t${n}`] });
const W = 340, H = 116;

function run(world: PileWorld, seconds: number) {
  for (let t = 0; t < seconds; t += 1 / 60) world.advance(1 / 60);
}

function worstOverlap(world: PileWorld) {
  let worst = 0;
  const bs = world.bodies;
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      const d = Math.hypot(bs[i].x - bs[j].x, bs[i].y - bs[j].y);
      worst = Math.max(worst, bs[i].r + bs[j].r - d);
    }
  }
  return worst;
}

function inBox(world: PileWorld) {
  return world.bodies.every((b) =>
    Number.isFinite(b.x) && Number.isFinite(b.y)
    && b.x >= b.r - 0.5 && b.x <= world.w - b.r + 0.5 && b.y >= b.r - 0.5 && b.y <= world.h - b.r + 0.5);
}

describe("tomato pile physics", () => {
  it("lays out a week's pile at rest, in the box, without overlaps", () => {
    const world = new PileWorld();
    world.resize(W, H);
    world.sync(Array.from({ length: 40 }, (_, i) => small(i)), false);
    world.settle();
    expect(world.bodies).toHaveLength(40);
    expect(inBox(world)).toBe(true);
    expect(worstOverlap(world)).toBeLessThan(1.5);
    run(world, 2);
    expect(world.asleep).toBe(true);
  });

  it("shrinks the tomatoes when a big week would overflow the box", () => {
    const world = new PileWorld();
    world.resize(W, H);
    world.sync([small(0)], false);
    const roomy = world.bodies[0].goal;
    world.sync(Array.from({ length: 120 }, (_, i) => small(i)), false);
    expect(world.bodies[0].goal).toBeLessThan(roomy * 0.8);
  });

  it("rolls the pile the way the phone is tilted", () => {
    const world = new PileWorld();
    world.resize(W, H);
    world.sync(Array.from({ length: 12 }, (_, i) => small(i)), false);
    world.settle();
    world.setGravity(1, 0);   // right edge down
    run(world, 3);
    const meanX = world.bodies.reduce((s, b) => s + b.x, 0) / world.bodies.length;
    expect(meanX).toBeGreaterThan(W * 0.75);
    expect(world.bodies.some((b) => Math.abs(b.angle) > 1)).toBe(true);   // they rolled, not slid
    expect(inBox(world)).toBe(true);
  });

  it("wakes for a slow, gradual tilt, not only a sudden one", () => {
    const world = new PileWorld();
    world.resize(W, H);
    world.sync(Array.from({ length: 12 }, (_, i) => small(i)), false);
    world.settle();
    run(world, 1);
    expect(world.asleep).toBe(true);
    // Each reading moves less than the wake threshold; together they add up.
    world.setGravity(0.01, 1);
    expect(world.asleep).toBe(true);
    world.setGravity(0.02, 1);
    expect(world.asleep).toBe(false);
  });

  it("stays asleep while the phone is held still (sensor jitter)", () => {
    const world = new PileWorld();
    world.resize(W, H);
    world.sync(Array.from({ length: 12 }, (_, i) => small(i)), false);
    world.settle();
    run(world, 1);
    for (let i = 0; i < 100; i++) world.setGravity(Math.sin(i) * 0.004, 1 + Math.cos(i) * 0.004);
    expect(world.asleep).toBe(true);
  });

  it("drops a new tomato in, then merges a finished set into one big tomato", () => {
    const world = new PileWorld();
    world.resize(W, H);
    world.sync([small(1), small(2), small(3)], false);
    world.settle();

    // The 4th session finishes the set: it drops in, lands, and all four merge.
    const set: PileTomato = { id: "set-t4", size: 4, members: ["t1", "t2", "t3", "t4"] };
    world.sync([set], true);
    expect(world.bodies.map((b) => b.id).sort()).toEqual(["t1", "t2", "t3", "t4"]);

    run(world, 3);
    expect(world.bodies.map((b) => b.id)).toEqual(["set-t4"]);
    const big = world.bodies[0];
    expect(big.r).toBeCloseTo(big.goal, 1);
    expect(inBox(world)).toBe(true);
    run(world, 2);
    expect(world.asleep).toBe(true);
  });

  it("moves smoothly on screen even though frames don't line up with physics steps", () => {
    // One tomato in free fall, drawn at 120 Hz with a little frame-time jitter.
    const world = new PileWorld();
    world.resize(W, 4000);
    world.sync([small(1)], false);
    world.bodies[0].y = world.bodies[0].py = world.bodies[0].ly = 100;
    world.wake();
    const frames = [7.6, 9.1, 8.0, 8.7, 7.9, 8.6, 8.2, 8.4, 7.7, 9.0, 8.1, 8.5].map((ms) => ms / 1000);
    run(world, 0.2);   // up to speed

    const speeds: number[] = [];
    let last = drawnAt(world.bodies[0], world.blend).y;
    for (const dt of [...frames, ...frames]) {
      world.advance(dt);
      const y = drawnAt(world.bodies[0], world.blend).y;
      speeds.push((y - last) / dt);
      last = y;
    }
    // Drawn speed stays steady from frame to frame (raw step positions jump by 0×–2×).
    for (let i = 1; i < speeds.length; i++) expect(speeds[i] / speeds[i - 1]).toBeGreaterThan(0.85);
    for (let i = 1; i < speeds.length; i++) expect(speeds[i] / speeds[i - 1]).toBeLessThan(1.2);
  });

  it("clears when a new week starts", () => {
    const world = new PileWorld();
    world.resize(W, H);
    world.sync([small(1), small(2)], false);
    world.sync([], true);
    expect(world.bodies).toHaveLength(0);
  });
});
