import { useId } from "react";
import { format, isToday, isTomorrow } from "date-fns";
import { CalendarRange, Hourglass, Settings2, TrendingUp } from "lucide-react";
import { useCurrency } from "@/hooks/useCurrency";
import { cycleGauge, GAUGE_COLORS, type CycleGauge } from "@/lib/cycleGauge";

// ─── Cycle hero ───────────────────────────────────────────────────────────────
// The top of the Expenses page: what this cycle has cost so far, in big type,
// beside a glass tube of water. The tube holds the budget (or, without one,
// what was earned); the water is the money left, and the figure floats on it,
// riding down as you spend. The line under the amount says whether it lasts:
// "On pace · lasts till Dec 9", or "Spending fast · runs dry by Dec 1".

const WATER = "#38bdf8";
const mix = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;

interface Props {
  spent: number;
  budget: number | null;
  start: Date;
  end: Date;
  isCurrent: boolean;
  todaySpent: number;
  cycleIncome: number;
  onSetBudget: () => void;
}

export function CycleHero({ spent, budget, start, end, isCurrent, todaySpent, cycleIncome, onSetBudget }: Props) {
  const { formatAmount } = useCurrency();
  const g = cycleGauge({ spent, budget, income: cycleIncome, start, end, now: isCurrent ? new Date() : new Date(end.getTime() + 86_400_000) });
  const color = GAUGE_COLORS[g.status];
  const urgent = isCurrent && g.daysLeft <= 5;
  const range = `${format(start, "MMM d")} – ${format(end, start.getFullYear() === end.getFullYear() ? "MMM d" : "MMM d, yyyy")}`;
  const [, sym = "", digits = formatAmount(spent)] = formatAmount(spent).match(/^([^\d-]*)([\d,.-]+.*)$/) ?? [];

  const status = (() => {
    if (!g.source || g.left === null || g.budget === null) return null;
    const tone = color;
    if (g.status === "over") return { word: `Over ${g.source}`, rest: `by ${formatAmount(-g.left)}`, tone };
    if (!isCurrent) return { word: "Kept", rest: `${formatAmount(g.left)} of ${formatAmount(g.budget)}`, tone };
    if (g.dryDate) {
      const when = isToday(g.dryDate) ? "today" : isTomorrow(g.dryDate) ? "tomorrow" : `by ${format(g.dryDate, "MMM d")}`;
      return { word: "Spending fast", rest: `runs dry ${when}`, tone };
    }
    return { word: "On pace", rest: `lasts till ${format(end, "MMM d")}`, tone };
  })();

  const stats: { label: string; value: string }[] = [
    { label: "Today", value: formatAmount(todaySpent) },
    { label: "Avg / day", value: formatAmount(Math.round(g.avgPerDay)) },
    g.safePerDay !== null
      ? { label: "Safe / day", value: formatAmount(Math.round(g.safePerDay)) }
      : cycleIncome > 0
        ? { label: "Earned", value: formatAmount(cycleIncome) }
        : { label: "Days left", value: String(g.daysLeft) },
  ];

  return (
    <section aria-label="This cycle" className="lg-card lg-rise relative overflow-hidden rounded-[28px] p-4 sm:px-5 sm:py-4" style={{ animation: "lgRise 0.6s cubic-bezier(0.32,0.72,0,1) both" }}>
      {/* The mood light, behind the tank */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-24 -z-10 h-72 w-72 rounded-full blur-3xl transition-[background] duration-1000"
        style={{ background: mix(WATER, 0.26) }}
      />

      <div className="flex items-center gap-4 sm:gap-8">
        <div className="flex min-w-0 flex-1 flex-col">
          {/* When */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="lg-chip inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-foreground/80">
              <CalendarRange className="h-3.5 w-3.5" strokeWidth={2.25} />
              {range}
            </span>
            {isCurrent ? (
              <span
                className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold"
                style={{
                  background: urgent ? mix("#fb7185", 0.16) : "hsl(var(--foreground) / 0.06)",
                  color: urgent ? "#fb7185" : "hsl(var(--foreground) / 0.8)",
                  boxShadow: `inset 0 0 0 1px ${urgent ? mix("#fb7185", 0.35) : "hsl(var(--foreground) / 0.09)"}`,
                  animation: urgent ? "urgentPulse 2s ease-in-out infinite" : undefined,
                }}
              >
                <Hourglass className="h-3.5 w-3.5" strokeWidth={2.25} />
                {g.daysLeft === 0 ? "Last day" : `${g.daysLeft} day${g.daysLeft === 1 ? "" : "s"} left`}
              </span>
            ) : (
              <span className="inline-flex h-7 items-center rounded-full px-2.5 text-[12px] font-semibold" style={{ background: mix("#fbbf24", 0.16), color: "#fbbf24" }}>
                History
              </span>
            )}
          </div>

          {/* How much */}
          <p className="mt-2.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Spent this cycle</p>
          <p className="mt-1 flex items-baseline gap-1 leading-none tabular-nums">
            <span className="sr-only">{formatAmount(spent)}</span>
            <span aria-hidden className="text-[clamp(18px,4vw,24px)] font-medium text-muted-foreground">{sym.trim()}</span>
            <span
              aria-hidden
              className="bg-gradient-to-b from-foreground to-foreground/55 bg-clip-text text-[clamp(34px,9vw,46px)] font-semibold tracking-[-0.045em] text-transparent"
            >
              {digits}
            </span>
          </p>

          {/* Against the budget */}
          {status ? (
            <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[13px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: status.tone, boxShadow: `0 0 8px ${status.tone}` }} />
              <span className="shrink-0 font-semibold" style={{ color: status.tone }}>{status.word}</span>
              <span className="truncate text-muted-foreground">· {status.rest}</span>
            </p>
          ) : (
            <button
              onClick={onSetBudget}
              className="lg-press mt-1.5 inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Settings2 className="h-3.5 w-3.5" /> Set a budget to see what's left
            </button>
          )}

          {/* Small figures */}
          <dl className="mt-2.5 grid grid-cols-3 gap-1.5 sm:gap-2">
            {stats.map((s) => (
              <div key={s.label} className="lg-chip min-w-0 rounded-2xl px-2.5 py-1 sm:px-3">
                <dt className="truncate text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">{s.label}</dt>
                <dd className="mt-0.5 truncate text-[14px] font-semibold tabular-nums sm:text-[15px]">{s.value}</dd>
              </div>
            ))}
          </dl>
          {cycleIncome > 0 && g.source === "budget" && (
            <p className="mt-2 flex items-center gap-1 text-[12px] text-muted-foreground">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" /> Earned {formatAmount(cycleIncome)} this cycle
            </p>
          )}
        </div>

        {g.source && <LiquidTank gauge={g} color={WATER} />}
      </div>
    </section>
  );
}

// ─── The tank ─────────────────────────────────────────────────────────────────

const WAVE = "M0,0 C16.7,-5 33.3,-5 50,0 S83.3,5 100,0 S133.3,-5 150,0 S183.3,5 200,0 V240 H0 Z";

function LiquidTank({ gauge: g, color }: { gauge: CycleGauge; color: string }) {
  const { formatAmount, symbol } = useCurrency();
  const id = useId().replace(/:/g, "");
  const H = 200;
  const surface = H * (1 - g.fill);
  const depth = H - surface;
  const left = g.left ?? 0;
  const over = left < 0;
  const amount = Math.abs(left);
  const money = amount >= 10_000
    ? `${symbol}${Number((amount / 1000).toFixed(amount >= 100_000 ? 0 : 1))}k`
    : formatAmount(Math.round(amount));
  // The figure floats just above the waterline (inside the water when it's
  // nearly full), so it sinks with the money
  const top = Math.min(70, Math.max(7, (1 - g.fill) * 100 - 22));
  const label = over
    ? `${formatAmount(amount)} over ${g.source === "income" ? "what you earned" : "budget"}`
    : `${formatAmount(left)} left of ${formatAmount(g.budget ?? 0)}${g.source === "income" ? " earned" : " budget"}`;

  return (
    <div className="relative aspect-[1/2] w-[72px] shrink-0 sm:w-[84px]" role="img" aria-label={label}>
      <svg viewBox="0 0 100 200" className="h-full w-full overflow-visible">
        <defs>
          <clipPath id={`tube-${id}`}>
            <rect x="3" y="3" width="94" height="194" rx="40" />
          </clipPath>
          <linearGradient id={`liquid-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.95" />
            <stop offset="1" stopColor={color} stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id={`shine-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* The glass */}
        <rect x="3" y="3" width="94" height="194" rx="40" fill="hsl(var(--foreground) / 0.05)" />

        <g clipPath={`url(#tube-${id})`}>
          <g style={{ transform: `translateY(${surface}px)`, transition: "transform 1.4s cubic-bezier(0.22, 1, 0.36, 1)" }}>
            <path d={WAVE} fill={color} opacity="0.4" className="lq-wave" style={{ animation: "lqWave 5s linear infinite reverse" }} />
            <path d={WAVE} fill={`url(#liquid-${id})`} className="lq-wave" style={{ animation: "lqWave 3.2s linear infinite" }} />
            {g.fill > 0.3 && [28, 64].map((x, i) => (
              <circle
                key={x}
                className="lq-bubble"
                cx={x}
                cy={depth - 8}
                r={2 + i}
                fill="#fff"
                opacity="0"
                style={{
                  ["--rise" as string]: `${-(depth - 18)}px`,
                  animation: `lqBubble ${3.6 + i * 1.1}s ease-in ${i * 1.3}s infinite`,
                }}
              />
            ))}
          </g>
        </g>

        {/* Rim and shine */}
        <rect x="3" y="3" width="94" height="194" rx="40" fill="none" stroke="hsl(0 0% 100% / 0.28)" strokeWidth="1.5" />
        <rect x="12" y="22" width="9" height="76" rx="4.5" fill={`url(#shine-${id})`} />
      </svg>

      {/* The money left, floating on the water */}
      <div
        className="pointer-events-none absolute inset-x-0 flex justify-center"
        style={{ top: `${top}%`, transition: "top 1.4s cubic-bezier(0.22, 1, 0.36, 1)", textShadow: "0 1px 10px hsl(var(--background) / 0.85)" }}
      >
        <div className="lq-bob flex flex-col items-center" style={{ animation: "lqBob 3.2s ease-in-out infinite" }}>
          <span className="text-[15px] font-semibold leading-none tabular-nums tracking-[-0.02em] sm:text-[17px]">{money}</span>
          <span className={over ? "mt-1 text-[10px] font-medium text-rose-400" : "mt-1 text-[10px] font-medium text-foreground/60"}>{over ? "over" : "left"}</span>
        </div>
      </div>
    </div>
  );
}
