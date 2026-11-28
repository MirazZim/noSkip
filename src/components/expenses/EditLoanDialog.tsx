import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { ArrowDownLeft, ArrowUpRight, Check, Loader2, MessageSquareText, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { useUpdateLoan, type Loan, type LoanDirection } from "@/hooks/useLoans";
import { useCurrency } from "@/hooks/useCurrency";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { buildLoanNote, initials, parseLoanNote, personHue, type TopUp } from "@/lib/loanBook";
import { cn } from "@/lib/utils";

// ─── Edit loan ────────────────────────────────────────────────────────────────
// Same language as the loan book: the money is a small dot map. You edit the
// amount the loan started with; top-ups that were moved in from SMS sit on
// the line under it (remove one if it was a mistake), and "now" adds up live.
// "What for?" holds only your own words: the machine lines (top-ups, the SMS
// marker) are kept aside and written back untouched, so editing can't break them.

interface Props {
  loan: Loan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const EMERALD = "#10b981";
const ROSE = "#f43f5e";
const tint = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;
const today = () => format(new Date(), "yyyy-MM-dd");

function shortDate(iso: string): string {
  try { return format(parseISO(iso), "d MMM"); } catch { return iso; }
}

export function EditLoanDialog({ loan, open, onOpenChange }: Props) {
  const { formatAmount, symbol } = useCurrency();
  const { mutateAsync: updateLoan, isPending } = useUpdateLoan();

  const [direction, setDirection] = useState<LoanDirection>("lent"); // not editable here; kept from the loan
  const [personName, setPersonName] = useState("");
  const [base, setBase] = useState("");
  const [topUps, setTopUps] = useState<TopUp[]>([]);
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [loanDate, setLoanDate] = useState(today());
  const [dueDate, setDueDate] = useState("");
  const [text, setText] = useState("");
  const [smsLine, setSmsLine] = useState<string | null>(null);
  const [via, setVia] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);

  // Fill the form from the loan each time one is opened
  useEffect(() => {
    if (!loan) return;
    const note = parseLoanNote(loan.note);
    const added = note.topUps.reduce((s, t) => s + t.amount, 0);
    const amount = Number(loan.amount);
    setDirection(loan.direction);
    setPersonName(loan.person_name);
    setBase(String(added > 0 && added < amount ? amount - added : amount));
    setTopUps(note.topUps);
    setRemoved(new Set());
    setLoanDate(loan.loan_date);
    setDueDate(loan.due_date ?? "");
    setText(note.text ?? "");
    setSmsLine(note.smsLine);
    setVia(note.via);
    setPaid(!!loan.is_paid);
  }, [loan]);

  if (!loan) return null;

  const lent = direction === "lent";
  const color = lent ? EMERALD : ROSE;
  const baseValue = Number.parseFloat(base.replace(/,/g, ""));
  const kept = topUps.filter((_, i) => !removed.has(i));
  const total = (Number.isFinite(baseValue) ? baseValue : 0) + kept.reduce((s, t) => s + t.amount, 0);
  const hue = personHue(personName || loan.person_name);

  const onBase = (v: string) => {
    const clean = v.replace(/[^0-9.]/g, "");
    const parts = clean.split(".");
    if (parts.length > 2 || (parts[1] && parts[1].length > 2)) return;
    setBase(clean);
  };

  const toggleTopUp = (i: number) => setRemoved((prev) => {
    const next = new Set(prev);
    if (next.has(i)) next.delete(i); else next.add(i);
    return next;
  });

  const save = async () => {
    const name = personName.trim();
    if (!name) { toast.error(lent ? "Who did you lend it to?" : "Who lent it to you?"); return; }
    if (!Number.isFinite(baseValue) || baseValue <= 0) { toast.error("Enter the amount"); return; }
    try {
      await updateLoan({
        id: loan.id,
        updates: {
          person_name: name,
          amount: Math.round(total * 100) / 100,
          direction,
          loan_date: loanDate,
          due_date: dueDate || null,
          note: buildLoanNote({ text, topUps: kept, smsLine }),
          is_paid: paid,
          // Keep the original settle date if it was already paid; stamp today if it just was
          paid_date: paid ? (loan.is_paid ? loan.paid_date ?? today() : today()) : null,
        },
      });
      toast.success("Loan updated");
      onOpenChange(false);
    } catch {
      toast.error("Couldn't save. Try again.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="max-h-[92dvh] w-[calc(100vw-32px)] max-w-md gap-0 overflow-y-auto rounded-[24px] border-border/60 p-0"
      >
        {/* Header: the person, in their colour, and which way the money went (fixed) */}
        <div className="relative isolate flex items-center gap-3 overflow-hidden px-4 pb-3 pt-4">
          <span
            aria-hidden
            className="pointer-events-none absolute -right-12 -top-16 -z-10 h-36 w-36 rounded-full blur-3xl"
            style={{ background: tint(color, 0.2) }}
          />
          <span
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
            style={{
              background: `linear-gradient(140deg, hsl(${hue} 72% 60%), hsl(${(hue + 40) % 360} 70% 42%))`,
              boxShadow: `0 0 0 2px hsl(var(--background)), 0 0 0 4px ${tint(color, 0.5)}`,
            }}
          >
            {initials(personName || loan.person_name)}
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-[16px] font-semibold tracking-[-0.01em]">Edit loan</DialogTitle>
            <DialogDescription asChild>
              <span
                className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-semibold"
                style={{ color }}
              >
                {lent ? <ArrowDownLeft className="h-3 w-3" strokeWidth={3} /> : <ArrowUpRight className="h-3 w-3" strokeWidth={3} />}
                {lent ? "They owe me" : "I owe"}
              </span>
            </DialogDescription>
          </div>
          <button
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08] text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>

        <div className="space-y-3 border-t border-border/50 px-4 pb-4 pt-3">
          <Field label={lent ? "Who has it" : "Who you owe"}>
            <input
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder={lent ? "e.g. Ridu bhai" : "e.g. Karim"}
              aria-label="Person"
              autoComplete="off"
              className={INPUT}
            />
          </Field>

          {/* The money, as a dot map */}
          <Field label="Amount">
            <ol className="rounded-2xl border border-border/60 bg-foreground/[0.03] px-3 py-2">
              <MapStop dot="start" color={color} first last={!topUps.length}>
                <div className="flex items-center gap-2">
                  {topUps.length > 0 && <span className="shrink-0 text-[12px] text-muted-foreground">Started at</span>}
                  <div className="relative min-w-0 flex-1">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] text-muted-foreground">{symbol}</span>
                    <input
                      inputMode="decimal"
                      value={base}
                      onChange={(e) => onBase(e.target.value)}
                      aria-label={topUps.length ? "Starting amount" : "Amount"}
                      className="h-9 w-full rounded-xl border border-border/60 bg-background/60 pl-8 pr-3 text-[16px] font-semibold tabular-nums outline-none focus:border-foreground/30"
                    />
                  </div>
                </div>
              </MapStop>

              {topUps.map((t, i) => {
                const off = removed.has(i);
                return (
                  <MapStop key={i} dot="add" color={off ? "hsl(var(--muted-foreground))" : color} first={false} last={false}>
                    <div className={cn("flex h-7 items-center gap-2 text-[13px] transition-opacity", off && "opacity-45")}>
                      <span className={cn("font-semibold tabular-nums", off && "line-through")} style={{ color: off ? undefined : color }}>
                        +{formatAmount(t.amount)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {shortDate(t.date)}{t.source ? ` · ${t.source}` : ""}
                      </span>
                      <button
                        onClick={() => toggleTopUp(i)}
                        aria-label={off ? `Put back +${t.amount}` : `Remove +${t.amount}`}
                        title={off ? "Put it back" : "Remove this top-up"}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
                      >
                        {off ? <RotateCcw className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </MapStop>
                );
              })}

              {topUps.length > 0 && (
                <MapStop dot="now" color={color} first={false} last>
                  <p className="flex h-7 items-center gap-2">
                    <span className="text-[16px] font-bold tabular-nums">{formatAmount(total)}</span>
                    <span className="text-[12px] text-muted-foreground">now</span>
                  </p>
                </MapStop>
              )}
            </ol>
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

          <Field
            label="What for?"
            extra={smsLine ? (
              <span className="inline-flex items-center gap-1 normal-case tracking-normal">
                <MessageSquareText className="h-3 w-3" /> From SMS{via ? ` · ${via}` : ""}
              </span>
            ) : <span className="normal-case tracking-normal opacity-70">optional</span>}
          >
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Lunch, bike repair, rent…"
              rows={1}
              className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden h-10 min-h-0 resize-none rounded-xl border-border/60 bg-foreground/[0.03] py-2 text-[16px]"
            />
          </Field>

          {/* Paid back switch and Save, side by side */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              role="switch"
              aria-checked={paid}
              aria-label={lent ? "Paid back" : "I've paid it back"}
              title={paid ? `Settled${loan.is_paid && loan.paid_date ? ` on ${shortDate(loan.paid_date)}` : " today"}` : "Still open"}
              onClick={() => setPaid((p) => !p)}
              className="flex h-12 shrink-0 items-center gap-2 rounded-full border border-border/60 pl-3.5 pr-1.5 text-[13px] font-medium transition-colors hover:bg-foreground/[0.04]"
            >
              Paid
              <span
                aria-hidden
                className="relative h-[28px] w-[46px] rounded-full transition-colors duration-200"
                style={{ background: paid ? EMERALD : "hsl(var(--foreground) / 0.15)" }}
              >
                <span
                  className="absolute top-[2px] h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.3)] transition-transform duration-200"
                  style={{ transform: `translateX(${paid ? 20 : 2}px)` }}
                />
              </span>
            </button>
            <button
              onClick={save}
              disabled={isPending}
              className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-60"
              style={{
                background: `linear-gradient(180deg, ${tint(color, 0.85)}, ${color})`,
                boxShadow: `0 12px 26px -12px ${tint(color, 0.9)}, inset 0 1px 0 rgba(255,255,255,0.25)`,
              }}
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={3} />}
              <span className="truncate">Save · {formatAmount(total)}</span>
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const INPUT = "h-10 w-full rounded-xl border border-border/60 bg-foreground/[0.03] px-3 text-[16px] outline-none transition-colors focus:border-foreground/30";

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

/** One stop on the amount's dot map: line in, dot, line out, then the content. */
function MapStop({
  dot, color, first, last, children,
}: {
  dot: "start" | "add" | "now"; color: string; first: boolean; last: boolean; children: React.ReactNode;
}) {
  const line = tint(color, 0.45);
  // The dot sits level with the middle of the row's first line
  const top = dot === "start" ? 18 : 14;
  return (
    <li className="flex gap-3">
      <div aria-hidden className="relative flex w-4 shrink-0 justify-center">
        {!first && <span className="absolute left-1/2 top-0 w-[2px] -translate-x-1/2 rounded-full" style={{ height: top, background: line }} />}
        {!last && <span className="absolute bottom-0 left-1/2 w-[2px] -translate-x-1/2 rounded-full" style={{ top, background: line }} />}
        <span
          className="absolute left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            top,
            width: dot === "add" ? 8 : dot === "now" ? 14 : 12,
            height: dot === "add" ? 8 : dot === "now" ? 14 : 12,
            background: dot === "start" ? "hsl(var(--background))" : color,
            border: dot === "start" ? `2.5px solid ${color}` : undefined,
            boxShadow: dot === "now" ? `0 0 0 3px hsl(var(--background)), 0 0 12px ${tint(color, 0.8)}` : "0 0 0 3px hsl(var(--background))",
          }}
        />
      </div>
      <div className={cn("min-w-0 flex-1", !last && "pb-1.5")}>{children}</div>
    </li>
  );
}
