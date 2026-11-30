import { useId, useSyncExternalStore } from "react";
import { MessageSquare, Receipt, Zap } from "lucide-react";
import { useCurrency } from "@/hooks/useCurrency";
import { openReviewQueue, useImportStats, usePendingExpenses, useReviewSms } from "@/hooks/useSmsImport";
import { cn } from "@/lib/utils";
import { GmailLogo, LivePill, type Health } from "./SetupVisuals";

// ─── The SMS tab's hero ───────────────────────────────────────────────────────
// A live diagram of the pipeline: light flows from each connected source into
// NoSkip and on to Expenses, with this month's numbers underneath.

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia?.(REDUCED);
  mq?.addEventListener("change", cb);
  return () => mq?.removeEventListener("change", cb);
};
const useReducedMotion = () =>
  useSyncExternalStore(subscribeMotion, () => window.matchMedia?.(REDUCED).matches ?? false, () => false);

const SHORT: Record<Health, string> = { ok: "live", wait: "waiting", off: "off" };

/** Glowing dots travelling along a path, evenly spaced. */
function Flow({ path, color, count = 3, dur = 2.6 }: { path: string; color: string; count?: number; dur?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const begin = `${((i * dur) / count).toFixed(2)}s`;
        return (
          <circle key={i} r={2.4} fill={color} opacity={0} style={{ filter: `drop-shadow(0 0 3px ${color})` }}>
            <animateMotion dur={`${dur}s`} begin={begin} repeatCount="indefinite" calcMode="spline"
              keyPoints="0;1" keyTimes="0;1" keySplines="0.4 0 0.6 1">
              <mpath href={`#${path}`} />
            </animateMotion>
            <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.82;1"
              dur={`${dur}s`} begin={begin} repeatCount="indefinite" />
          </circle>
        );
      })}
    </>
  );
}

function FlowDiagram({ sms, gmail, payments }: { sms: Health; gmail: Health; payments: number }) {
  const uid = useId().replace(/:/g, "");
  const still = useReducedMotion();
  const on = (h: Health) => h === "ok" && !still;
  const id = (n: string) => `${n}-${uid}`;

  return (
    <svg viewBox="0 0 340 136" className="h-auto w-full select-none" role="img"
      aria-label={`SMS is ${SHORT[sms]}, Gmail is ${SHORT[gmail]}. Both feed NoSkip, which files your expenses.`}>
      <defs>
        <radialGradient id={id("glow")}>
          <stop offset="0%" stopColor="#10b981" stopOpacity={0.45} />
          <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={id("msg")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5ff777" />
          <stop offset="100%" stopColor="#14c235" />
        </linearGradient>
      </defs>

      {/* The wires */}
      <g fill="none" strokeWidth={1.4} strokeLinecap="round" className="stroke-border">
        <path id={id("p1")} d="M98 34 C 126 34, 116 68, 140 68" strokeDasharray={sms === "ok" ? undefined : "2 4"} />
        <path id={id("p2")} d="M98 102 C 126 102, 116 68, 140 68" strokeDasharray={gmail === "ok" ? undefined : "2 4"} />
        <path id={id("p3")} d="M200 68 L 262 68" />
      </g>
      {on(sms) && <Flow path={id("p1")} color="#34c759" />}
      {on(gmail) && <Flow path={id("p2")} color="#ea4335" />}
      {(on(sms) || on(gmail)) && <Flow path={id("p3")} color="#10b981" count={2} dur={1.8} />}

      {/* Sources */}
      <rect x={14} y={16} width={36} height={36} rx={10} fill={`url(#${id("msg")})`} />
      <MessageSquare x={23} y={25} width={18} height={18} color="white" fill="white" />
      <text x={58} y={31} fontSize={11} fontWeight={600} className="fill-foreground">SMS</text>
      <text x={58} y={45} fontSize={9} className={sms === "ok" ? "fill-emerald-500" : "fill-muted-foreground"}>{SHORT[sms]}</text>

      <rect x={14} y={84} width={36} height={36} rx={10} fill="white" stroke="rgba(0,0,0,0.06)" />
      <GmailLogo x={22} y={95} width={20} height={15} />
      <text x={58} y={99} fontSize={11} fontWeight={600} className="fill-foreground">Gmail</text>
      <text x={58} y={113} fontSize={9} className={gmail === "ok" ? "fill-emerald-500" : "fill-muted-foreground"}>{SHORT[gmail]}</text>

      {/* NoSkip */}
      <circle cx={170} cy={68} r={40} fill={`url(#${id("glow")})`}>
        {!still && <animate attributeName="r" values="34;42;34" dur="3.2s" repeatCount="indefinite" />}
      </circle>
      <circle cx={170} cy={68} r={30} fill="none" stroke="#10b981" strokeOpacity={0.55} strokeWidth={1.2} strokeDasharray="1.5 5" strokeLinecap="round">
        {!still && <animateTransform attributeName="transform" type="rotate" from="0 170 68" to="360 170 68" dur="14s" repeatCount="indefinite" />}
      </circle>
      <circle cx={170} cy={68} r={23} className="fill-foreground" />
      <Zap x={158} y={56} width={24} height={24} className="text-background" fill="currentColor" />
      <text x={170} y={116} fontSize={11} fontWeight={600} textAnchor="middle" className="fill-foreground">NoSkip</text>
      <text x={170} y={129} fontSize={9} textAnchor="middle" className="fill-muted-foreground">reads amount & shop</text>

      {/* Expenses */}
      <rect x={266} y={48} width={40} height={40} rx={12} fill="#10b981" fillOpacity={0.15} stroke="#10b981" strokeOpacity={0.35} />
      <Receipt x={276} y={58} width={20} height={20} color="#10b981" />
      <text x={286} y={106} fontSize={11} fontWeight={600} textAnchor="middle" className="fill-foreground">Expenses</text>
      <text x={286} y={119} fontSize={9} textAnchor="middle" className="fill-muted-foreground">{payments} this month</text>
    </svg>
  );
}

function Stat({ label, value, note, onClick, accent }: {
  label: string; value: string; note: string; onClick?: () => void; accent?: boolean;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={cn(
        "min-w-0 rounded-2xl border px-3 py-2.5 text-left transition-colors",
        accent ? "border-amber-500/30 bg-amber-500/[0.08] hover:bg-amber-500/[0.14]" : "border-border/60 bg-background/40",
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className={cn("truncate text-lg font-bold tabular-nums leading-tight", accent && "text-amber-600 dark:text-amber-400")}>{value}</p>
      <p className="truncate text-[10px] text-muted-foreground">{note}</p>
    </Tag>
  );
}

export function ImportHero({ sms, gmail }: { sms: Health; gmail: Health }) {
  const { formatAmount } = useCurrency();
  const { data: stats } = useImportStats();
  const { data: pending = [] } = usePendingExpenses();
  const { data: review = [] } = useReviewSms();
  const waiting = pending.length + review.length;
  const live = sms === "ok" || gmail === "ok";

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-border/60 bg-card/70 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04)] backdrop-blur-xl">
      {/* Aurora and a fading dot grid behind everything */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_0%,rgb(16_185_129/0.16),transparent_70%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(hsl(var(--foreground)/0.08)_1px,transparent_1px)] [background-size:14px_14px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" />

      <div className="relative space-y-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-semibold tracking-tight">Payments log themselves</p>
            <p className="text-xs text-muted-foreground">
              Bank and bKash/Nagad alerts become expenses. You only confirm shops NoSkip hasn't learned yet.
            </p>
          </div>
          <LivePill live={live} />
        </div>

        <div className="mx-auto max-w-md">
          <FlowDiagram sms={sms} gmail={gmail} payments={stats?.payments ?? 0} />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Stat label="Logged" value={String(stats?.payments ?? 0)} note="payments this month" />
          <Stat label="Tracked" value={formatAmount(Math.round(stats?.spent ?? 0))} note="spent this month" />
          <Stat
            label="Waiting"
            value={String(waiting)}
            note={waiting > 0 ? "tap to review" : "all caught up"}
            onClick={openReviewQueue}
            accent={waiting > 0}
          />
        </div>
      </div>
    </div>
  );
}
