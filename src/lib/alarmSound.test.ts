import { describe, expect, it } from "vitest";
import { scheduleStrongAlarm } from "./alarmSound";

// jsdom has no Web Audio, so record what the alarm schedules on a stand-in context.
class Param {
  events: { kind: "set" | "ramp"; value: number; time: number }[] = [];
  value = 0;
  setValueAtTime(value: number, time: number) { this.events.push({ kind: "set", value, time }); return this; }
  exponentialRampToValueAtTime(value: number, time: number) { this.events.push({ kind: "ramp", value, time }); return this; }
}
class Node { connect<T>(next: T) { return next; } }
class Osc extends Node {
  type = "";
  frequency = new Param();
  startedAt = -1;
  stoppedAt = -1;
  start(t: number) { this.startedAt = t; }
  stop(t: number) { this.stoppedAt = t; }
}
class Gain extends Node { gain = new Param(); }

function fakeContext() {
  const made = { oscillators: [] as Osc[], gains: [] as Gain[] };
  const context = {
    createOscillator: () => { const o = new Osc(); made.oscillators.push(o); return o; },
    createGain: () => { const g = new Gain(); made.gains.push(g); return g; },
  };
  return { made, context: context as unknown as BaseAudioContext };
}

describe("strong alarm", () => {
  it("rings for 90 s on two oscillators instead of a node per beep", () => {
    const { made, context } = fakeContext();
    const returned = scheduleStrongAlarm(context, new Node() as unknown as AudioNode, 1, 90);

    expect(made.oscillators).toHaveLength(2);
    expect(made.gains).toHaveLength(2);
    expect(returned).toHaveLength(2);
    // 57 bursts (every 1.6 s across 90 s) of 4 beeps
    for (const o of made.oscillators) {
      expect(o.frequency.events).toHaveLength(57 * 4);
      expect(o.startedAt).toBe(1);
      expect(o.stoppedAt).toBeGreaterThan(1 + 89);
    }
  });

  it("never overlaps two beeps' envelopes, and never ramps to zero", () => {
    const { made, context } = fakeContext();
    scheduleStrongAlarm(context, new Node() as unknown as AudioNode, 0.5, 10);
    for (const g of made.gains) {
      const times = g.gain.events.map((e) => e.time);
      for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
      expect(g.gain.events.every((e) => e.value > 0)).toBe(true);   // exponential ramps can't reach 0
    }
  });
});
