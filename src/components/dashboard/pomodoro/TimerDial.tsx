import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LEAF, LEAF_DARK, type PhaseTheme } from "./theme";

// The timer as a tomato kitchen timer, the gadget the Pomodoro Technique is
// named after: a dial with minute ticks, a gradient arc with a glossy tip that
// winds down from 12 o'clock, and a calyx on top so the ring reads as a tomato.
// It glows gently while running and rattles when the alarm goes off.

const C = 70;          // centre of the 140×140 box
const R = 56;          // arc radius
const STROKE = 10;
const LEN = 2 * Math.PI * R;

const TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2, major = i % 5 === 0;
  const r1 = major ? 42 : 44.2, r2 = 46.6;
  return {
    major,
    x1: C + r1 * Math.sin(a), y1: C - r1 * Math.cos(a),
    x2: C + r2 * Math.sin(a), y2: C - r2 * Math.cos(a),
  };
});

export function TimerDial({ remaining, theme, running, ringing, className, children }: {
  remaining: number;     // share of the session left, 1 → 0: the ring runs out with it
  theme: PhaseTheme;
  running: boolean;
  ringing: boolean;
  className?: string;    // sets the size
  children: ReactNode;   // the readout in the middle
}) {
  const uid = useId().replace(/:/g, "");
  const p = Math.max(0, Math.min(1, remaining));
  const glow = (a: number) => `rgba(${theme.glow}, ${a})`;
  const ease = "0.3s linear";

  return (
    <div className={cn("relative shrink-0", className)}>
      {/* Warm light behind the dial: breathes while the timer runs */}
      <div
        className={cn("pointer-events-none absolute -inset-[18%] rounded-full transition-opacity duration-500",
          running || ringing ? "opacity-100 motion-safe:animate-breathe" : "opacity-50")}
        style={{ background: `radial-gradient(circle, ${glow(0.32)} 0%, ${glow(0.1)} 45%, ${glow(0)} 70%)` }}
      />
      {/* Ringing: a ripple spreading out from the dial */}
      {ringing && <span className="absolute inset-[4%] rounded-full border-2 opacity-60 motion-safe:animate-ping" style={{ borderColor: theme.solid }} />}

      <svg viewBox="0 0 140 140" className={cn("relative h-full w-full overflow-visible", ringing && "motion-safe:animate-timer-ring")}
        style={{ transformOrigin: "50% 55%" }} aria-hidden="true">
        <defs>
          <linearGradient id={`arc-${uid}`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme.from} />
            <stop offset="100%" stopColor={theme.to} />
          </linearGradient>
          <radialGradient id={`face-${uid}`} cx="0.4" cy="0.32" r="0.8">
            <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.1" />
            <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0.02" />
          </radialGradient>
          <filter id={`tip-${uid}`} x="-80%" y="-80%" width="260%" height="260%">
            <feDropShadow dx="0" dy="1.2" stdDeviation="1.3" floodColor="#000" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* Face and minute ticks */}
        <circle cx={C} cy={C} r={48} fill={`url(#face-${uid})`} />
        <circle cx={C} cy={C} r={48} fill="none" stroke="hsl(var(--foreground))" strokeOpacity="0.07" strokeWidth="0.8" />
        {TICKS.map((t, i) => (
          <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke="hsl(var(--foreground))"
            strokeOpacity={t.major ? 0.38 : 0.14} strokeWidth={t.major ? 1.5 : 0.9} strokeLinecap="round" />
        ))}

        {/* Track, and the time left winding down from 12 o'clock. Butt ends, so the gap shows from the
            first seconds; the glossy tip rounds off the moving end. */}
        <circle cx={C} cy={C} r={R} fill="none" stroke={theme.solid} strokeOpacity="0.14" strokeWidth={STROKE} />
        <g transform={`rotate(-90 ${C} ${C})`}>
          <circle cx={C} cy={C} r={R} fill="none" stroke={`url(#arc-${uid})`} strokeWidth={STROKE} strokeLinecap="butt"
            strokeDasharray={LEN} strokeDashoffset={LEN * (1 - p)} strokeOpacity={p > 0.002 ? 1 : 0}
            style={{ transition: `stroke-dashoffset ${ease}, stroke ${ease}` }} />
          {p > 0.002 && (
            <g style={{ transform: `rotate(${p * 360}deg)`, transformOrigin: `${C}px ${C}px`, transition: `transform ${ease}` }}>
              <circle cx={C + R} cy={C} r={STROKE / 2} fill={theme.to} filter={`url(#tip-${uid})`} />
              <circle cx={C + R - 1.3} cy={C - 1.3} r={1.6} fill="#fff" fillOpacity="0.6" />
            </g>
          )}
        </g>

        {/* Calyx and stem, resting on top of the ring at 12 o'clock — above it, not over it, so
            they never hide where the ring is running out */}
        <g transform={`translate(${C} ${C - R - STROKE / 2 - 4.2})`}>
          <ellipse cx="0" cy="4" rx="7" ry="1.4" fill="#000" fillOpacity="0.28" />
          <g transform="scale(1 0.5)">
            {[0, 72, 144, 216, 288].map((a) => (
              <path key={a} d="M0 0 Q3 -4.2 0 -9.5 Q-3 -4.2 0 0Z" transform={`rotate(${a + 18})`}
                fill={LEAF} stroke={LEAF_DARK} strokeWidth="0.9" strokeLinejoin="round" />
            ))}
          </g>
          <path d="M0 -0.5 Q0.6 -5 4.2 -7" fill="none" stroke={LEAF_DARK} strokeWidth="2.3" strokeLinecap="round" />
        </g>
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
