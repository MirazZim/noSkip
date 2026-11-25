import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { addWeeks, startOfWeek } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { FinishedTomato } from "@/lib/pomodoro";
import { mergeSessions, type TomatoSession } from "@/lib/tomatoPile";

// Finished focus sessions: the tomatoes in the dashboard's weekly pile.
// A finished session is queued on this device first, so its tomato drops at
// once (even offline), then sent to pomodoro_sessions. It leaves the queue
// only after the server copy is in the cache, so it never blinks out.

const QUEUE_KEY = "noskip.pomodoro.unsynced";

interface QueuedTomato extends TomatoSession { user_id: string }

const isQueued = (v: unknown): v is QueuedTomato => {
  const o = v as Partial<QueuedTomato> | null;
  return !!o && typeof o.user_id === "string" && typeof o.completed_at === "string" && typeof o.minutes === "number"
    && typeof o.set_size === "number" && typeof o.completes_set === "boolean";
};

function loadQueue(): QueuedTomato[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter(isQueued) : [];
  } catch {
    return [];
  }
}

let queue: QueuedTomato[] = loadQueue();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

function setQueue(next: QueuedTomato[]) {
  queue = next;
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(next)); } catch { /* keep it in memory */ }
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== QUEUE_KEY) return;
    queue = loadQueue();
    listeners.forEach((l) => l());
  });
}

let flushing = false;

async function flush(userId: string, qc: QueryClient) {
  const mine = queue.filter((r) => r.user_id === userId);
  if (flushing || !mine.length) return;
  flushing = true;
  let sent = false;
  try {
    // completed_at is the session's scheduled end, so a second tab sending the same session is a no-op.
    const { error } = await supabase
      .from("pomodoro_sessions")
      .upsert(mine, { onConflict: "user_id,completed_at", ignoreDuplicates: true });
    // A row the database rejects (code 23…) would fail forever, so drop it. Anything else (offline…) retries later.
    if (error && !error.code?.startsWith("23")) return;
    if (!error) await qc.invalidateQueries({ queryKey: ["pomodoro-sessions", userId] });
    const done = new Set(mine.map((r) => r.completed_at));
    setQueue(queue.filter((r) => !(r.user_id === userId && done.has(r.completed_at))));
    sent = !error;
  } finally {
    flushing = false;
  }
  // Anything queued while that request was in flight.
  if (sent && queue.some((r) => r.user_id === userId)) void flush(userId, qc);
}

const weekStartOf = (d: Date) => startOfWeek(d, { weekStartsOn: 1 }).getTime();

/** Monday 00:00 of the current week (local time), as epoch ms. Moves on when the next week starts. */
export function useWeekStart() {
  const [start, setStart] = useState(() => weekStartOf(new Date()));
  useEffect(() => {
    const check = () => setStart(weekStartOf(new Date()));
    const id = window.setTimeout(check, Math.max(1000, addWeeks(start, 1).getTime() - Date.now() + 1000));
    // Timers can run late after the device sleeps, so check again whenever the app comes back.
    document.addEventListener("visibilitychange", check);
    return () => { window.clearTimeout(id); document.removeEventListener("visibilitychange", check); };
  }, [start]);
  return start;
}

/** This week's finished sessions (synced or still queued), oldest first. */
export function useWeekTomatoes() {
  const { user } = useAuth();
  const weekStart = useWeekStart();
  const query = useQuery({
    queryKey: ["pomodoro-sessions", user?.id, weekStart],
    queryFn: async (): Promise<TomatoSession[]> => {
      const { data, error } = await supabase
        .from("pomodoro_sessions")
        .select("completed_at, minutes, set_size, completes_set")
        .gte("completed_at", new Date(weekStart).toISOString())
        .order("completed_at", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
  const queued = useSyncExternalStore(subscribe, () => queue);
  const sessions = useMemo(
    () => mergeSessions<TomatoSession>(
      query.data ?? [],
      queued.filter((r) => r.user_id === user?.id && Date.parse(r.completed_at) >= weekStart),
    ),
    [query.data, queued, user?.id, weekStart],
  );
  // An error still counts as loaded: the queued tomatoes show, and the rest arrive on retry.
  return { sessions, ready: !!user && query.status !== "pending" };
}

/**
 * Records finished focus sessions, and sends anything still queued from
 * earlier (offline, closed tab). Mount once: PomodoroAlarm.
 */
export function useRecordTomato() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const send = () => void flush(userId, qc);
    send();
    window.addEventListener("online", send);
    const id = window.setInterval(send, 60_000);
    return () => { window.removeEventListener("online", send); window.clearInterval(id); };
  }, [userId, qc]);

  return useCallback((t: FinishedTomato) => {
    if (!userId) return;
    if (!queue.some((r) => r.user_id === userId && r.completed_at === t.completedAt)) {
      setQueue([...queue, {
        user_id: userId,
        completed_at: t.completedAt,
        minutes: t.minutes,
        set_size: t.setSize,
        completes_set: t.completesSet,
      }]);
    }
    void flush(userId, qc);
  }, [userId, qc]);
}
