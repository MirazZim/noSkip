import { describe, expect, it } from "vitest";
import { buildPile, formatFocusTime, mergeSessions, pileSummary, tomatoId, type TomatoSession } from "./tomatoPile";

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 10, 24, h, m)).toISOString();
const session = (time: string, completes_set = false, set_size = 4): TomatoSession =>
  ({ completed_at: time, minutes: 25, set_size, completes_set });

describe("tomato pile", () => {
  it("drops one small tomato per session", () => {
    const pile = buildPile([session(at(9)), session(at(10)), session(at(11))]);
    expect(pile.map((t) => t.size)).toEqual([1, 1, 1]);
    expect(pile[0]).toEqual({ id: tomatoId(at(9)), size: 1, members: [tomatoId(at(9))] });
  });

  it("merges a completed set into one big tomato", () => {
    const sessions = [session(at(9)), session(at(10)), session(at(11)), session(at(12), true), session(at(14))];
    const pile = buildPile(sessions);
    expect(pile.map((t) => t.size)).toEqual([4, 1]);
    expect(pile[0].id).toBe(`set-${tomatoId(at(12))}`);
    expect(pile[0].members).toEqual([at(9), at(10), at(11), at(12)].map(tomatoId));
  });

  it("only takes the latest loose tomatoes into a set", () => {
    // Two leftovers from an abandoned set, then a full set of three.
    const sessions = [session(at(8)), session(at(9)), session(at(10), false, 3), session(at(11), false, 3), session(at(12), true, 3)];
    const pile = buildPile(sessions);
    expect(pile.map((t) => t.size)).toEqual([1, 1, 3]);
    expect(pile[2].members).toEqual([at(10), at(11), at(12)].map(tomatoId));
  });

  it("still makes a full-size tomato for a set that began last week", () => {
    const pile = buildPile([session(at(9), true)]);
    expect(pile).toEqual([{ id: `set-${tomatoId(at(9))}`, size: 4, members: [tomatoId(at(9))] }]);
  });

  it("treats a one-session set as a plain tomato", () => {
    expect(buildPile([session(at(9), true, 1)])[0].size).toBe(1);
  });

  it("merges server and queued rows by end time, whatever the timestamp format", () => {
    const server = [session("2026-11-24T10:00:00+00:00"), session("2026-11-24T09:00:00+00:00")];
    const queued = [session("2026-11-24T10:00:00.000Z"), session("2026-11-24T11:00:00.000Z")];
    expect(mergeSessions(server, queued).map((s) => Date.parse(s.completed_at))).toEqual(
      [9, 10, 11].map((h) => Date.UTC(2026, 10, 24, h)),
    );
  });

  it("summarises the week", () => {
    const sessions = [session(at(9)), session(at(10)), session(at(11)), session(at(12), true)];
    expect(pileSummary(sessions)).toEqual({ count: 4, minutes: 100, sets: 1 });
    expect(formatFocusTime(100)).toBe("1h 40m");
    expect(formatFocusTime(120)).toBe("2h");
    expect(formatFocusTime(25)).toBe("25m");
  });
});
