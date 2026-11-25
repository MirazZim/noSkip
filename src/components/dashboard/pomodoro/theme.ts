import type { PomodoroPhase } from "@/lib/pomodoro";

// Each phase is a tomato at a different stage: ripe red for focus, unripe green
// for a short break, golden for the long break you earn with a full set.

export interface PhaseTheme {
  solid: string;   // flat accent
  from: string;    // gradient, deep end
  to: string;      // gradient, bright end
  glow: string;    // "r, g, b" for rgba() glows
}

export const PHASE_THEME: Record<PomodoroPhase, PhaseTheme> = {
  focus: { solid: "#FF453A", from: "#E0301F", to: "#FF8F66", glow: "255, 69, 58" },
  short: { solid: "#30D158", from: "#1C9E45", to: "#86EFA8", glow: "48, 209, 88" },
  long:  { solid: "#FF9F0A", from: "#E57F00", to: "#FFD25E", glow: "255, 159, 10" },
};

export const LEAF = "#3DB34A";
export const LEAF_DARK = "#26803A";
