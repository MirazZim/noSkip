import { useState, type ReactNode, type SyntheticEvent } from "react";
import { BellOff, Brain, Gauge, Pause, Play, RotateCcw, Shuffle, SkipForward, Timer } from "lucide-react";
import { ActivityRing } from "@/components/dashboard/Widget";
import { MAC } from "@/lib/macColors";
import { cn } from "@/lib/utils";
import { PHASE_LABEL, formatClock, isRunning, remainingMs, totalMs, type PomodoroPhase } from "@/lib/pomodoro";
import { tipsFor } from "@/lib/restTips";
import { pomodoro, useNow, usePomodoro } from "@/hooks/usePomodoro";
import { TomatoPile } from "./TomatoPile";

// The Pomodoro side of the Life Score card: the timer, a rest idea during
// breaks, and the week's tomato pile along the bottom.

const PHASE_COLOR: Record<PomodoroPhase, string> = { focus: MAC.red, short: MAC.green, long: MAC.teal };

/** Top-right of the score side: a timer glyph, or the live countdown while one runs. */
export function PomodoroHint() {
  const { state, settings } = usePomodoro();
  const running = isRunning(state);
  const now = useNow(running, 1000);
  const paused = !running && state.left !== null;
  if (!running && !paused) {
    return <Timer className="absolute right-4 top-4 h-3.5 w-3.5 text-muted-foreground/60" aria-label="Tap for Pomodoro" />;
  }
  const color = PHASE_COLOR[state.phase];
  return (
    <span
      className="absolute right-3.5 top-3.5 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
      style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
      title={`${PHASE_LABEL[state.phase]} — tap to open`}
    >
      {running ? <Timer className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
      {formatClock(remainingMs(state, settings, now))}
    </span>
  );
}

/** `pileDeferred`: the card is still turning; the pile sets itself up once it's done. */
export function PomodoroFace({ pileDeferred = false }: { pileDeferred?: boolean }) {
  const { state, settings, ringing } = usePomodoro();
  const running = isRunning(state);
  const now = useNow(running, 250);
  const onBreak = state.phase !== "focus";
  const left = remainingMs(state, settings, now);
  const total = totalMs(state, settings);
  const color = PHASE_COLOR[state.phase];
  const fresh = !running && state.left === null;
  const done = Math.min(state.done, settings.rounds);
  const endsAt = state.endsAt ? new Date(state.endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;

  // Controls sit inside the clickable card: keep their clicks and keys from flipping it.
  const stop = (e: SyntheticEvent) => e.stopPropagation();

  return (
    <>
      <Gauge className="absolute right-4 top-4 h-3.5 w-3.5 text-muted-foreground/60" aria-label="Tap for Life score" />
      <div className="flex flex-1 flex-col">
        <div className="flex items-center gap-5">
          <div className={cn("relative rounded-full", ringing && "animate-pulse")}>
            {ringing && <span className="absolute inset-0 animate-ping rounded-full opacity-30" style={{ background: color }} />}
            <ActivityRing pct={total ? left / total : 0} size={128} stroke={11} color={color}>
              <span className="text-[30px] font-semibold leading-none tracking-tight tabular-nums">{formatClock(left)}</span>
              <span className="mt-1 text-[8px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                {ringing ? "Time's up" : running ? "Remaining" : fresh ? "Ready" : "Paused"}
              </span>
            </ActivityRing>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[24px] font-semibold leading-none tracking-tight" style={{ color }}>
              {ringing === "focus" ? "Time to relax" : ringing ? "Back to focus" : PHASE_LABEL[state.phase]}
            </p>
            <p className="mt-1.5 truncate text-[12px] text-muted-foreground">
              {ringing
                ? `${PHASE_LABEL[state.phase]} · ${settings[state.phase]} min — stop the alarm, then start`
                : endsAt ? `Ends at ${endsAt}` : `${settings.focus} min focus · ${settings.short} min break`}
            </p>

            {/* Focus sessions in this set; at the last, the set's tomatoes merge and the long break starts */}
            <div className="mt-3 flex items-center gap-1.5" aria-label={`${done} of ${settings.rounds} focus sessions done`}>
              {Array.from({ length: settings.rounds }, (_, i) => {
                const current = state.phase === "focus" && i === done;
                return (
                  <span
                    key={i}
                    className="h-2 w-2 rounded-full transition-colors"
                    style={i < done
                      ? { background: MAC.red }
                      : { background: "hsl(var(--foreground) / 0.1)", boxShadow: current ? `inset 0 0 0 1.5px ${MAC.red}` : undefined }}
                  />
                );
              })}
              <span className="ml-1 text-[11px] text-muted-foreground tabular-nums">{done}/{settings.rounds}</span>
            </div>

            <div className="mt-3.5 flex items-center gap-2" onClick={stop} onKeyDown={stop}>
              {ringing ? (
                <button
                  type="button"
                  onClick={pomodoro.stopAlarm}
                  className="flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
                  style={{ background: color, boxShadow: `0 6px 18px -6px ${color}` }}
                >
                  <BellOff className="h-4 w-4" /> Stop alarm
                </button>
              ) : (
                <button
                  type="button"
                  onClick={running ? pomodoro.pause : pomodoro.start}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
                  style={{ background: color, boxShadow: `0 6px 18px -6px ${color}` }}
                  aria-label={running ? "Pause" : fresh ? `Start ${PHASE_LABEL[state.phase].toLowerCase()}` : "Resume"}
                  title={running ? "Pause" : fresh ? `Start ${PHASE_LABEL[state.phase].toLowerCase()}` : "Resume"}
                >
                  {running ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
                </button>
              )}
              <IconButton label="Restart this session" onClick={pomodoro.reset} disabled={fresh}>
                <RotateCcw className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                label={state.phase === "focus" ? "Skip to break — this session won't count" : "Skip to focus"}
                onClick={pomodoro.skip}
              >
                <SkipForward className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          </div>
        </div>

        {onBreak && <RestTipPanel phase={state.phase as "short" | "long"} seed={state.done} color={color} />}

        {/* Full width, down to the card's bottom edge */}
        <TomatoPile className="-mx-4 -mb-4 mt-4" deferred={pileDeferred} />
      </div>
    </>
  );
}

/** During a break: one idea for how to rest, and the neuroscience behind it. */
function RestTipPanel({ phase, seed, color }: { phase: "short" | "long"; seed: number; color: string }) {
  const tips = tipsFor(phase);
  // A different tip each break (and each day); "Another idea" steps through the rest.
  const [offset, setOffset] = useState(0);
  const tip = tips[(seed + new Date().getDate() + offset) % tips.length];

  return (
    <div
      className="mt-4 cursor-default rounded-2xl border border-foreground/[0.06] bg-foreground/[0.04] p-3.5"
      onClick={(e) => e.stopPropagation()}   // reading isn't a request to flip the card
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
          style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
        >
          <Brain className="h-3.5 w-3.5" />
        </span>
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold">{tip.title}</p>
        <button
          type="button"
          onClick={() => setOffset((o) => o + 1)}
          className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
        >
          <Shuffle className="h-3 w-3" /> Another idea
        </button>
      </div>
      <p className="mt-2 text-[12.5px] leading-snug text-foreground/90">{tip.action}</p>
      <p className="mt-1.5 text-[11.5px] leading-snug text-muted-foreground">
        <span className="font-semibold" style={{ color }}>Why it works · </span>
        {tip.why}
      </p>
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/[0.07] text-foreground/80 transition-colors hover:bg-foreground/[0.12] disabled:opacity-40 disabled:hover:bg-foreground/[0.07]"
    >
      {children}
    </button>
  );
}
