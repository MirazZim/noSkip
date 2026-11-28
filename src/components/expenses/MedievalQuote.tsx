import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from "react";
import { RotateCw } from "lucide-react";
import { authorHue, authorSeal, parseQuote, plainQuote, QUOTES, quoteOfTheDay } from "@/lib/quotes";
import { cn } from "@/lib/utils";

// ─── Quote of the day, in liquid ink ──────────────────────────────────────────
// The words bloom in like ink dropped in water, then a stroke of glowing
// highlighter paints the line that matters, and the author stamps a glass wax
// seal. Every author has a colour that tints the card's light.
// Tap anywhere (or press Enter) for the next quote: a ripple runs out from
// your finger and the ink dissolves. Swipe, or use ← →, to go either way.

const SERIF = "Georgia, 'Times New Roman', serif";
const STEP = 26; // ms between words
const mix = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;

interface Ripple { id: number; x: number; y: number }

export function MedievalQuote({ className }: { className?: string } = {}) {
  const [index, setIndex] = useState(quoteOfTheDay);
  const [leaving, setLeaving] = useState(false);
  const [turns, setTurns] = useState(0);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const card = useRef<HTMLElement>(null);
  const timer = useRef<number>();
  const touch = useRef<{ x: number; y: number } | null>(null);
  const swipedAt = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const go = (dir: 1 | -1, at?: { x: number; y: number }) => {
    if (leaving) return;
    const r = card.current?.getBoundingClientRect();
    const ripple = {
      id: Date.now(),
      x: at && r ? at.x - r.left : (r?.width ?? 0) / 2,
      y: at && r ? at.y - r.top : (r?.height ?? 0) / 2,
    };
    setRipples((rs) => [...rs.slice(-2), ripple]);
    setTurns((t) => t + dir);
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      setIndex((i) => (i + dir + QUOTES.length) % QUOTES.length);
      setLeaving(false);
    }, 220);
  };

  const onClick = (e: MouseEvent) => {
    if (Date.now() - swipedAt.current < 450) return; // the tap that ended a swipe
    go(1, e.detail === 0 ? undefined : { x: e.clientX, y: e.clientY }); // detail 0: Enter / Space
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      go(e.key === "ArrowRight" ? 1 : -1);
    }
  };

  const onTouchStart = (e: TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(t.clientY - start.y)) return;
    swipedAt.current = Date.now();
    go(dx < 0 ? 1 : -1, { x: t.clientX, y: t.clientY });
  };

  const quote = QUOTES[index];
  const hue = authorHue(quote.author);
  const plain = plainQuote(quote.text);
  const words = useMemo(() => parseQuote(quote.text), [quote.text]);

  // Consecutive words grouped by whether the highlighter covers them
  const segments = useMemo(() => {
    const out: { mark: boolean; words: { word: string; i: number }[] }[] = [];
    words.forEach((w, i) => {
      const last = out[out.length - 1];
      if (last && last.mark === w.mark) last.words.push({ word: w.word, i });
      else out.push({ mark: w.mark, words: [{ word: w.word, i }] });
    });
    return out;
  }, [words]);

  // Short lines get big type; long ones shrink so the card stays compact
  const size = plain.length <= 72 ? "text-[20px] sm:text-[22px]" : plain.length <= 110 ? "text-[17px] sm:text-[18px]" : "text-[15px] sm:text-[16px]";

  return (
    <section
      ref={card}
      aria-label="Quote of the day"
      className={cn("lg-card relative isolate flex min-h-[176px] select-none flex-col overflow-hidden rounded-[28px]", className)}
      style={{ touchAction: "pan-y" }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* The author's light */}
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -right-16 -z-10 h-60 w-60 rounded-full blur-3xl"
        style={{ background: mix(hue, 0.24), transition: "background 1s ease" }}
      />
      {/* A giant quote mark, poured in the author's colour */}
      <span
        aria-hidden
        className="pointer-events-none absolute -top-5 left-2 -z-10 leading-none"
        style={{
          fontFamily: SERIF,
          fontSize: 132,
          color: "transparent",
          backgroundImage: `linear-gradient(165deg, ${mix(hue, 0.55)}, transparent 70%)`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
        }}
      >
        “
      </span>

      {/* The whole card is the button */}
      <button
        type="button"
        aria-label="Show another quote"
        onClick={onClick}
        onKeyDown={onKeyDown}
        className="absolute inset-0 z-0 cursor-pointer rounded-[28px] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/60"
      />

      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden
          className="lq-ripple"
          style={{ left: r.x, top: r.y }}
          onAnimationEnd={() => setRipples((rs) => rs.filter((x) => x.id !== r.id))}
        />
      ))}

      {/* What screen readers hear, announced when it changes */}
      <p role="status" className="sr-only">{`${plain} — ${quote.author}`}</p>

      <div aria-hidden className="pointer-events-none relative z-10 flex flex-1 flex-col px-5 pb-4 pt-6 sm:px-6">
        <div key={index} className={cn("flex flex-1 flex-col gap-3", leaving && "ink-leave")}>
          <p
            className={cn("flex-1 leading-[1.4] text-foreground/80 [text-wrap:balance]", size)}
            style={{ fontFamily: SERIF, fontStyle: "italic" }}
          >
            {segments.map((seg, si) => {
              const inner = seg.words.map(({ word, i }, wi) => (
                <Fragment key={i}>
                  {wi > 0 && " "}
                  <span className="ink-word" style={{ animationDelay: `${i * STEP}ms` }}>{word}</span>
                </Fragment>
              ));
              const lastWord = seg.words[seg.words.length - 1].i;
              return (
                <Fragment key={si}>
                  {si > 0 && " "}
                  {seg.mark ? (
                    <span
                      className="ink-mark font-semibold text-foreground"
                      style={{ ["--mark" as string]: hue, ["--mark-delay" as string]: `${lastWord * STEP + 380}ms` }}
                    >
                      {inner}
                    </span>
                  ) : inner}
                </Fragment>
              );
            })}
          </p>

          {/* Signed with a glass wax seal */}
          <div className="flex items-center gap-2.5 pr-10">
            <span
              className="ink-seal flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tracking-wide text-white"
              style={{
                animationDelay: `${words.length * STEP + 250}ms`,
                background: `radial-gradient(circle at 34% 28%, hsl(0 0% 100% / 0.5), ${mix(hue, 0.9)} 42%, ${mix(hue, 0.6)} 100%)`,
                boxShadow: `inset 0 1px 1px hsl(0 0% 100% / 0.55), inset 0 -3px 6px rgb(0 0 0 / 0.25), 0 4px 14px -4px ${hue}`,
                textShadow: "0 1px 2px rgb(0 0 0 / 0.35)",
              }}
            >
              {authorSeal(quote.author)}
            </span>
            <span
              className="ink-word truncate text-[12px] font-medium tracking-wide text-muted-foreground"
              style={{ animationDelay: `${words.length * STEP + 320}ms` }}
            >
              {quote.author}
            </span>
          </div>
        </div>

        {/* A hint that there's more: it turns with every new quote */}
        <span className="lg-chip absolute bottom-4 right-4 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground sm:right-5">
          <RotateCw
            className="h-3.5 w-3.5"
            style={{ transform: `rotate(${turns * 180}deg)`, transition: "transform 0.7s cubic-bezier(0.3, 1.4, 0.5, 1)" }}
          />
        </span>
      </div>
    </section>
  );
}
