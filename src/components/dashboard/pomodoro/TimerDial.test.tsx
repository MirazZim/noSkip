import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TimerDial } from "./TimerDial";
import { PHASE_THEME } from "./theme";

const C = 70, R = 56, STROKE = 10;
const LEN = 2 * Math.PI * R;   // the ring's circumference

function dial(remaining: number) {
  return render(
    <TimerDial remaining={remaining} theme={PHASE_THEME.focus} running ringing={false}>
      <span>clock</span>
    </TimerDial>,
  ).container;
}
const ringOf = (c: HTMLElement) =>
  [...c.querySelectorAll("circle")].find((el) => el.getAttribute("stroke")?.startsWith("url(#arc-"))!;

describe("TimerDial", () => {
  it("runs the outer ring out as the time runs out", () => {
    expect(Number(ringOf(dial(1)).getAttribute("stroke-dashoffset"))).toBeCloseTo(0);
    expect(Number(ringOf(dial(0.5)).getAttribute("stroke-dashoffset"))).toBeCloseTo(LEN / 2);
    const empty = ringOf(dial(0));
    expect(Number(empty.getAttribute("stroke-dashoffset"))).toBeCloseTo(LEN);
    expect(empty.getAttribute("stroke-opacity")).toBe("0");
  });

  it("opens the gap at 12 o'clock from the first seconds: flat ends, nothing covering the ring there", () => {
    const c = dial(0.99);
    expect(ringOf(c).getAttribute("stroke-linecap")).toBe("butt");
    // The calyx group sits above the ring's outer edge at 12 o'clock, not over the ring.
    const calyx = [...c.querySelectorAll("g")].find((g) => g.getAttribute("transform")?.startsWith(`translate(${C} `))!;
    const y = Number(calyx.getAttribute("transform")!.match(/translate\(\S+ (\S+)\)/)![1]);
    expect(y).toBeLessThan(C - R - STROKE / 2);
  });
});
