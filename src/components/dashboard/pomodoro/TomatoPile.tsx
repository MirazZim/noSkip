import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWeekTomatoes } from "@/hooks/usePomodoroSessions";
import { buildPile, formatFocusTime, pileSummary } from "@/lib/tomatoPile";
import { PileWorld } from "./pileWorld";
import { drawPile } from "./tomatoArt";
import { useTilt } from "./useTilt";
import { MiniTomato } from "./MiniTomato";

const reducedMotion = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * This week's finished Pomodoros as a pile of tomatoes. A finished session
 * drops a tomato in; a finished set merges its tomatoes into one big one. Tilt
 * the phone and they roll; tap or drag to stir them. Clears every Monday.
 */
export function TomatoPile({ className, deferred = false }: {
  className?: string;
  deferred?: boolean;   // the card is mid-flip: wait, so laying out the pile doesn't stall the turn
}) {
  const { sessions, ready } = useWeekTomatoes();
  const pile = useMemo(() => buildPile(sessions), [sessions]);
  const summary = useMemo(() => pileSummary(sessions), [sessions]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [world] = useState(() => new PileWorld());
  const [shown, setShown] = useState(false);
  const wakeRef = useRef<() => void>(() => {});
  const laidOut = useRef(false);
  const latest = useRef({ pile, ready });
  latest.current = { pile, ready };

  // Pile → world. The first time, the week is laid out at rest; after that new tomatoes drop in.
  const syncWorld = useCallback(() => {
    const { pile, ready } = latest.current;
    if (!ready || !world.sized) return;
    const first = !laidOut.current;
    world.sync(pile, !first && !reducedMotion());
    if (first) { world.settle(); laidOut.current = true; }
    wakeRef.current();
  }, [world]);

  useEffect(syncWorld, [pile, ready, syncWorld]);

  // Draw loop: runs while anything moves and stops once the pile is still.
  useEffect(() => {
    if (deferred) return;
    const wrap = wrapRef.current, canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;
    let raf = 0, last = 0, running = false, dpr = 1;

    const frame = (t: number) => {
      world.advance(last ? (t - last) / 1000 : 1 / 60);
      last = t;
      drawPile(ctx, world, dpr);
      if (world.asleep) { running = false; return; }
      raf = requestAnimationFrame(frame);
    };
    wakeRef.current = () => {
      if (running) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    };

    const fit = () => {
      // Layout size, not getBoundingClientRect: this side mounts while the card
      // is turned edge-on mid-flip, when its on-screen width is about zero.
      // The canvas is inset from the tray's sides, clear of the card's rounded corners.
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      world.resize(width, height);
      syncWorld();
      drawPile(ctx, world, dpr);
      setShown(true);
      wakeRef.current();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    fit();

    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      running = false;
      wakeRef.current = () => {};
    };
  }, [world, syncWorld, deferred]);

  const tilt = useTilt((x, y) => {
    world.setGravity(x, y);
    if (!world.asleep) wakeRef.current();
  });

  // Tap to make them hop; press and drag to push them around.
  const local = (e: PointerEvent) => {
    const canvas = canvasRef.current!, r = canvas.getBoundingClientRect();
    // The card scales up a touch on hover; map screen pixels back to the pile's own.
    const sx = r.width ? canvas.clientWidth / r.width : 1, sy = r.height ? canvas.clientHeight / r.height : 1;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const p = local(e);
    world.poke(p.x, p.y);
    world.setPointer(p.x, p.y);
    wakeRef.current();
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.buttons && e.pointerType === "mouse") return;
    const p = local(e);
    world.setPointer(p.x, p.y);
    wakeRef.current();
  };
  const onUp = () => world.clearPointer();

  const label = summary.count
    ? `This week: ${summary.count} finished Pomodoro${summary.count === 1 ? "" : "s"}${summary.sets ? `, ${summary.sets} full set${summary.sets === 1 ? "" : "s"}` : ""}`
    : "This week's tomato pile is empty";

  return (
    <div
      className={cn("select-none", className)}
      onClick={(e) => e.stopPropagation()}   // playing with the pile doesn't flip the card
      onKeyDown={(e) => e.stopPropagation()}
    >
      {/* The week in words, above the pile so tomatoes never cover it */}
      <div className="flex min-h-[26px] items-center justify-between gap-2 px-4 pb-1">
        <div className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.16em]">This week</span>
          {summary.count > 0 && (
            <>
              <span className="h-3 w-px shrink-0 bg-foreground/15" />
              <MiniTomato size={13} className="shrink-0" />
              <span className="truncate tabular-nums">
                <span className="font-semibold text-foreground">{summary.count}</span> {summary.count === 1 ? "Pomodoro" : "Pomodoros"}
                {" · "}{formatFocusTime(summary.minutes)} focused
                {summary.sets > 0 && <> · <span className="font-semibold text-foreground">{summary.sets}</span> {summary.sets === 1 ? "set" : "sets"}</>}
              </span>
            </>
          )}
        </div>
        {tilt.needsPermission && summary.count > 0 && (
          <button
            type="button"
            onClick={() => void tilt.request()}
            className="flex shrink-0 items-center gap-1 rounded-full bg-foreground/[0.07] px-2 py-0.5 text-[11px] font-medium text-muted-foreground ring-1 ring-inset ring-foreground/[0.08] transition-colors hover:text-foreground"
          >
            <Smartphone className="h-3 w-3" /> Tilt to roll
          </button>
        )}
      </div>

      <div
        ref={wrapRef}
        role="img"
        aria-label={label}
        className="relative overflow-hidden"
        style={{
          height: pileHeight(pile),
          touchAction: "pan-y",   // a vertical swipe still scrolls the page
          // Warm light pooling under the pile, over a faint floor.
          background: "radial-gradient(90% 120% at 50% 120%, rgba(255, 99, 71, 0.16), transparent 62%), linear-gradient(to bottom, transparent, hsl(var(--foreground) / 0.045))",
        }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onUp}
      >
        <span className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-foreground/15 to-transparent" />
        <canvas
          ref={canvasRef}
          className={cn("absolute inset-y-0 left-3.5 right-3.5 h-full transition-opacity duration-300", shown ? "opacity-100" : "opacity-0")}
          aria-hidden="true"
        />
        {ready && summary.count === 0 && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 px-6 text-center text-[12px] text-muted-foreground">
            <MiniTomato size={14} state="todo" className="shrink-0 text-foreground" />
            Finish a focus session and your first tomato lands here.
          </p>
        )}
      </div>
    </div>
  );
}

/** Room for the week so far: a shallow strip for a few tomatoes, deeper as the pile grows. */
function pileHeight(pile: { size: number }[]) {
  const pomodoros = pile.reduce((n, t) => n + t.size, 0);
  return pomodoros === 0 ? 48 : pomodoros <= 12 ? 56 : pomodoros <= 30 ? 84 : 116;
}
