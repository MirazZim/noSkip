// The week's tomato pile, worked out from finished focus sessions: one small
// tomato per session, and the session that completes a set merges that set's
// tomatoes into a single big one.

export interface TomatoSession {
  completed_at: string;
  minutes: number;
  set_size: number;
  completes_set: boolean;
}

export interface PileTomato {
  id: string;          // stable across devices and reloads (from the session's end time)
  size: number;        // 1 for one Pomodoro; the set size for a merged set
  members: string[];   // the single tomatoes it's made of (just itself, for a single)
}

/** One id per session end time, whatever format the timestamp arrived in. */
export const tomatoId = (completedAt: string) => `t${Date.parse(completedAt)}`;

/** Server rows and rows still queued on this device: one per end time, oldest first. */
export function mergeSessions<T extends TomatoSession>(...lists: T[][]): T[] {
  const byTime = new Map<number, T>();
  for (const list of lists) {
    for (const s of list) {
      const t = Date.parse(s.completed_at);
      if (!Number.isNaN(t) && !byTime.has(t)) byTime.set(t, s);
    }
  }
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([, s]) => s);
}

/**
 * The pile, oldest first. A set-completing session takes the most recent loose
 * tomatoes (up to the set size) into one big tomato. A set that began last week
 * merges whatever of it is in this week, but still counts as a full set.
 */
export function buildPile(sessions: TomatoSession[]): PileTomato[] {
  const pile: PileTomato[] = [];
  let loose: PileTomato[] = [];
  for (const s of sessions) {
    const id = tomatoId(s.completed_at);
    if (!s.completes_set || s.set_size <= 1) {
      const t = { id, size: 1, members: [id] };
      pile.push(t);
      loose.push(t);
      continue;
    }
    const taken = loose.slice(Math.max(0, loose.length - (s.set_size - 1)));
    loose = loose.slice(0, loose.length - taken.length);
    const gone = new Set(taken.map((t) => t.id));
    for (let i = pile.length - 1; i >= 0; i--) if (gone.has(pile[i].id)) pile.splice(i, 1);
    pile.push({ id: `set-${id}`, size: s.set_size, members: [...taken.map((t) => t.id), id] });
  }
  return pile;
}

export function pileSummary(sessions: TomatoSession[]) {
  return {
    count: sessions.length,
    minutes: sessions.reduce((n, s) => n + s.minutes, 0),
    sets: sessions.filter((s) => s.completes_set && s.set_size > 1).length,
  };
}

/** "3h 45m", "50m". */
export function formatFocusTime(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}
