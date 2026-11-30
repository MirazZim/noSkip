import { useState } from "react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { Activity, ChevronDown } from "lucide-react";
import { SettingsGroup } from "@/components/settings/SettingsSection";
import { useCurrency } from "@/hooks/useCurrency";
import { openReviewQueue, providerLabel, useRecentImports, type RecentImport } from "@/hooks/useSmsImport";
import { cn } from "@/lib/utils";
import { GmailTile, MessagesTile } from "./SetupVisuals";

// ─── Live feed ────────────────────────────────────────────────────────────────
// The latest messages from both channels and what NoSkip did with each. It
// refreshes by itself: useSmsRealtime invalidates every "sms-messages" query.

const STATUS: Record<RecentImport["status"], { text: string; cls: string }> = {
  expense:   { text: "Filed",     cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  review:    { text: "Needs you", cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  duplicate: { text: "Matched",   cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  income:    { text: "Income",    cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  loan:      { text: "Loan",      cls: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  ignored:   { text: "Ignored",   cls: "bg-muted text-muted-foreground" },
};

// Hidden or shown is remembered on this device
const HIDDEN_KEY = "noskip:import-feed-hidden";
const readHidden = () => { try { return localStorage.getItem(HIDDEN_KEY) === "1"; } catch { return false; } };

export function ImportFeed() {
  const { data: rows = [], isLoading } = useRecentImports(6);
  const { formatAmount } = useCurrency();
  const [hidden, setHidden] = useState(readHidden);
  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    try { localStorage.setItem(HIDDEN_KEY, next ? "1" : "0"); } catch { /* private mode: just this visit */ }
  };

  return (
    <SettingsGroup>
      <div className={cn("p-4 sm:p-5", !hidden && "space-y-3")}>
        <button onClick={toggle} aria-expanded={!hidden} className="group flex w-full items-center gap-2 text-left">
          <Activity className="h-4 w-4 shrink-0 text-emerald-500" />
          <p className="text-sm font-semibold">Live feed</p>
          <span className="truncate text-xs text-muted-foreground">· latest from SMS and Gmail</span>
          <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
            {hidden ? "Show" : "Hide"}
            <ChevronDown className={cn("h-4 w-4 transition-transform", !hidden && "rotate-180")} />
          </span>
        </button>

        {hidden ? null : isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => <div key={i} className="h-11 animate-pulse rounded-xl bg-muted/50" />)}
          </div>
        ) : rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
            Nothing yet. Set up a source above, and your next payment appears here within seconds.
          </p>
        ) : (
          <ul className="-mx-1">
            {rows.map((r) => {
              const status = STATUS[r.status] ?? STATUS.ignored;
              const amount = r.amount == null ? null
                : r.currency === "BDT" ? formatAmount(Number(r.amount)) : `${r.currency} ${r.amount}`;
              const needsYou = r.status === "review";
              return (
                <li key={r.id} className="animate-in fade-in slide-in-from-top-1 duration-300">
                  <button
                    onClick={needsYou ? openReviewQueue : undefined}
                    disabled={!needsYou}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-1 py-2 text-left transition-colors",
                      needsYou ? "hover:bg-amber-500/[0.06]" : "cursor-default",
                    )}
                  >
                    {r.source === "email"
                      ? <GmailTile className="h-8 w-8 rounded-[10px] [&_svg]:h-3.5 [&_svg]:w-3.5" />
                      : <MessagesTile className="h-8 w-8 rounded-[10px] [&_svg]:h-4 [&_svg]:w-4" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{r.merchant ?? providerLabel(r.provider)}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {providerLabel(r.provider)} · {formatDistanceToNow(parseISO(r.created_at), { addSuffix: true })}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {amount && (
                        <span className={cn("text-sm font-semibold tabular-nums",
                          r.direction === "credit" && "text-emerald-600 dark:text-emerald-400",
                          r.status === "duplicate" && "text-muted-foreground line-through decoration-muted-foreground/40")}>
                          {r.direction === "credit" ? "+" : ""}{amount}
                        </span>
                      )}
                      <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", status.cls)}>{status.text}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SettingsGroup>
  );
}
