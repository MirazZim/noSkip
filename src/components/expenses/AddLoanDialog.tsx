import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ArrowDownLeft, ArrowUpRight, Check, HandCoins, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { findLoanPerson, loanPeople, normalizePersonName, useAddLoan, useLoans, type LoanDirection } from "@/hooks/useLoans";
import { useCurrency } from "@/hooks/useCurrency";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { initials, personHue } from "@/lib/loanBook";
import { cn } from "@/lib/utils";

// ─── New loan ─────────────────────────────────────────────────────────────────
// Same look as Edit loan: a header in the side's colour, compact fields, no
// scrolling. Picks up people you've dealt with before: chips to fill the
// name, and a line showing what they'll owe in total once this is saved
// (the Loans tab puts it on the same person card).

const EMERALD = "#10b981";
const ROSE = "#f43f5e";
const tint = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;
const today = () => format(new Date(), "yyyy-MM-dd");
const INPUT = "h-10 w-full rounded-xl border border-border/60 bg-foreground/[0.03] px-3 text-[16px] outline-none transition-colors focus:border-foreground/30";

/** Thousands separators while typing, keeping a trailing decimal point. */
function withCommas(raw: string): string {
  if (!raw) return "";
  const [whole, dec] = raw.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (dec !== undefined ? `.${dec}` : "");
}

interface AddLoanDialogProps {
  /** Controlled open state; leave out to let the built-in trigger button drive it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Starts the form for a known person ("Lend more to Ridu bhai"). */
  prefill?: { person_name: string; direction: LoanDirection };
  /** Replaces the default "Add Loan" button; pass null for no trigger (controlled use). */
  trigger?: React.ReactNode | null;
}

export function AddLoanDialog({ open: openProp, onOpenChange, prefill, trigger }: AddLoanDialogProps = {}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (o: boolean) => { setOpenState(o); onOpenChange?.(o); };

  const [direction, setDirection] = useState<LoanDirection>(prefill?.direction ?? "lent");
  const [personName, setPersonName] = useState(prefill?.person_name ?? "");
  const [amount, setAmount] = useState(""); // raw digits, no commas
  const [loanDate, setLoanDate] = useState(today());
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");

  const { mutateAsync: addLoan, isPending } = useAddLoan();
  const { data: loans = [] } = useLoans();
  const { formatAmount, symbol } = useCurrency();

  const lent = direction === "lent";
  const color = lent ? EMERALD : ROSE;
  const value = Number.parseFloat(amount);
  const adding = Number.isFinite(value) && value > 0 ? value : 0;

  // People you've dealt with on this side before
  const people = useMemo(() => loanPeople(loans, direction), [loans, direction]);
  const match = findLoanPerson(people, personName);
  const typed = normalizePersonName(personName);
  const chips = match ? [] : people.filter((p) => !typed || normalizePersonName(p.name).includes(typed)).slice(0, 5);
  const hue = personHue(personName || "?");

  const reset = () => {
    setDirection(prefill?.direction ?? "lent");
    setPersonName(prefill?.person_name ?? "");
    setAmount("");
    setLoanDate(today());
    setDueDate("");
    setNote("");
  };

  const onAmount = (v: string) => {
    const clean = v.replace(/,/g, "").replace(/[^0-9.]/g, "");
    const parts = clean.split(".");
    if (parts.length > 2 || (parts[1] && parts[1].length > 2)) return;
    setAmount(clean);
  };

  const save = async () => {
    const name = (match?.name ?? personName).trim();
    if (!name) { toast.error(lent ? "Who did you lend it to?" : "Who lent it to you?"); return; }
    if (!adding) { toast.error("Enter the amount"); return; }
    try {
      await addLoan({
        person_name: name,
        amount: adding,
        direction,
        loan_date: loanDate,
        due_date: dueDate || null,
        note: note.trim() || null,
      });
      toast.success(lent ? `${name} owes you ${formatAmount((match?.open ?? 0) + adding)}` : `You owe ${name} ${formatAmount((match?.open ?? 0) + adding)}`);
      reset();
      setOpen(false);
    } catch {
      toast.error("Couldn't save. Try again.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      {trigger !== null && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button size="sm" variant="outline" className="gap-2 rounded-xl border-border/60 text-xs font-bold">
              <HandCoins className="h-3.5 w-3.5" />
              Add Loan
            </Button>
          )}
        </DialogTrigger>
      )}

      <DialogContent
        hideClose
        className="max-h-[92dvh] w-[calc(100vw-32px)] max-w-md gap-0 overflow-y-auto rounded-[24px] border-border/60 p-0"
      >
        {/* Header in the side's colour; the avatar fills in as you type the name */}
        <div className="relative isolate overflow-hidden px-4 pb-3 pt-4">
          <span
            aria-hidden
            className="pointer-events-none absolute -right-12 -top-16 -z-10 h-36 w-36 rounded-full blur-3xl transition-[background] duration-500"
            style={{ background: tint(color, 0.2) }}
          />
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white transition-[background,box-shadow] duration-300"
              style={personName.trim() ? {
                background: `linear-gradient(140deg, hsl(${hue} 72% 60%), hsl(${(hue + 40) % 360} 70% 42%))`,
                boxShadow: `0 0 0 2px hsl(var(--background)), 0 0 0 4px ${tint(color, 0.5)}`,
              } : {
                background: tint(color, 0.16),
                color,
                boxShadow: `0 0 0 2px hsl(var(--background)), 0 0 0 4px ${tint(color, 0.3)}`,
              }}
            >
              {personName.trim() ? initials(personName) : <HandCoins className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-[16px] font-semibold tracking-[-0.01em]">New loan</DialogTitle>
              <DialogDescription className="truncate text-[12px]">So nobody forgets who owes what</DialogDescription>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08] text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>

          {/* Which way the money went */}
          <div role="radiogroup" aria-label="Direction" className="relative mt-3 flex h-10 rounded-full border border-border/60 bg-foreground/[0.04] p-1">
            <span
              aria-hidden
              className="absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-full transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
              style={{ transform: `translateX(${lent ? 0 : 100}%)`, background: tint(color, 0.18), boxShadow: `inset 0 0 0 1px ${tint(color, 0.45)}` }}
            />
            {([
              // Arrows follow the money: out of your pocket when you give, in when you take
              { value: "lent", label: "I gave money", icon: ArrowUpRight, c: EMERALD },
              { value: "borrowed", label: "I took money", icon: ArrowDownLeft, c: ROSE },
            ] as const).map((d) => {
              const on = direction === d.value;
              return (
                <button
                  key={d.value}
                  role="radio"
                  aria-checked={on}
                  onClick={() => setDirection(d.value)}
                  className={cn(
                    "relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-colors",
                    !on && "text-muted-foreground hover:text-foreground",
                  )}
                  style={on ? { color: d.c } : undefined}
                >
                  <d.icon className="h-3.5 w-3.5" strokeWidth={2.75} /> {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 border-t border-border/50 px-4 pb-4 pt-3">
          <Field label={lent ? "Who has it" : "Who gave it"}>
            <input
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder={lent ? "e.g. Ridu bhai" : "e.g. Karim"}
              aria-label="Person"
              autoComplete="off"
              className={INPUT}
            />
            {/* Known people: tap to fill. Once it's someone you know, show the running total instead. */}
            {match ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
                {match.open > 0 ? (
                  <span className="truncate">
                    {lent ? `${match.name} already owes you` : `You already owe ${match.name}`}{" "}
                    <span className="tabular-nums">{formatAmount(match.open)}</span>
                    {adding > 0 && <> → <span className="font-semibold tabular-nums" style={{ color }}>{formatAmount(match.open + adding)}</span></>}
                  </span>
                ) : (
                  <span className="truncate">{match.name} · all settled before</span>
                )}
              </p>
            ) : chips.length > 0 && (
              <div className="mt-1.5 flex h-7 flex-wrap gap-x-1.5 gap-y-4 overflow-hidden">
                {chips.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setPersonName(p.name)}
                    className="flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[12px] font-medium transition-transform active:scale-95"
                    style={{ borderColor: tint(color, 0.25), background: tint(color, 0.07) }}
                  >
                    {p.name}
                    {p.open > 0 && <span className="tabular-nums text-muted-foreground">{formatAmount(p.open)}</span>}
                  </button>
                ))}
              </div>
            )}
          </Field>

          <Field label="How much">
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-muted-foreground">{symbol}</span>
              <input
                inputMode="decimal"
                value={withCommas(amount)}
                onChange={(e) => onAmount(e.target.value)}
                placeholder="0"
                aria-label="Amount"
                className="h-12 w-full rounded-xl border border-border/60 bg-foreground/[0.03] pl-9 pr-3 text-[22px] font-semibold tabular-nums tracking-[-0.02em] outline-none transition-colors placeholder:text-muted-foreground/40 focus:border-foreground/30"
                style={{ color: adding ? color : undefined }}
              />
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label={lent ? "Lent on" : "Borrowed on"}>
              <input
                type="date"
                value={loanDate}
                max={today()}
                onChange={(e) => setLoanDate(e.target.value)}
                aria-label={lent ? "Lent on" : "Borrowed on"}
                className={cn(INPUT, "px-2.5 text-[15px]")}
              />
            </Field>
            <Field
              label="Due back"
              extra={dueDate ? (
                <button onClick={() => setDueDate("")} className="text-[11px] font-medium normal-case tracking-normal text-primary">Clear</button>
              ) : <span className="normal-case tracking-normal opacity-70">optional</span>}
            >
              <input
                type="date"
                value={dueDate}
                min={loanDate}
                onChange={(e) => setDueDate(e.target.value)}
                aria-label="Due back"
                className={cn(INPUT, "px-2.5 text-[15px]")}
              />
            </Field>
          </div>

          <Field label="What for?" extra={<span className="normal-case tracking-normal opacity-70">optional</span>}>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Lunch, bike repair, rent…"
              rows={1}
              className="loan-note h-10 min-h-0 resize-none rounded-xl border-border/60 bg-foreground/[0.03] py-2 text-[16px]"
            />
          </Field>

          <button
            onClick={save}
            disabled={isPending}
            className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
            style={{
              background: `linear-gradient(180deg, ${tint(color, 0.85)}, ${color})`,
              boxShadow: `0 12px 26px -12px ${tint(color, 0.9)}, inset 0 1px 0 rgba(255,255,255,0.25)`,
            }}
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={3} />}
            <span className="truncate">
              {adding
                ? `${lent ? "Gave" : "Took"} ${formatAmount(adding)}${personName.trim() ? ` · ${lent ? "to" : "from"} ${(match?.name ?? personName).trim()}` : ""}`
                : "Save loan"}
            </span>
          </button>
        </div>
        <style>{NOTE_STYLE}</style>
      </DialogContent>
    </Dialog>
  );
}

/** One-line note box: still scrolls if you type more, just without a bar. */
const NOTE_STYLE = `.loan-note { scrollbar-width: none; } .loan-note::-webkit-scrollbar { display: none; }`;

function Field({ label, extra, children }: { label: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        <span>{label}</span>
        {extra && <span className="truncate font-normal">{extra}</span>}
      </p>
      {children}
    </div>
  );
}
