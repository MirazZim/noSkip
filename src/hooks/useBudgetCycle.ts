import { useEffect, useMemo, useState } from "react";
import { addMonths, endOfMonth, format, isAfter, isBefore, parseISO, setDate, startOfMonth, subMonths } from "date-fns";
import { loadCycleConfig, CYCLE_CHANGE_EVENT } from "@/components/expenses/BudgetManager";
import { useExpenses } from "@/hooks/useExpenses";

export type CycleType = "calendar" | "payday";
export interface CycleConfig { type: CycleType; payday: number }
export interface CycleRange { start: Date; end: Date }

/** The budget cycle `offset` cycles from the current one (0 = current). */
export function getCycleRangeForOffset(config: CycleConfig, offset: number): CycleRange {
  if (config.type === "calendar") {
    const ref = addMonths(new Date(), offset);
    return { start: startOfMonth(ref), end: endOfMonth(ref) };
  }
  const day = config.payday;
  const today = new Date();
  let currentStart: Date;
  if (today.getDate() >= day) {
    currentStart = setDate(new Date(today.getFullYear(), today.getMonth(), day), day);
  } else {
    const prev = subMonths(today, 1);
    currentStart = setDate(new Date(prev.getFullYear(), prev.getMonth(), day), day);
  }
  const targetStart = addMonths(currentStart, offset);
  const targetEnd = new Date(addMonths(targetStart, 1).getTime() - 86_400_000);
  return { start: targetStart, end: targetEnd };
}

export function formatCycleLabel(config: CycleConfig, range: CycleRange, withYear = true): string {
  return config.type === "payday"
    ? `${format(range.start, "MMM d")} – ${format(range.end, withYear ? "MMM d, yyyy" : "MMM d")}`
    : format(range.start, withYear ? "MMMM yyyy" : "MMMM");
}

/** The user's cycle setting (from Budget settings), kept live when it changes. */
export function useCycleConfig(): CycleConfig {
  const [config, setConfig] = useState<CycleConfig>(loadCycleConfig);
  useEffect(() => {
    const handler = (e: Event) => setConfig((e as CustomEvent<CycleConfig>).detail ?? loadCycleConfig());
    window.addEventListener(CYCLE_CHANGE_EVENT, handler);
    return () => window.removeEventListener(CYCLE_CHANGE_EVENT, handler);
  }, []);
  return config;
}

/** Expenses inside a cycle, which can straddle two calendar months. */
export function useCycleExpenses(range: CycleRange) {
  const m1 = useMemo(() => startOfMonth(range.start), [range]);
  const m2 = useMemo(() => startOfMonth(range.end), [range]);
  const { data: e1 } = useExpenses(m1);
  const { data: e2 } = useExpenses(m2);
  return useMemo(() => {
    if (!e1 && !e2) return undefined;
    const seen = new Set<string>();
    return [...(e1 || []), ...(e2 || [])].filter((e) => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      const d = parseISO(e.date);
      return !isBefore(d, range.start) && !isAfter(d, range.end);
    });
  }, [e1, e2, range]);
}
