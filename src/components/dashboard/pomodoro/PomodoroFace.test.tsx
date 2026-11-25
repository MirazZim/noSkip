import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The pile needs auth, the database and a canvas; this test is about the timer.
vi.mock("./TomatoPile", () => ({ TomatoPile: () => null }));

const arcOf = (c: HTMLElement) =>
  [...c.querySelectorAll("circle")].find((el) => el.getAttribute("stroke")?.startsWith("url(#arc-"))!;

describe("PomodoroFace", () => {
  it("shows the session run out (0:00, empty ring) while the alarm rings, then refills for the break", async () => {
    // A focus session that has just ended (the store reads these when it loads).
    localStorage.setItem("noskip.pomodoro.settings", JSON.stringify({ focus: 25, short: 5, long: 15, rounds: 4, alarm: "off" }));
    localStorage.setItem("noskip.pomodoro.state", JSON.stringify({
      phase: "focus", done: 1, endsAt: Date.now() - 10, left: null, total: 25 * 60_000,
    }));
    vi.resetModules();
    const { pomodoro } = await import("@/hooks/usePomodoro");
    const { PomodoroFace } = await import("./PomodoroFace");

    act(() => { pomodoro.finishIfDue(); });
    const { container, getByText } = render(<PomodoroFace />);

    getByText("Time to relax");
    getByText("Time's up");
    expect(container.textContent).toContain("0:00");
    expect(arcOf(container).getAttribute("stroke-opacity")).toBe("0");

    act(() => { pomodoro.stopAlarm(); });
    getByText("Ready");
    expect(container.textContent).toContain("5:00");
    expect(arcOf(container).getAttribute("stroke-opacity")).toBe("1");
  });
});
