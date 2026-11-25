import { describe, expect, it } from "vitest";
import {
  DEFAULT_POMODORO as S, IDLE_POMODORO as IDLE,
  advance, cleanSettings, cleanState, finishedTomato, formatClock, pause, remainingMs, reset, skip, start, totalMs,
} from "./pomodoro";

const MIN = 60_000;

describe("pomodoro", () => {
  it("runs, pauses and resumes from where it stopped", () => {
    const running = start(IDLE, S, 0);
    expect(running.endsAt).toBe(25 * MIN);
    expect(remainingMs(running, S, 10 * MIN)).toBe(15 * MIN);

    const paused = pause(running, 10 * MIN);
    expect(remainingMs(paused, S, 99 * MIN)).toBe(15 * MIN);

    const resumed = start(paused, S, 50 * MIN);
    expect(resumed.endsAt).toBe(65 * MIN);
    expect(totalMs(resumed, S)).toBe(25 * MIN);
  });

  it("keeps a started session's length when settings change", () => {
    const running = start(IDLE, S, 0);
    const longer = { ...S, focus: 50 };
    expect(totalMs(running, longer)).toBe(25 * MIN);
    expect(totalMs(reset(running), longer)).toBe(50 * MIN);
  });

  it("cycles focus → short break, with a long break every `rounds`", () => {
    let st = IDLE;
    const phases: string[] = [];
    for (let i = 0; i < 8; i++) { st = advance(st, S); phases.push(st.phase); }
    expect(phases).toEqual(["short", "focus", "short", "focus", "short", "focus", "long", "focus"]);
    expect(st.done).toBe(0);
  });

  it("gives no credit for a skipped focus session", () => {
    const three = { ...IDLE, done: 3 };
    expect(skip(three, S)).toMatchObject({ phase: "short", done: 3 });
    expect(skip({ ...IDLE, phase: "long", done: 4 }, S)).toMatchObject({ phase: "focus", done: 0 });
  });

  it("describes the tomato for a finished focus session", () => {
    const running = start({ ...IDLE, done: 2 }, S, Date.UTC(2026, 10, 25, 9, 0));
    expect(finishedTomato(running, S)).toEqual({
      completedAt: "2026-11-25T09:25:00.000Z", minutes: 25, setSize: 4, completesSet: false,
    });
    expect(finishedTomato({ ...running, done: 3 }, S)?.completesSet).toBe(true);
    expect(finishedTomato({ ...running, phase: "short" }, S)).toBeNull();
    expect(finishedTomato(IDLE, S)).toBeNull();
  });

  it("cleans malformed storage", () => {
    expect(cleanSettings({ focus: 0, short: "x", rounds: 99 })).toEqual({ ...S, focus: 1, rounds: 12 });
    expect(cleanSettings({ sound: false }).alarm).toBe("off");
    expect(cleanSettings({ alarm: "gentle", sound: false }).alarm).toBe("gentle");
    expect(cleanSettings({ alarm: "siren" }).alarm).toBe("strong");
    expect(cleanState(null)).toEqual(IDLE);
    expect(cleanState({ phase: "nap", endsAt: -5 })).toEqual(IDLE);
  });

  it("formats the clock, rounding up", () => {
    expect(formatClock(25 * MIN)).toBe("25:00");
    expect(formatClock(61_001)).toBe("1:02");
    expect(formatClock(1)).toBe("0:01");
    expect(formatClock(0)).toBe("0:00");
  });
});
