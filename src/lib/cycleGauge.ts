import { addDays, differenceInCalendarDays, startOfDay } from "date-fns";

// The numbers behind the Expenses hero's liquid tank. Pure, so it's tested.
//
// The tank always shows MONEY left, measured against a pot:
//   the overall budget, if there is one
//   otherwise what was earned this cycle
// It drains as you spend, and a pace line marks how much should still be
// left by today. With neither a budget nor income there is no pot, and the
// tank stays empty ("calm").

export type GaugeStatus = "calm" | "ok" | "fast" | "over";
export type GaugeSource = "budget" | "income" | null;

export interface CycleGauge {
  spent: number;
  /** The pot the tank measures against: the budget, or the cycle's income. */
  budget: number | null;
  source: GaugeSource;
  daysTotal: number;
  /** Days already gone, today included. */
  daysUsed: number;
  /** Days still to come after today (0 on the last day, and for past cycles). */
  daysLeft: number;
  /** 0–1: how full the tank is. */
  fill: number;
  /** 0–1: where the tank should be right now if spending were even. Null without a budget. */
  pace: number | null;
  status: GaugeStatus;
  /** Budget minus spent (negative when over). Null without a budget. */
  left: number | null;
  /** What can still go out per day, today included, to finish on budget. */
  safePerDay: number | null;
  /** When spending "fast": the day the money runs out if the average holds. */
  dryDate: Date | null;
  avgPerDay: number;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function cycleGauge({
  spent, budget, income = 0, start, end, now = new Date(),
}: {
  spent: number;
  budget: number | null | undefined;
  /** Earned this cycle: the pot when there's no budget. */
  income?: number;
  start: Date;
  end: Date;
  now?: Date;
}): CycleGauge {
  const daysTotal = Math.max(1, differenceInCalendarDays(end, start) + 1);
  const daysUsed = Math.min(daysTotal, Math.max(0, differenceInCalendarDays(now, start) + 1));
  const daysLeft = Math.max(0, daysTotal - daysUsed);
  const elapsed = daysUsed / daysTotal;
  const avgPerDay = spent / Math.max(1, daysUsed);

  const source: GaugeSource = budget && budget > 0 ? "budget" : income > 0 ? "income" : null;
  if (!source) {
    return {
      spent, budget: null, source, daysTotal, daysUsed, daysLeft,
      fill: 0, pace: null, status: "calm",
      left: null, safePerDay: null, dryDate: null, avgPerDay,
    };
  }
  budget = source === "budget" ? (budget as number) : income;

  const left = budget - spent;
  const fill = clamp01(left / budget);
  const pace = clamp01(1 - elapsed);
  // A little slack so one coffee doesn't flip the colour
  const status: GaugeStatus = left < 0 ? "over" : fill + 0.02 < pace ? "fast" : "ok";
  // "fast" means the money won't last the cycle at the average so far, so
  // this always lands before the end
  const dryDate = status === "fast" ? addDays(startOfDay(now), Math.floor(left / avgPerDay)) : null;
  return {
    spent, budget, source, daysTotal, daysUsed, daysLeft,
    fill, pace, status, left, dryDate,
    safePerDay: Math.max(0, left) / (daysLeft + 1),
    avgPerDay,
  };
}

/** One colour per status: the tank's liquid, the hero's glow and the page's backdrop follow it. */
export const GAUGE_COLORS: Record<GaugeStatus, string> = {
  calm: "#38bdf8",
  ok: "#34d399",
  fast: "#fbbf24",
  over: "#fb7185",
};
