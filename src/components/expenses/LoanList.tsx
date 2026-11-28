import { forwardRef, useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import {
  ArrowDownLeft, ArrowUpRight, Check, ChevronDown, HandCoins, MessageSquareText,
  Pencil, Plus, RotateCcw, Search, Sparkles, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { type Loan, type LoanDirection, useDeleteLoan, useSetLoansPaid } from "@/hooks/useLoans";
import { useCurrency } from "@/hooks/useCurrency";
import { buildLoanBook, initials, personHue, type LoanEntry, type PersonGroup } from "@/lib/loanBook";
import { cn } from "@/lib/utils";
import { AddLoanDialog } from "./AddLoanDialog";

// ─── Loan book ────────────────────────────────────────────────────────────────
// People, not rows. A balance hero on top (net position + a two-sided bar),
// a segmented switch between who owes you / who you owe / settled, and one
// card per person. A card opens into a timeline of every loan and top-up,
// with Settle and Lend more right there. Works with a mouse and a thumb:
// no swipe-only actions.

interface Props {
  loans: Loan[];
  onEdit?: (loan: Loan) => void;
}

type View = "owed" | "owe" | "settled";

const EMERALD = "#10b981";
const ROSE = "#f43f5e";
const AMBER = "#f59e0b";

const sideColor = (d: LoanDirection) => (d === "lent" ? EMERALD : ROSE);
const tint = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;

function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    const d = parseISO(iso);
    return format(d, d.getFullYear() === new Date().getFullYear() ? "d MMM" : "d MMM yyyy");
  } catch { return iso; }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export function LoanList({ loans, onEdit }: Props) {
  const book = useMemo(() => buildLoanBook(loans), [loans]);
  const [view, setView] = useState<View>(() => (book.owedToMe.length ? "owed" : book.iOwe.length ? "owe" : "settled"));
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);
  // "Lend more" opens the add dialog already filled in for that person
  const [lendTo, setLendTo] = useState<{ person_name: string; direction: LoanDirection } | null>(null);

  const pick = (v: View) => { setView(v); setOpenKey(null); setQuery(""); };
  const groups = view === "owed" ? book.owedToMe : view === "owe" ? book.iOwe : book.settled;
  const q = query.trim().toLowerCase();
  const shown = q ? groups.filter((g) => g.name.toLowerCase().includes(q)) : groups;

  if (loans.length === 0) {
    return (
      <div className="loan-book relative isolate overflow-hidden rounded-[28px] border border-border/60 bg-card/40 px-6 py-14 text-center">
        <Aurora owed={1} owe={1} />
        <div className="relative mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border/60 bg-background/60 backdrop-blur">
          <HandCoins className="h-6 w-6 text-emerald-500" />
        </div>
        <p className="relative text-lg font-bold tracking-tight">Your loan book is empty</p>
        <p className="relative mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
          Lend or borrow money and keep it here, so nobody forgets who owes what.
        </p>
        <div className="relative mt-5 flex justify-center"><AddLoanDialog trigger={<NewLoanButton />} /></div>
        <LoanStyles />
      </div>
    );
  }

  return (
    <div className="loan-book space-y-4">
      {/* The two sides as big tiles. They double as the filter for the list below. */}
      <div role="tablist" aria-label="Loans" className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <SideTile
            label="They owe me" emptyText="Nobody owes you" color={EMERALD} icon={ArrowDownLeft}
            total={book.owedToMeTotal} groups={book.owedToMe}
            selected={view === "owed"} onClick={() => pick("owed")}
          />
          <SideTile
            label="I owe" emptyText="You're all clear" color={ROSE} icon={ArrowUpRight}
            total={book.iOweTotal} groups={book.iOwe}
            selected={view === "owe"} onClick={() => pick("owe")}
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            role="tab"
            aria-selected={view === "settled"}
            onClick={() => pick("settled")}
            className={cn(
              "flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors",
              view === "settled"
                ? "border-foreground/20 bg-foreground/[0.09] text-foreground"
                : "border-border/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={3} /> Settled
            <span className="rounded-full bg-foreground/[0.08] px-1.5 text-[11px] tabular-nums leading-[18px]">{book.settled.length}</span>
          </button>
          {groups.length > 5 && (
            <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full border border-border/60 bg-card/60 px-3.5 transition-colors focus-within:border-foreground/25 sm:max-w-60">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a person"
                aria-label="Find a person"
                className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
              />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Clear" className="text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
          )}
          <div className="ml-auto"><AddLoanDialog trigger={<NewLoanButton />} /></div>
        </div>
      </div>

      {shown.length ? (
        <div className="space-y-2.5" key={view}>
          {shown.map((g, i) => (
            <PersonCard
              key={g.key}
              group={g}
              index={i}
              settled={view === "settled"}
              open={openKey === g.key}
              onToggle={() => setOpenKey((k) => (k === g.key ? null : g.key))}
              onEdit={onEdit}
              onLendMore={() => setLendTo({ person_name: g.name, direction: g.direction })}
            />
          ))}
        </div>
      ) : (
        <EmptyView view={view} searching={!!q} />
      )}

      <AddLoanDialog
        key={lendTo ? `${lendTo.direction}:${lendTo.person_name}` : "none"}
        open={!!lendTo}
        onOpenChange={(o) => !o && setLendTo(null)}
        prefill={lendTo ?? undefined}
        trigger={null}
      />
      <LoanStyles />
    </div>
  );
}

// ─── Side tile ────────────────────────────────────────────────────────────────
// One per side of the book. Selected: lit in its colour with a soft glow.
// Not selected: a quiet card, so the one you're looking at is obvious.

function SideTile({
  label, emptyText, color, icon: Icon, total, groups, selected, onClick,
}: {
  label: string; emptyText: string; color: string; icon: React.ElementType;
  total: number; groups: PersonGroup[]; selected: boolean; onClick: () => void;
}) {
  const { formatAmount } = useCurrency();
  const empty = total === 0;
  const overdue = groups.filter((g) => g.dueInDays !== null && g.dueInDays < 0).length;
  const oldest = groups.reduce((m, g) => Math.max(m, g.ageDays), 0);
  const people = groups.length;

  return (
    <button
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "loan-tile relative isolate flex min-w-0 flex-col overflow-hidden rounded-[22px] border p-4 text-left transition-[border-color,box-shadow,transform,background] duration-300 active:scale-[0.98] sm:p-5",
        !selected && "border-border/60 bg-card/50 hover:border-foreground/15",
      )}
      style={selected ? {
        borderColor: tint(color, 0.5),
        background: `linear-gradient(155deg, ${tint(color, 0.2)}, ${tint(color, 0.05)} 60%)`,
        boxShadow: `0 18px 36px -22px ${tint(color, 0.9)}, inset 0 1px 0 hsl(0 0% 100% / 0.08)`,
      } : undefined}
    >
      {/* Glow in the corner, only on the tile you're looking at */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 -z-10 h-32 w-32 rounded-full blur-2xl transition-opacity duration-500"
        style={{ background: tint(color, 0.35), opacity: selected ? 1 : 0 }}
      />

      <span className="flex items-center gap-2">
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
          style={{ background: tint(color, selected ? 0.25 : 0.14), color }}
        >
          <Icon className="h-3.5 w-3.5" strokeWidth={2.75} />
        </span>
        <span className={cn("truncate text-[13px] font-semibold", selected ? "text-foreground" : "text-muted-foreground")}>{label}</span>
        {overdue > 0 && (
          <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-bold" style={{ background: tint(ROSE, 0.16), color: ROSE }}>
            <span className="loan-pulse h-1 w-1 rounded-full" style={{ background: ROSE }} />
            {overdue} late
          </span>
        )}
      </span>

      <span
        className="mt-3 block truncate text-[26px] font-semibold leading-none tabular-nums tracking-[-0.03em] sm:text-[32px]"
        style={{ color: empty ? "hsl(var(--foreground) / 0.35)" : color }}
      >
        {formatAmount(total)}
      </span>

      <span className="mt-2 block truncate text-[12px] text-muted-foreground">
        {empty
          ? emptyText
          : `${people} ${people === 1 ? "person" : "people"}${oldest > 0 ? ` · oldest ${oldest}d` : ""}`}
      </span>
    </button>
  );
}

/** Soft colour light behind the glass: green grows with what you're owed, red with what you owe. */
function Aurora({ owed, owe }: { owed: number; owe: number }) {
  const sum = owed + owe || 1;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div
        className="loan-aurora absolute -left-10 -top-20 h-40 w-40 rounded-full blur-3xl"
        style={{ background: tint(EMERALD, 0.08 + 0.18 * (owed / sum)) }}
      />
      <div
        className="loan-aurora absolute -bottom-24 -right-10 h-40 w-40 rounded-full blur-3xl"
        style={{ background: tint(owe ? ROSE : "#8b5cf6", owe ? 0.08 + 0.18 * (owe / sum) : 0.08), animationDelay: "-6s" }}
      />
    </div>
  );
}

// forwardRef: it's used as a Radix DialogTrigger child
const NewLoanButton = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement>>(function NewLoanButton(props, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label="New loan"
      {...props}
      className="flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-foreground text-[13px] font-semibold text-background shadow-[0_8px_20px_-10px_rgba(0,0,0,0.6)] transition-transform hover:scale-[1.03] active:scale-95 sm:w-auto sm:px-4"
    >
      <Plus className="h-4 w-4" strokeWidth={2.75} /> <span className="hidden sm:inline">New</span>
    </button>
  );
});

// ─── Person card ──────────────────────────────────────────────────────────────

function PersonCard({
  group: g, index, settled, open, onToggle, onEdit, onLendMore,
}: {
  group: PersonGroup;
  index: number;
  settled: boolean;
  open: boolean;
  onToggle: () => void;
  onEdit?: (loan: Loan) => void;
  onLendMore: () => void;
}) {
  const { formatAmount } = useCurrency();
  const setPaid = useSetLoansPaid();
  const color = sideColor(g.direction);
  const overdue = g.dueInDays !== null && g.dueInDays < 0;
  const ids = g.entries.map((e) => e.loan.id);
  const lent = g.direction === "lent";

  const settleAll = async () => {
    try {
      await setPaid.mutateAsync({ ids, is_paid: true });
      toast.success(lent ? `${g.name} paid you back` : `You paid ${g.name} back`, {
        description: `${formatAmount(g.total)} settled`,
        action: { label: "Undo", onClick: () => setPaid.mutate({ ids, is_paid: false }) },
      });
    } catch {
      toast.error("Couldn't settle it");
    }
  };

  const reopenAll = async () => {
    try {
      await setPaid.mutateAsync({ ids, is_paid: false });
      toast.success(`${g.name} is open again`);
    } catch {
      toast.error("Couldn't reopen it");
    }
  };

  return (
    <article
      className={cn(
        "loan-card group/card relative overflow-hidden rounded-[22px] border bg-card/60 backdrop-blur transition-[border-color,box-shadow] duration-300",
        open ? "border-foreground/15" : "border-border/60 hover:border-foreground/15",
      )}
      style={{
        "--i": index,
        boxShadow: open ? `0 20px 40px -28px ${tint(settled ? "#000" : color, 0.7)}, inset 0 1px 0 hsl(0 0% 100% / 0.05)` : "inset 0 1px 0 hsl(0 0% 100% / 0.04)",
      } as React.CSSProperties}
    >
      {/* Accent edge in the side's colour */}
      {!settled && <span aria-hidden className="absolute inset-y-3 left-0 w-[3px] rounded-r-full" style={{ background: overdue ? ROSE : color, opacity: open ? 1 : 0.55 }} />}

      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
      >
        <Avatar group={g} settled={settled} />
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-[15px] font-semibold tracking-[-0.01em]", settled && "text-foreground/75")}>{g.name}</p>
          <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
            {settled
              ? `${g.entries.length} settled${g.lastPaid ? ` · last ${shortDate(g.lastPaid)}` : ""}`
              : `${g.movements} ${g.movements === 1 ? "entry" : "entries"} · since ${shortDate(g.since)}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-[17px] font-semibold tabular-nums tracking-[-0.01em]" style={{ color: settled ? undefined : color }}>
            {formatAmount(g.total)}
          </span>
          {!settled && <StatusChip group={g} />}
          {settled && (
            <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Check className="h-3 w-3" strokeWidth={3} /> {lent ? "Paid back" : "You paid"}
            </span>
          )}
        </div>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300", open && "rotate-180")} />
      </button>

      {/* Expands with a height animation (grid-rows 0fr → 1fr) */}
      <div className={cn("grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="min-h-0 overflow-hidden">
          {open && (
            <div className="border-t border-border/50 px-4 pb-4 pt-3">
              <Timeline group={g} settled={settled} onEdit={onEdit} />

              <div className="mt-4 flex gap-2">
                {settled ? (
                  <button
                    onClick={reopenAll}
                    disabled={setPaid.isPending}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-border/60 text-[14px] font-semibold transition-colors hover:bg-foreground/[0.05] disabled:opacity-60"
                  >
                    <RotateCcw className="h-4 w-4" /> Reopen all
                  </button>
                ) : (
                  <>
                    <button
                      onClick={settleAll}
                      disabled={setPaid.isPending}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[14px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
                      style={{
                        background: `linear-gradient(180deg, ${tint(color, 0.85)}, ${color})`,
                        boxShadow: `0 10px 24px -12px ${tint(color, 0.9)}, inset 0 1px 0 rgba(255,255,255,0.25)`,
                      }}
                    >
                      <Check className="h-4 w-4" strokeWidth={3} />
                      {lent ? "Got it back" : "Paid it back"} · {formatAmount(g.total)}
                    </button>
                    <button
                      onClick={onLendMore}
                      className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-border/60 px-4 text-[14px] font-semibold transition-colors hover:bg-foreground/[0.05]"
                    >
                      <Plus className="h-4 w-4" /> {lent ? "Lend more" : "Borrow more"}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

/** Monogram in the person's own colour, ringed by how long the money's been out. */
function Avatar({ group: g, settled }: { group: PersonGroup; settled: boolean }) {
  const hue = personHue(g.name);
  const size = 44;
  const r = 20;
  const c = 2 * Math.PI * r;
  // Toward the due date if there is one, else a month
  const span = g.nextDue ? Math.max(1, g.ageDays + (g.dueInDays ?? 0)) : 30;
  const progress = settled ? 1 : Math.min(1, g.ageDays / span);
  const overdue = g.dueInDays !== null && g.dueInDays < 0;
  const ring = settled ? "hsl(var(--muted-foreground) / 0.35)" : overdue ? ROSE : progress > 0.66 ? AMBER : sideColor(g.direction);
  return (
    <span className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--foreground) / 0.08)" strokeWidth={2.5} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ring} strokeWidth={2.5} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0.04, progress))}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span
        className={cn("flex h-[34px] w-[34px] items-center justify-center rounded-full text-[12px] font-bold tracking-wide text-white", settled && "grayscale opacity-60")}
        style={{
          background: `linear-gradient(140deg, hsl(${hue} 72% 60%), hsl(${(hue + 40) % 360} 70% 42%))`,
          boxShadow: "inset 0 1px 0 hsl(0 0% 100% / 0.3)",
        }}
      >
        {initials(g.name)}
      </span>
      {settled && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-card">
          <Check className="h-2.5 w-2.5" strokeWidth={4} />
        </span>
      )}
    </span>
  );
}

function StatusChip({ group: g }: { group: PersonGroup }) {
  let text: string;
  let color: string;
  if (g.dueInDays !== null && g.dueInDays < 0) {
    text = `Overdue ${-g.dueInDays}d`;
    color = ROSE;
  } else if (g.dueInDays !== null) {
    text = g.dueInDays === 0 ? "Due today" : `Due in ${g.dueInDays}d`;
    color = g.dueInDays <= 3 ? AMBER : "hsl(var(--muted-foreground))";
  } else {
    text = g.ageDays === 0 ? "Today" : `${g.ageDays}d out`;
    color = g.ageDays > 30 ? AMBER : "hsl(var(--muted-foreground))";
  }
  return (
    <span className="rounded-full px-2 py-px text-[11px] font-semibold tabular-nums" style={{ background: tint(color, 0.13), color }}>
      {text}
    </span>
  );
}

// ─── Timeline ─────────────────────────────────────────────────────────────────
// A metro map: one continuous line, one dot per stop. Each loan is a ring
// (where it started), each top-up a small filled dot, and when a loan has
// grown, a glowing dot marks what it stands at now. Oldest at the top, so it
// reads down in time.

function Timeline({ group: g, settled, onEdit }: { group: PersonGroup; settled: boolean; onEdit?: (loan: Loan) => void }) {
  const color = settled ? "hsl(var(--muted-foreground))" : sideColor(g.direction);
  const oldestFirst = [...g.entries].reverse();
  return (
    <ol className="relative">
      {oldestFirst.map((e, i) => (
        <EntryStops
          key={e.loan.id}
          entry={e}
          color={color}
          settled={settled}
          many={g.entries.length > 1}
          first={i === 0}
          last={i === oldestFirst.length - 1}
          onEdit={onEdit}
        />
      ))}
    </ol>
  );
}

/** One stop on the line: the rail (line in, dot, line out) and what happened there. */
function Stop({
  dot, color, first, last, children,
}: {
  dot: "start" | "add" | "now";
  color: string;
  first: boolean;
  last: boolean;
  children: React.ReactNode;
}) {
  const line = tint(color, 0.45);
  return (
    <li className="flex gap-3">
      <div aria-hidden className="relative flex w-4 shrink-0 justify-center">
        {!first && <span className="absolute left-1/2 top-0 h-[11px] w-[2px] -translate-x-1/2 rounded-full" style={{ background: line }} />}
        {!last && <span className="absolute bottom-0 left-1/2 top-[11px] w-[2px] -translate-x-1/2 rounded-full" style={{ background: line }} />}
        {dot === "start" && (
          <span
            className="relative z-10 mt-[5px] h-3 w-3 rounded-full border-[2.5px]"
            style={{ borderColor: color, background: "hsl(var(--card))", boxShadow: `0 0 0 3px ${tint(color, 0.12)}` }}
          />
        )}
        {dot === "add" && (
          <span
            className="relative z-10 mt-[7px] h-2 w-2 rounded-full"
            style={{ background: color, boxShadow: "0 0 0 3px hsl(var(--card))" }}
          />
        )}
        {dot === "now" && (
          <span
            className="relative z-10 mt-[4px] h-3.5 w-3.5 rounded-full"
            style={{ background: color, boxShadow: `0 0 0 3px hsl(var(--card)), 0 0 12px ${tint(color, 0.8)}` }}
          />
        )}
      </div>
      <div className={cn("min-w-0 flex-1", !last && "pb-4")}>{children}</div>
    </li>
  );
}

function EntryStops({
  entry: e, color, settled, many, first, last, onEdit,
}: {
  entry: LoanEntry; color: string; settled: boolean; many: boolean; first: boolean; last: boolean;
  onEdit?: (loan: Loan) => void;
}) {
  const { formatAmount } = useCurrency();
  const setPaid = useSetLoansPaid();
  const del = useDeleteLoan();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const l = e.loan;
  const lent = l.direction === "lent";
  const topUps = e.note.topUps;
  const grown = topUps.length > 0;

  const togglePaid = async () => {
    try {
      await setPaid.mutateAsync({ ids: [l.id], is_paid: !l.is_paid });
      toast.success(l.is_paid ? "Open again" : `${formatAmount(Number(l.amount))} settled`, l.is_paid ? undefined : {
        action: { label: "Undo", onClick: () => setPaid.mutate({ ids: [l.id], is_paid: false }) },
      });
    } catch {
      toast.error("Couldn't update it");
    }
  };

  const remove = async () => {
    if (!armed) { setArmed(true); return; }
    try {
      await del.mutateAsync(l.id);
      toast.success("Loan deleted");
    } catch {
      toast.error("Couldn't delete it");
    }
  };

  return (
    <>
      {/* Where this loan started */}
      <Stop dot="start" color={color} first={first} last={last && !grown}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-[15px] font-semibold tabular-nums">{formatAmount(e.base)}</span>
              <span className="text-[12px] text-muted-foreground">
                {lent ? "lent" : "borrowed"} {shortDate(l.loan_date)}
                {settled && l.paid_date && <> · settled {shortDate(l.paid_date)}</>}
                {!settled && l.due_date && <> · due {shortDate(l.due_date)}</>}
              </span>
            </p>
            {(e.note.text || e.note.fromSms) && (
              <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-foreground/75">
                {e.note.fromSms && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-foreground/[0.07] px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <MessageSquareText className="h-2.5 w-2.5" /> SMS
                  </span>
                )}
                <span className="truncate">{e.note.text ?? (e.note.via ? `via ${e.note.via}` : "")}</span>
              </p>
            )}
          </div>

          {/* Per-loan actions: big enough for a thumb, quiet until hovered on a desktop */}
          <div className="-mt-1.5 flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity sm:opacity-60 sm:group-hover/card:opacity-100">
            {many && (
              <IconAction
                label={l.is_paid ? "Mark as not paid" : "Mark this one paid"}
                onClick={togglePaid}
                disabled={setPaid.isPending}
              >
                {l.is_paid ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4" strokeWidth={2.75} />}
              </IconAction>
            )}
            {onEdit && (
              <IconAction label="Edit" onClick={() => onEdit(l)}>
                <Pencil className="h-4 w-4" />
              </IconAction>
            )}
            <button
              onClick={remove}
              disabled={del.isPending}
              aria-label={armed ? "Tap again to delete" : "Delete"}
              className={cn(
                "flex h-9 items-center justify-center rounded-full transition-all",
                armed ? "w-auto gap-1 bg-rose-500 px-3 text-[12px] font-semibold text-white" : "w-9 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-500",
              )}
            >
              <Trash2 className="h-4 w-4" />
              {armed && "Delete?"}
            </button>
          </div>
        </div>
      </Stop>

      {/* Money added onto it later (moved in from SMS) */}
      {topUps.map((t, i) => (
        <Stop key={i} dot="add" color={color} first={false} last={false}>
          <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
            <span className="font-semibold tabular-nums" style={{ color: settled ? undefined : color }}>+{formatAmount(t.amount)}</span>
            <span className="text-muted-foreground">{shortDate(t.date)}{t.source ? ` · ${t.source}` : ""}</span>
          </p>
        </Stop>
      ))}

      {/* Where it stands now */}
      {grown && (
        <Stop dot="now" color={color} first={false} last={last}>
          <p className="flex items-baseline gap-2">
            <span className="text-[15px] font-bold tabular-nums">{formatAmount(Number(l.amount))}</span>
            <span className="text-[12px] text-muted-foreground">{settled ? "in total" : "now"}</span>
          </p>
        </Stop>
      )}
    </>
  );
}

function IconAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground disabled:opacity-50"
    >
      {children}
    </button>
  );
}

// ─── Empty tabs ───────────────────────────────────────────────────────────────

function EmptyView({ view, searching }: { view: View; searching: boolean }) {
  const [title, body] = searching
    ? ["No one by that name", "Try another spelling."]
    : view === "owed"
      ? ["Nobody owes you", "Money you lend shows up here, one card per person."]
      : view === "owe"
        ? ["You don't owe anyone", "Nice. Money you borrow shows up here."]
        : ["Nothing settled yet", "When a loan is paid back, it moves here."];
  return (
    <div className="flex flex-col items-center rounded-[22px] border border-dashed border-border/60 px-6 py-10 text-center">
      <Sparkles className="mb-2 h-5 w-5 text-muted-foreground/70" />
      <p className="text-[15px] font-semibold">{title}</p>
      <p className="mt-0.5 text-[13px] text-muted-foreground">{body}</p>
    </div>
  );
}

function LoanStyles() {
  return (
    <style>{`
      .loan-book .loan-card { animation: loanIn 0.45s cubic-bezier(0.32, 0.72, 0, 1) both; animation-delay: calc(var(--i, 0) * 40ms); }
      @keyframes loanIn { from { opacity: 0; transform: translateY(10px) scale(0.985); } to { opacity: 1; transform: none; } }
      .loan-book .loan-aurora { animation: loanDrift 16s ease-in-out infinite; }
      @keyframes loanDrift { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(24px,14px) scale(1.12); } }
      .loan-book .loan-bar { transition: width 0.8s cubic-bezier(0.32, 0.72, 0, 1); }
      .loan-book .loan-pulse { animation: loanPulse 1.6s ease-in-out infinite; }
      @keyframes loanPulse { 50% { opacity: 0.35; transform: scale(1.6); } }
      @media (prefers-reduced-motion: reduce) {
        .loan-book .loan-card, .loan-book .loan-aurora, .loan-book .loan-pulse { animation: none; }
      }
    `}</style>
  );
}
