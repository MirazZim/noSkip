import { useId, useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { Sunrise, Sunset } from "lucide-react";
import { DAY_STOPS, SUNRISE, SUNSET, sunPosition } from "./sky";

// ─── Today as the sun's path ──────────────────────────────────────────────────
// The sun's real arc through today, midnight to midnight: above the horizon by
// day, below it at night, coloured with the sky of each hour. What's passed is
// drawn solid and what's to come dashed; a ring marks the real "now". Drag the
// sun (or moon, after dark) along its path — or use the arrow keys — to travel
// through the day, and the watch and the card's sky follow along.

const pct = (m: number) => `${(m / 1440) * 100}%`;
const fmt = (m: number) => {
  const h = Math.floor(m / 60) % 24, mm = Math.floor(m % 60);
  return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

// Path space: 1440 wide (a minute each), 100 tall, horizon across the middle.
const HORIZON = 50;
const PEAK = sunPosition(720).alt;
const yAt = (m: number) => HORIZON - (sunPosition(m).alt / PEAK) * 38;
const pointsBetween = (from: number, to: number) => {
  const out: string[] = [];
  for (let m = from; m < to; m += 10) out.push(`${m},${yAt(m).toFixed(2)}`);
  out.push(`${to},${yAt(to).toFixed(2)}`);
  return out;
};
const ARC = `M ${pointsBetween(0, 1440).join(" L ")}`;
/** Daylight: the arc above the horizon, closed along it. */
const DAY_AREA = `M ${SUNRISE},${HORIZON} L ${pointsBetween(SUNRISE, SUNSET).join(" L ")} L ${SUNSET},${HORIZON} Z`;
/** Night: the dips below the horizon either side of the day. */
const NIGHT_AREA =
  `M 0,${HORIZON} L ${pointsBetween(0, SUNRISE).join(" L ")} Z ` +
  `M ${SUNSET},${HORIZON} L ${pointsBetween(SUNSET, 1440).join(" L ")} L 1440,${HORIZON} Z`;

export function DayTimeline({
  minute, realMinute, glow, onScrub, onScrubEnd, barRef,
}: {
  minute: number;              // the time being shown, minutes after midnight
  realMinute: number;          // the actual time now
  glow: string;                // sun / moon colour for the knob's halo
  onScrub: (minute: number) => void;
  onScrubEnd: () => void;
  barRef?: Ref<HTMLDivElement>;  // the horizon (rain splashes on it)
}) {
  const uid = useId().replace(/:/g, "");
  const bar = useRef<HTMLDivElement>(null);
  const active = useRef(false);

  const minuteAt = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1439.9, ((e.clientX - r.left) / r.width) * 1440));
  };
  const end = () => {
    if (!active.current) return;
    active.current = false;
    onScrubEnd();
  };
  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 60 : 15;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") onScrub(Math.min(1439.9, minute + step));
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") onScrub(Math.max(0, minute - step));
    else return;
    e.preventDefault();
    onScrubEnd();
  };

  const knobY = yAt(minute);
  const sunUp = knobY <= HORIZON + 2;   // a little past sunset the moon takes over
  const nowY = yAt(realMinute);
  // Strokes keep their on-screen width however the path is stretched.
  const line = { vectorEffect: "non-scaling-stroke" } as const;

  return (
    <div className="relative mt-3">
      <div
        ref={bar}
        role="slider"
        tabIndex={0}
        aria-label="Travel through today"
        aria-valuemin={0}
        aria-valuemax={1440}
        aria-valuenow={Math.round(minute)}
        aria-valuetext={fmt(minute)}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          active.current = true;
          onScrub(minuteAt(e));
        }}
        onPointerMove={(e) => { if (active.current) onScrub(minuteAt(e)); }}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={onKey}
        className="relative h-7 cursor-grab touch-none select-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/60 active:cursor-grabbing"
      >
        <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="1" y2="0">
              {DAY_STOPS.map((s) => <stop key={s.offset} offset={s.offset} stopColor={s.color} />)}
            </linearGradient>
            <linearGradient id={`day-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFD27A" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#FFD27A" stopOpacity={0} />
            </linearGradient>
            <linearGradient id={`night-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#818CF8" stopOpacity={0} />
              <stop offset="100%" stopColor="#818CF8" stopOpacity={0.18} />
            </linearGradient>
            <clipPath id={`past-${uid}`}><rect x={0} y={-20} width={realMinute} height={140} /></clipPath>
            <clipPath id={`next-${uid}`}><rect x={realMinute} y={-20} width={1440 - realMinute} height={140} /></clipPath>
          </defs>

          {/* Daylight glowing above the horizon, night pooling below it */}
          <path d={DAY_AREA} fill={`url(#day-${uid})`} />
          <path d={NIGHT_AREA} fill={`url(#night-${uid})`} />

          {/* The horizon, with a tick every three hours */}
          <line x1={0} y1={HORIZON} x2={1440} y2={HORIZON} stroke="hsl(var(--foreground) / 0.18)" strokeWidth={1} style={line} />
          {Array.from({ length: 9 }, (_, i) => (
            <line key={i} x1={i * 180} y1={HORIZON - 4} x2={i * 180} y2={HORIZON + 4}
              stroke="hsl(var(--foreground) / 0.22)" strokeWidth={1} style={line} />
          ))}

          {/* The sun's path: travelled so far, then still to come */}
          <path d={ARC} fill="none" stroke={`url(#sky-${uid})`} strokeWidth={2.5} strokeLinecap="round"
            clipPath={`url(#past-${uid})`} style={line} />
          <path d={ARC} fill="none" stroke={`url(#sky-${uid})`} strokeWidth={1.5} strokeDasharray="1 5" strokeLinecap="round"
            opacity={0.7} clipPath={`url(#next-${uid})`} style={line} />
        </svg>

        {/* The horizon itself, for rain to splash on */}
        <div ref={barRef} className="pointer-events-none absolute inset-x-0 h-px" style={{ top: `${HORIZON}%` }} />

        {/* The real "now" — only worth marking once you've travelled away from it */}
        {Math.abs(minute - realMinute) > 8 && (
          <span className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-foreground/70 bg-card"
            style={{ left: pct(realMinute), top: `${nowY}%` }} />
        )}

        {/* A faint plumb line from the sun (or moon) down to the horizon */}
        <span className="pointer-events-none absolute w-px -translate-x-1/2"
          style={{
            left: pct(minute),
            top: `${Math.min(knobY, HORIZON)}%`,
            height: `${Math.abs(knobY - HORIZON)}%`,
            background: `linear-gradient(${knobY < HORIZON ? "180deg" : "0deg"}, ${sunUp ? glow : "#C7D2FE"}aa, transparent)`,
          }} />

        {/* The time being shown: the sun by day, a crescent moon by night */}
        {sunUp ? (
          <span className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: pct(minute), top: `${knobY}%`,
              background: `radial-gradient(circle at 38% 35%, #FFFBEB, #FFE3A3 45%, ${glow})`,
              boxShadow: `0 0 0 4px ${glow}2e, 0 0 16px 2px ${glow}`,
            }} />
        ) : (
          <span className="pointer-events-none absolute h-3.5 w-3.5 rounded-full"
            style={{
              left: pct(minute), top: `${knobY}%`,
              boxShadow: "inset -4px 2px 0 0 #F4EFE1, 0 0 14px 1px #C7D2FE88",
              transform: "translate(-50%, -50%) rotate(-20deg)",
            }} />
        )}

        {/* Sunrise and sunset, tucked into the empty corners where the path crosses the horizon */}
        <span aria-hidden="true" className="pointer-events-none absolute inline-flex items-center gap-0.5 pl-1.5 text-[8px] font-medium leading-none text-muted-foreground/70"
          style={{ left: pct(SUNRISE), top: `calc(${HORIZON}% + 3px)` }}>
          <Sunrise className="h-2.5 w-2.5" /> 6 AM
        </span>
        <span aria-hidden="true" className="pointer-events-none absolute inline-flex -translate-x-full items-center gap-0.5 pr-1.5 text-[8px] font-medium leading-none text-muted-foreground/70"
          style={{ left: pct(SUNSET), top: `calc(${HORIZON}% + 3px)` }}>
          <Sunset className="h-2.5 w-2.5" /> 6 PM
        </span>
      </div>
    </div>
  );
}
