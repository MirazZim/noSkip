import { useEffect, useState, useSyncExternalStore } from "react";
import { playAlarm, primeAudio, stopSound } from "@/lib/alarmSound";
import {
  IDLE_POMODORO, advance, cleanSettings, cleanState, finishedTomato, pause, reset, skip, start,
  type FinishedTomato, type PomodoroPhase, type PomodoroSettings, type PomodoroState,
} from "@/lib/pomodoro";

// The Pomodoro timer lives in localStorage (this device), not Supabase: it's a
// per-device stopwatch, and a running timer must survive reloads and page
// changes. Tabs stay in step through the `storage` event.

const SETTINGS_KEY = "noskip.pomodoro.settings";
const STATE_KEY = "noskip.pomodoro.state";

function load<T>(key: string, clean: (v: unknown) => T): T {
  try {
    const raw = localStorage.getItem(key);
    return clean(raw ? JSON.parse(raw) : null);
  } catch {
    return clean(null);
  }
}

function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode etc. — keep it in memory */ }
}

let settings: PomodoroSettings = load(SETTINGS_KEY, cleanSettings);
let state: PomodoroState = load(STATE_KEY, cleanState);
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === SETTINGS_KEY) settings = load(SETTINGS_KEY, cleanSettings);
    else if (e.key === STATE_KEY) state = load(STATE_KEY, cleanState);
    else return;
    emit();
  });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

function setState(next: PomodoroState) {
  if (next === state) return;
  state = next;
  save(STATE_KEY, next);
  emit();
}

export function setPomodoroSettings(patch: Partial<PomodoroSettings>) {
  settings = cleanSettings({ ...settings, ...patch });
  save(SETTINGS_KEY, settings);
  emit();
}

// The phase whose end is being announced right now (this tab only), or null.
let ringing: PomodoroPhase | null = null;
let ringTimer = 0;
export const RING_SECONDS = 90;   // a strong alarm gives up after this, if nobody stops it

function stopAlarm() {
  window.clearTimeout(ringTimer);
  stopSound();
  if (ringing === null) return;
  ringing = null;
  emit();
}

export const pomodoro = {
  start: () => {
    primeAudio();          // inside the click, so the alarm is allowed to sound later
    askNotifications();
    stopAlarm();
    setState(start(state, settings, Date.now()));
  },
  pause: () => setState(pause(state, Date.now())),
  reset: () => { stopAlarm(); setState(reset(state)); },
  skip: () => { stopAlarm(); setState(skip(state, settings)); },
  /** Start over at round one of focus. */
  clear: () => { stopAlarm(); setState(IDLE_POMODORO); },
  stopAlarm,
  /**
   * If the running session has ended: move to the next phase and start ringing.
   * Returns the phase that ended and, for focus, the tomato it earned.
   */
  finishIfDue(now = Date.now()): { phase: PomodoroPhase; tomato: FinishedTomato | null } | null {
    if (state.endsAt === null || state.endsAt > now) return null;
    const ended = state.phase;
    const tomato = finishedTomato(state, settings);
    setState(advance(state, settings));
    ringing = ended;
    emit();
    if (settings.alarm !== "off") playAlarm(settings.alarm, RING_SECONDS);
    window.clearTimeout(ringTimer);
    ringTimer = window.setTimeout(stopAlarm, settings.alarm === "strong" ? RING_SECONDS * 1000 : 10_000);
    return { phase: ended, tomato };
  },
};

/** Ask once, from a click, so the alarm can also reach you outside the browser. */
function askNotifications() {
  try {
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
  } catch { /* unsupported */ }
}

export function usePomodoro() {
  const st = useSyncExternalStore(subscribe, () => state);
  const s = useSyncExternalStore(subscribe, () => settings);
  const r = useSyncExternalStore(subscribe, () => ringing);
  return { state: st, settings: s, ringing: r };
}

/** Date.now(), refreshed every `ms` while `active`. */
export function useNow(active: boolean, ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [active, ms]);
  return now;
}
