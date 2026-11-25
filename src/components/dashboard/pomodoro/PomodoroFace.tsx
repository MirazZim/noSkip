import { useState, type ReactNode, type SyntheticEvent } from "react";
import { BellOff, Brain, Gauge, Pause, Play, RotateCcw, Shuffle, SkipForward, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { PHASE_LABEL, formatClock, isRunning, remainingMs, totalMs } from "@/lib/pomodoro";
import { tipsFor } from "@/lib/restTips";
import { pomodoro, useNow, usePomodoro } from "@/hooks/usePomodoro";
import { MiniTomato } from "./MiniTomato";
import { TimerDial } from "./TimerDial";
import { TomatoPile } from "./TomatoPile";
import { PHASE_THEME, type PhaseTheme } from "./theme";

// The Pomodoro side of the Life Score card: a tomato kitchen-timer dial, the
// set as a row of tiny tomatoes, a rest idea during breaks, and the week's
// tomato pile along the bottom.

/** Top-right of the score side: a timer glyph, or the live countdown while one runs. */
export function PomodoroHint() {
  const { state, settings } = usePomodoro();
  const running = isRunning(state);
  const now = useNow(running, 1000);
  const paused = !running && state.left !== null;
  if (!running && !paused) {
    return <Timer className="absolute right-4 top-4 h-3.5 w-3.5 text-muted-foreground/60" aria-label="Tap for Pomodoro" />;
  }
  const theme = PHASE_THEME[state.phase];
  return (
    <span
      className="absolute right-3.5 top-3.5 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
      style={{ background: `rgba(${theme.glow}, 0.15)`, color: theme.solid }}
      title={`${PHASE_LABEL[state.phase]} — tap to open`}
    >
      {running ? <Timer className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
      {formatClock(remainingMs(state, settings, now))}
    </span>
  );
}

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** `pileDeferred`: the card is still turning; the pile sets itself up once it's done. */
export function PomodoroFace({ pileDeferred = false }: { pileDeferred?: boolean }) {
  const { state, settings, ringing } = usePomodoro();
  const running = isRunning(state);
  const now = useNow(running, 250);
  const left = remainingMs(state, settings, now);
  const total = totalMs(state, settings);
  const theme = PHASE_THEME[state.phase];
  const fresh = !running && state.left === null;
  const onBreak = state.phase !== "focus";
  const done = Math.min(state.done, settings.rounds);
  const lastOfSet = done + 1 >= settings.rounds;
  const breakAfter = lastOfSet ? settings.long : settings.short;

  // When time runs out, the dial shows the session that just ended, run out (0:00, empty ring, its
  // own colour) for as long as the alarm rings; it refills for the next phase once the alarm stops.
  const dialTheme = ringing ? PHASE_THEME[ringing] : theme;
  const dialLeft = ringing ? 0 : left;
  const [mm, ss] = formatClock(dialLeft).split(":");
  const colonDim = running && Math.floor(left / 1000) % 2 === 1;   // a ticking clock's blinking colon

  const eyebrow = ringing === "focus" ? "Session complete"
    : ringing ? "Break's over"
    : state.phase === "focus" ? `Session ${done + 1} of ${settings.rounds}`
    : state.phase === "long" ? "Set complete · long break"
    : `Break · ${done} of ${settings.rounds} done`;

  const title = ringing === "focus" ? "Time to relax" : ringing ? "Back to focus" : PHASE_LABEL[state.phase];

  const subtitle = ringing
    ? `${PHASE_LABEL[state.phase]} · ${settings[state.phase]} min — stop the alarm, then start`
    : running
      ? `Ends at ${time(state.endsAt!)} · then ${onBreak ? "focus" : `${breakAfter} min off`}`
      : !fresh
        ? `Paused · ${formatClock(left)} left`
        : state.phase === "focus"
          ? `${settings.focus} min of deep work, then ${breakAfter} min off`
          : state.phase === "short"
            ? `${settings.short} min to rest — away from the screen`
            : `${settings.long} min. You've earned it.`;

  const status = ringing ? "Time's up" : running ? (onBreak ? "Resting" : "Focusing") : fresh ? "Ready" : "Paused";

  // Controls sit inside the clickable card: keep their clicks and keys from flipping it.
  const stop = (e: SyntheticEvent) => e.stopPropagation();

  return (
    <div className="relative isolate flex flex-1 flex-col">
      {/* A soft wash of the phase colour behind everything */}
      <div
        className="pointer-events-none absolute -inset-4 -z-10 transition-[background] duration-700"
        style={{ background: `radial-gradient(120% 90% at 12% 18%, rgba(${theme.glow}, 0.13), transparent 60%)` }}
      />
      <Gauge className="absolute right-0 top-0 h-3.5 w-3.5 text-muted-foreground/60" aria-label="Tap for Life score" />

      <div className="flex items-center gap-5">
        <TimerDial
          remaining={ringing ? 0 : total ? left / total : 0}
          theme={dialTheme}
          running={running}
          ringing={!!ringing}
          className="size-[124px] sm:size-[140px]"
        >
          <div className="flex items-baseline font-semibold leading-none tracking-[-0.04em] tabular-nums">
            <span className="text-[28px] sm:text-[32px]">{mm}</span>
            <span className={cn("mx-px text-[24px] transition-opacity duration-200 sm:text-[28px]", colonDim && "opacity-25")}>:</span>
            <span className="text-[28px] sm:text-[32px]">{ss}</span>
          </div>
          <span
            className="mt-1.5 rounded-full px-2 py-[3px] text-[8px] font-bold uppercase tracking-[0.16em]"
            style={{ color: dialTheme.solid, background: `rgba(${dialTheme.glow}, 0.14)` }}
          >
            {status}
          </span>
        </TimerDial>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
          <p
            className="mt-1 bg-clip-text pb-0.5 text-[26px] font-bold leading-none tracking-tight text-transparent"
            style={{ backgroundImage: `linear-gradient(100deg, ${theme.from}, ${theme.to})` }}
          >
            {title}
          </p>
          <p className="mt-1.5 truncate text-[12px] text-muted-foreground">{subtitle}</p>

          {/* The set: a tiny tomato per session, the current one filling up as it runs */}
          <div className="mt-3 flex items-center gap-0.5 text-foreground" aria-label={`${done} of ${settings.rounds} focus sessions done`}>
            {Array.from({ length: settings.rounds }, (_, i) => {
              const current = state.phase === "focus" && i === done;
              return (
                <MiniTomato
                  key={i}
                  size={settings.rounds > 6 ? 12 : 16}
                  state={i < done ? "done" : current ? "current" : "todo"}
                  fill={current && total ? 1 - left / total : 0}
                />
              );
            })}
            <span className="ml-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">{done}/{settings.rounds}</span>
          </div>

          <div className="mt-3.5 flex items-center gap-2" onClick={stop} onKeyDown={stop}>
            {ringing ? (
              <PrimaryButton theme={theme} onClick={pomodoro.stopAlarm} wide>
                <BellOff className="h-4 w-4" /> Stop alarm
              </PrimaryButton>
            ) : running ? (
              <PrimaryButton theme={theme} onClick={pomodoro.pause} label="Pause">
                <Pause className="h-4 w-4 fill-current" />
              </PrimaryButton>
            ) : (
              <PrimaryButton theme={theme} onClick={pomodoro.start} wide label={fresh ? `Start ${PHASE_LABEL[state.phase].toLowerCase()}` : "Resume"}>
                <Play className="h-3.5 w-3.5 fill-current" /> {fresh ? "Start" : "Resume"}
              </PrimaryButton>
            )}
            {!ringing && (
              <>
                <GlassButton label="Restart this session" onClick={pomodoro.reset} disabled={fresh}>
                  <RotateCcw className="h-3.5 w-3.5" />
                </GlassButton>
                <GlassButton
                  label={state.phase === "focus" ? "Skip to break — this session won't count" : "Skip to focus"}
                  onClick={pomodoro.skip}
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </GlassButton>
              </>
            )}
          </div>
        </div>
      </div>

      {onBreak && <RestTipPanel phase={state.phase as "short" | "long"} seed={state.done} theme={theme} />}

      {/* Full width, down to the card's bottom edge */}
      <TomatoPile className="-mx-4 -mb-4 mt-4" deferred={pileDeferred} />
    </div>
  );
}

function PrimaryButton({ theme, onClick, wide, label, children }: {
  theme: PhaseTheme; onClick: () => void; wide?: boolean; label?: string; children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold text-white transition-transform duration-150 hover:scale-[1.04] active:scale-95",
        wide ? "px-4" : "w-10",
      )}
      style={{
        background: `linear-gradient(180deg, ${theme.to}, ${theme.from})`,
        boxShadow: `0 8px 20px -8px rgba(${theme.glow}, 0.9), inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -1px 0 rgba(0,0,0,0.12)`,
        textShadow: "0 1px 1px rgba(0,0,0,0.18)",
      }}
    >
      {children}
    </button>
  );
}

function GlassButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06] text-foreground/75 ring-1 ring-inset ring-foreground/[0.08] transition-colors hover:bg-foreground/[0.11] hover:text-foreground disabled:opacity-35 disabled:hover:bg-foreground/[0.06]"
    >
      {children}
    </button>
  );
}

/** During a break: one idea for how to rest, and the neuroscience behind it. */
function RestTipPanel({ phase, seed, theme }: { phase: "short" | "long"; seed: number; theme: PhaseTheme }) {
  const tips = tipsFor(phase);
  // A different tip each break (and each day); "Another idea" steps through the rest.
  const [offset, setOffset] = useState(0);
  const tip = tips[(seed + new Date().getDate() + offset) % tips.length];

  return (
    <div
      className="relative mt-4 cursor-default overflow-hidden rounded-2xl border border-foreground/[0.07] p-3.5 pl-4"
      style={{ background: `linear-gradient(135deg, rgba(${theme.glow}, 0.1), hsl(var(--foreground) / 0.03) 55%)` }}
      onClick={(e) => e.stopPropagation()}   // reading isn't a request to flip the card
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span className="absolute inset-y-3 left-0 w-[3px] rounded-r-full" style={{ background: `linear-gradient(${theme.to}, ${theme.from})` }} />
      <div className="flex items-center gap-2">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
          style={{ background: `linear-gradient(180deg, ${theme.to}, ${theme.from})` }}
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
        <span className="font-semibold" style={{ color: theme.solid }}>Why it works · </span>
        {tip.why}
      </p>
    </div>
  );
}
