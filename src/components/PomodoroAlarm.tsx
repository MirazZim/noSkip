import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { pomodoro, usePomodoro, useNow } from "@/hooks/usePomodoro";
import { useRecordTomato } from "@/hooks/usePomodoroSessions";
import { PHASE_LABEL, formatClock, isRunning, remainingMs } from "@/lib/pomodoro";

const TOAST_ID = "pomodoro-alarm";

const MESSAGE: Record<"focus" | "set" | "break", { title: string; body: string; action: string }> = {
  focus: {
    title: "Time's up — relax now",
    body: "A tomato dropped into your pile. Step away from the screen; your card has a rest idea for this break.",
    action: "Start break",
  },
  set: {
    title: "Set complete — time for a long break",
    body: "Your tomatoes just merged into one big one. Step right away from work; your card has a rest idea.",
    action: "Start break",
  },
  break: { title: "Break's over", body: "Ready for the next focus session?", action: "Start focus" },
};

/**
 * Mounted once in AppLayout. Ends the Pomodoro session on time wherever the
 * user is in the app, and makes sure they notice: the alarm (see settings),
 * a system notification, vibration on phones, a toast, and a flashing tab
 * title — all until they stop it. While a session runs, the tab title counts down.
 */
export function PomodoroAlarm() {
  const { user } = useAuth();
  const { state, settings, ringing } = usePomodoro();
  const record = useRecordTomato();
  const running = isRunning(state);
  const now = useNow(running || ringing !== null, 1000);
  const baseTitle = useRef<string | null>(null);

  // Finish exactly on time, not on the next 1s tick. Waits for the signed-in
  // user so the tomato is filed to the right account.
  useEffect(() => {
    if (state.endsAt === null || !user) return;
    const id = window.setTimeout(() => {
      const ended = pomodoro.finishIfDue();
      if (!ended) return;
      if (ended.tomato) record(ended.tomato);
      announce(ended.phase !== "focus" ? "break" : ended.tomato?.completesSet ? "set" : "focus");
    }, Math.max(0, state.endsAt - Date.now()));
    return () => window.clearTimeout(id);
  }, [state.endsAt, user, record]);

  // The toast goes when the alarm stops, however it was stopped.
  useEffect(() => { if (ringing === null) toast.dismiss(TOAST_ID); }, [ringing]);

  // Tab title: flashes while ringing, counts down while running.
  useEffect(() => {
    if (!running && ringing === null) {
      if (baseTitle.current !== null) { document.title = baseTitle.current; baseTitle.current = null; }
      return;
    }
    if (baseTitle.current === null) baseTitle.current = document.title;
    document.title = ringing !== null
      ? (Math.floor(now / 1000) % 2 ? (ringing === "focus" ? "⏰ Time to relax!" : "⏰ Back to focus!") : "⏰ ⏰ ⏰")
      : `${formatClock(remainingMs(state, settings, now))} · ${PHASE_LABEL[state.phase]}`;
  }, [running, ringing, now, state, settings]);

  useEffect(() => () => { if (baseTitle.current !== null) document.title = baseTitle.current; }, []);

  return null;
}

function announce(kind: keyof typeof MESSAGE) {
  const m = MESSAGE[kind];

  toast(m.title, {
    id: TOAST_ID,
    description: m.body,
    duration: Infinity,
    action: { label: m.action, onClick: () => pomodoro.start() },
    cancel: { label: "Stop alarm", onClick: () => pomodoro.stopAlarm() },
    onDismiss: () => pomodoro.stopAlarm(),
  });

  try { navigator.vibrate?.([500, 200, 500, 200, 500, 600, 500, 200, 500, 200, 500]); } catch { /* unsupported */ }

  // Reaches the user in another app or tab. Not available everywhere (e.g. mobile browsers without a service worker).
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      const n = new Notification(m.title, { body: m.body, tag: "noskip-pomodoro", requireInteraction: true });
      n.onclick = () => { window.focus(); pomodoro.stopAlarm(); n.close(); };
    }
  } catch { /* unsupported */ }
}
