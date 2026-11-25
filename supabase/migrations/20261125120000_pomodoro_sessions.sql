-- ============================================================
-- Pomodoro tomatoes
--
-- One row per finished focus session. The dashboard drops a tomato into the
-- week's pile for each one (Monday-start week, worked out by the app in the
-- user's own time zone). The row that finishes a set — the last focus session
-- before a long break — has completes_set = true, and that set's tomatoes merge
-- into one big tomato. Older weeks stay here as history; the pile just stops
-- showing them.
--
-- completed_at is the session's scheduled end, not the insert time, so two tabs
-- finishing the same session send the same row and the unique key keeps one.
-- ============================================================

CREATE TABLE public.pomodoro_sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  completed_at  TIMESTAMPTZ NOT NULL,
  minutes       SMALLINT NOT NULL CHECK (minutes BETWEEN 1 AND 180),
  set_size      SMALLINT NOT NULL DEFAULT 4 CHECK (set_size BETWEEN 1 AND 12),
  completes_set BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Also the index behind "this user's sessions since Monday".
  CONSTRAINT pomodoro_sessions_user_completed_key UNIQUE (user_id, completed_at)
);

ALTER TABLE public.pomodoro_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own pomodoro sessions" ON public.pomodoro_sessions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own pomodoro sessions" ON public.pomodoro_sessions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own pomodoro sessions" ON public.pomodoro_sessions FOR DELETE USING (auth.uid() = user_id);

-- A session finished on one device drops its tomato on the others live (see useRealtimeSync).
ALTER PUBLICATION supabase_realtime ADD TABLE public.pomodoro_sessions;
