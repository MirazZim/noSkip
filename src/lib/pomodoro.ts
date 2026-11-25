// Pomodoro timer: pure state transitions. The timer stores an end time rather
// than counting down, so it stays correct across reloads, tabs and sleep.

export type PomodoroPhase = "focus" | "short" | "long";

export const PHASE_LABEL: Record<PomodoroPhase, string> = { focus: "Focus", short: "Short break", long: "Long break" };

export interface PomodoroSettings {
  focus: number;    // minutes
  short: number;    // minutes
  long: number;     // minutes
  rounds: number;   // focus sessions before a long break
  alarm: AlarmStyle;
}

/** strong: rings until stopped · gentle: one soft chime · off: silent */
export type AlarmStyle = "strong" | "gentle" | "off";

export const DEFAULT_POMODORO: PomodoroSettings = { focus: 25, short: 5, long: 15, rounds: 4, alarm: "strong" };

export interface PomodoroState {
  phase: PomodoroPhase;
  done: number;           // focus sessions finished in this cycle
  endsAt: number | null;  // epoch ms while running
  left: number | null;    // ms left while paused; null = not started
  total: number | null;   // this session's length, fixed once started
}

export const IDLE_POMODORO: PomodoroState = { phase: "focus", done: 0, endsAt: null, left: null, total: null };

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

/** Settings from untrusted storage, with every field forced into range. */
export function cleanSettings(v: unknown): PomodoroSettings {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const d = DEFAULT_POMODORO;
  return {
    focus: clampInt(o.focus, 1, 180, d.focus),
    short: clampInt(o.short, 1, 60, d.short),
    long: clampInt(o.long, 1, 90, d.long),
    rounds: clampInt(o.rounds, 1, 12, d.rounds),
    alarm: o.alarm === "strong" || o.alarm === "gentle" || o.alarm === "off"
      ? o.alarm
      : o.sound === false ? "off" : d.alarm,   // settings saved before `alarm` had `sound`
  };
}

/** State from untrusted storage; anything malformed falls back to idle. */
export function cleanState(v: unknown): PomodoroState {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
  const phase = o.phase === "short" || o.phase === "long" ? o.phase : "focus";
  return {
    phase,
    done: clampInt(o.done, 0, 12, 0),
    endsAt: num(o.endsAt),
    left: num(o.left),
    total: num(o.total),
  };
}

export const phaseMs = (phase: PomodoroPhase, s: PomodoroSettings) =>
  (phase === "focus" ? s.focus : phase === "short" ? s.short : s.long) * 60_000;

export const isRunning = (st: PomodoroState) => st.endsAt !== null;

export const totalMs = (st: PomodoroState, s: PomodoroSettings) => st.total ?? phaseMs(st.phase, s);

export function remainingMs(st: PomodoroState, s: PomodoroSettings, now: number) {
  if (st.endsAt !== null) return Math.max(0, st.endsAt - now);
  return st.left ?? phaseMs(st.phase, s);
}

export function start(st: PomodoroState, s: PomodoroSettings, now: number): PomodoroState {
  if (isRunning(st)) return st;
  return { ...st, endsAt: now + remainingMs(st, s, now), left: null, total: totalMs(st, s) };
}

export function pause(st: PomodoroState, now: number): PomodoroState {
  if (st.endsAt === null) return st;
  return { ...st, endsAt: null, left: Math.max(0, st.endsAt - now) };
}

/** Restart the current phase from its full length, stopped. */
export const reset = (st: PomodoroState): PomodoroState => ({ ...st, endsAt: null, left: null, total: null });

/** Move to the next phase, stopped: focus → short break (or long, every `rounds`) → focus. */
export function advance(st: PomodoroState, s: PomodoroSettings): PomodoroState {
  const fresh = { endsAt: null, left: null, total: null };
  if (st.phase === "focus") {
    const done = st.done + 1;
    return { ...fresh, phase: done >= s.rounds ? "long" : "short", done };
  }
  return { ...fresh, phase: "focus", done: st.phase === "long" ? 0 : st.done };
}

/** Skip ahead. A focus session skipped before its end doesn't count toward the set (and drops no tomato). */
export function skip(st: PomodoroState, s: PomodoroSettings): PomodoroState {
  if (st.phase !== "focus") return advance(st, s);
  return { phase: "short", done: st.done, endsAt: null, left: null, total: null };
}

/** A focus session that ran to its end: one tomato for the week's pile. */
export interface FinishedTomato {
  completedAt: string;     // the scheduled end (ISO), the same in every tab
  minutes: number;
  setSize: number;
  completesSet: boolean;   // the last session before a long break: the set's tomatoes merge
}

export function finishedTomato(st: PomodoroState, s: PomodoroSettings): FinishedTomato | null {
  if (st.phase !== "focus" || st.endsAt === null) return null;
  return {
    completedAt: new Date(st.endsAt).toISOString(),
    minutes: Math.min(180, Math.max(1, Math.round(totalMs(st, s) / 60_000))),
    setSize: s.rounds,
    completesSet: st.done + 1 >= s.rounds,   // the same test advance() uses to pick the long break
  };
}

/** "mm:ss", rounding up so the display never reads 0:00 while time is left. */
export function formatClock(ms: number) {
  const secs = Math.ceil(ms / 1000);
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
}
