import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWeekTomatoes } from "@/hooks/usePomodoroSessions";
import { buildPile, formatFocusTime, pileSummary } from "@/lib/tomatoPile";
import { PileWorld } from "./pileWorld";
import { drawPile } from "./tomatoArt";
import { useTilt } from "./useTilt";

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
      const width = wrap.clientWidth, height = wrap.clientHeight;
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
    const wrap = wrapRef.current!, r = wrap.getBoundingClientRect();
    // The card scales up a touch on hover; map screen pixels back to the pile's own.
    const sx = r.width ? wrap.clientWidth / r.width : 1, sy = r.height ? wrap.clientHeight / r.height : 1;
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
      {summary.count > 0 && (
        <div className="flex min-h-[24px] items-center justify-between gap-2 px-4">
          <p className="text-[11px] font-medium text-muted-foreground tabular-nums">
            This week · <span className="text-foreground">{summary.count}</span> 🍅 · {formatFocusTime(summary.minutes)}
            {summary.sets > 0 && <> · {summary.sets} {summary.sets === 1 ? "set" : "sets"}</>}
          </p>
          {tilt.needsPermission && (
            <button
              type="button"
              onClick={() => void tilt.request()}
              className="flex shrink-0 items-center gap-1 rounded-full bg-foreground/[0.08] px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Smartphone className="h-3 w-3" /> Tilt to roll
            </button>
          )}
        </div>
      )}

      <div
        ref={wrapRef}
        role="img"
        aria-label={label}
        className="relative overflow-hidden bg-gradient-to-b from-transparent to-foreground/[0.05]"
        style={{ height: pileHeight(pile), touchAction: "pan-y" }}   // a vertical swipe still scrolls the page
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onUp}
      >
        <canvas
          ref={canvasRef}
          className={cn("absolute inset-0 h-full w-full transition-opacity duration-300", shown ? "opacity-100" : "opacity-0")}
          aria-hidden="true"
        />
        {ready && summary.count === 0 && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-[12px] text-muted-foreground">
            Finish a focus session to drop your first tomato here.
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
