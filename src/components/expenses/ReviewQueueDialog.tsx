import { useEffect, useMemo, useRef, useState } from "react";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { CalendarDays, Check, ChevronLeft, ClipboardPaste, Hand, HandCoins, Loader2, MessageSquareText, Pencil, Trash2, Undo2, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CardStack, type CardStackHandle, type StackItem } from "@/components/ui/card-stack";
import { CategoryField, CategoryPickerPanel, IOS_FONT } from "@/components/expenses/CategoryPickerPanel";
import { getCategoryColor, getCategoryDisplayLabel, useTopCategories } from "@/hooks/useExpenses";
import { INCOME_SOURCES } from "@/hooks/useIncomes";
import { useCustomCategories } from "@/hooks/useCustomCategories";
import { useCurrency } from "@/hooks/useCurrency";
import { findLoanPerson, loanPeople, normalizePersonName, useLoans } from "@/hooks/useLoans";
import {
  findRule, providerLabel,
  usePendingExpenses, useReviewSms, useMerchantRules,
  useConfirmSmsExpense, useConfirmAllSmsExpenses, useDismissSmsExpense, useUndoDismissSmsExpense,
  useLogSmsAsExpense, useLogSmsAsIncome, useIgnoreSms, useUndoIgnoreSms, useIngestSms,
  useMoveSmsExpenseToLoan, useUndoSmsExpenseToLoan,
  type IgnoreUndo, type LoanMoveUndo, type MerchantRule, type PendingExpense, type SmsMessage,
} from "@/hooks/useSmsImport";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// One queue for everything the SMS importer couldn't settle on its own:
//   expense — filed as pending, needs a category confirm (the common case)
//   sms     — credit / unclear / foreign currency, needs a decision
// Shown as a fanned card stack: act on the top card, or swipe it to the back.
type Item =
  | { type: "expense"; id: string; expense: PendingExpense }
  | { type: "sms"; id: string; sms: SmsMessage };

interface Removed {
  id: string;
  title: string;
  detail: string;
  undo: () => Promise<unknown>;
  /** "loan" when the card was moved to loans rather than thrown away */
  kind?: "removed" | "loan";
  /** Restarts the countdown when the same card is removed again. */
  at: number;
}

type Direction = [number, number];
const KEEP: Direction = [0.9, -0.5];    // confirmed / saved — flies up and away
const DISCARD: Direction = [-0.9, 0.4]; // not an expense / ignored — tossed aside

const AMBER = "#f59e0b";
const EMERALD = "hsl(152, 69%, 40%)";

// ── Liquid glass ──────────────────────────────────────────────────────────────
// Frosted, translucent surfaces with a bright top edge (specular highlight) and
// a diagonal sheen, over drifting colour blobs so the blur has something to
// refract. Built on theme tokens, so it works in light and dark themes.
const GLASS_EDGE = "inset 0 1px 0 hsl(0 0% 100% / 0.35), inset 0 -1px 0 hsl(0 0% 100% / 0.06)";
const GLASS_BTN =
  "rounded-full border border-foreground/10 bg-foreground/[0.06] text-foreground backdrop-blur-xl hover:bg-foreground/[0.12] shadow-[inset_0_1px_0_hsl(0_0%_100%/0.25)]";
// Apple's system blue, the one accent on an otherwise grey card
const PRIMARY_BTN =
  "ios-press rounded-full border-0 bg-gradient-to-b from-[#3d9bff] to-[#0a7aff] text-[17px] font-semibold tracking-[-0.01em] text-white shadow-[0_8px_22px_-8px_rgba(10,122,255,0.75),inset_0_1px_0_rgba(255,255,255,0.28)] hover:from-[#4da3ff] hover:to-[#0a84ff] disabled:opacity-60";
// Removing is the rare action: a quiet text link under the big primary button,
// never a twin button beside it (that's where mis-taps came from). Undo backs it up.
const QUIET_LINK =
  "w-full py-1.5 text-center text-[13px] text-muted-foreground hover:text-foreground active:opacity-50 transition-opacity disabled:opacity-50";
const DANGER_LINK = cn(QUIET_LINK, "text-[15px] text-[#ff3b30] hover:text-[#ff3b30]/80 dark:text-[#ff453a]");
const UNDO_MS = 6000;
const CARD_SHADOW = "0 24px 48px -18px rgba(0, 0, 0, 0.45), 0 8px 18px -10px rgba(0, 0, 0, 0.25)";

// Works for hex and hsl() alike (category colours come in both)
const tint = (color: string, alpha: number) => `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;

function whenLabel(iso: string | undefined | null): string {
  if (!iso) return "";
  try { return format(parseISO(iso), "EEE d MMM, h:mm a"); } catch { return ""; }
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReviewQueueDialog({ open, onOpenChange }: Props) {
  const { data: pending = [] } = usePendingExpenses();
  const { data: reviewSms = [] } = useReviewSms();
  const { data: rules = [] } = useMerchantRules();
  const stackRef = useRef<CardStackHandle>(null);

  // Rows disappear from the queries after a refetch; hide them immediately
  const [done, setDone] = useState<Set<string>>(new Set());

  const items: Item[] = useMemo(
    () => [
      ...pending.map((e) => ({ type: "expense" as const, id: e.id, expense: e })),
      ...reviewSms.map((s) => ({ type: "sms" as const, id: s.id, sms: s })),
    ].filter((i) => !done.has(i.id)),
    [pending, reviewSms, done],
  );

  useEffect(() => { if (!open) setDone(new Set()); }, [open]);

  const markDone = (id: string) => setDone((prev) => new Set(prev).add(id));
  const unmarkDone = (id: string) => setDone((prev) => {
    const next = new Set(prev);
    next.delete(id);
    return next;
  });

  // Removal is instant; the Undo bar inside the dialog restores the row and
  // brings the card back. Inside, not a toast: toasts sit under the modal
  // overlay, so the first tap on one only closed the dialog.
  const { formatAmount } = useCurrency();
  const undoDismiss = useUndoDismissSmsExpense();
  const undoIgnore = useUndoIgnoreSms();
  const undoLoan = useUndoSmsExpenseToLoan();
  const [removed, setRemoved] = useState<Removed | null>(null);
  const offerUndo = (id: string, title: string, detail: string, undo: () => Promise<unknown>, kind: Removed["kind"] = "removed") =>
    setRemoved({ id, title, detail, undo, kind, at: Date.now() });

  // Only the latest removal can be undone; it expires after UNDO_MS
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved((r) => (r === removed ? null : r)), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);
  useEffect(() => { if (!open) setRemoved(null); }, [open]);

  const handleUndo = async () => {
    if (!removed) return;
    try {
      await removed.undo();
      unmarkDone(removed.id);
      setRemoved(null);
    } catch {
      toast.error("Couldn't undo");
    }
  };

  // Throw the top card off the stack, then drop it from the queue
  const finish = async (id: string, direction: Direction) => {
    await stackRef.current?.flingTop(direction);
    markDone(id);
  };

  // Per-expense category choice, seeded with the importer's suggestion
  const [choices, setChoices] = useState<Record<string, string>>({});
  const categoryOf = (e: PendingExpense) => choices[e.id] ?? e.category;
  // Per-expense amount fix; only sent when it differs from what the SMS said
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const amountOf = (e: PendingExpense) => amounts[e.id] ?? e.amount;
  const amountPatch = (e: PendingExpense) => (amountOf(e) !== e.amount ? { amount: amountOf(e) } : {});

  const confirmAll = useConfirmAllSmsExpenses();
  const pendingLeft = items.filter((i): i is Extract<Item, { type: "expense" }> => i.type === "expense");

  const handleConfirmAll = async () => {
    try {
      await confirmAll.mutateAsync(
        pendingLeft.map((i) => ({ expenseId: i.expense.id, category: categoryOf(i.expense), ...amountPatch(i.expense) })),
      );
      toast.success(`Confirmed ${pendingLeft.length} payment${pendingLeft.length > 1 ? "s" : ""}`);
      pendingLeft.forEach((i) => markDone(i.id));
    } catch {
      toast.error("Couldn't confirm all — try one by one");
    }
  };

  const { data: customCategories = [] } = useCustomCategories();
  // Quick-pick chips: the categories you spend on most often
  const { data: usual = [] } = useTopCategories();
  const accentOf = (item: Item | undefined): string => {
    if (!item) return AMBER;
    if (item.type === "expense") return getCategoryColor(categoryOf(item.expense), customCategories);
    return item.sms.direction === "credit" ? EMERALD : AMBER;
  };
  const [topKey, setTopKey] = useState<string | undefined>();
  const accent = accentOf(items.find((i) => i.id === topKey) ?? items[0]);

  const stackItems: StackItem[] = items.map((item) => ({
    key: item.id,
    node: item.type === "expense" ? (
      <ExpenseCard
        expense={item.expense}
        category={categoryOf(item.expense)}
        onCategoryChange={(c) => setChoices((prev) => ({ ...prev, [item.id]: c }))}
        amount={amountOf(item.expense)}
        onAmountChange={(n) => setAmounts((prev) => ({ ...prev, [item.id]: n }))}
        rule={findRule(rules, item.expense.sms?.merchant_key)}
        suggestions={usual}
        onDone={(direction) => finish(item.id, direction)}
        onDismissed={(message, undo) =>
          offerUndo(
            item.id, message,
            `${formatAmount(item.expense.amount)} · ${item.expense.sms?.merchant ?? item.expense.note ?? "Payment"}`,
            () => undoDismiss.mutateAsync({ expense: item.expense, undo }),
          )}
        onMovedToLoan={(person, amount, undo) =>
          offerUndo(
            item.id, undo.created ? `Moved to loans · ${person}` : `Added to ${person}'s loan`,
            `${formatAmount(amount)} · ${item.expense.sms?.merchant ?? item.expense.note ?? "Payment"}`,
            () => undoLoan.mutateAsync({ expense: item.expense, undo }),
            "loan",
          )}
      />
    ) : (
      <SmsReviewCard
        sms={item.sms}
        onDone={(direction) => finish(item.id, direction)}
        onIgnored={(message, undo) =>
          offerUndo(
            item.id, message,
            [
              item.sms.amount !== null
                ? `${item.sms.currency} ${item.sms.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
                : null,
              item.sms.merchant ?? providerLabel(item.sms.provider),
            ].filter(Boolean).join(" · "),
            () => undoIgnore.mutateAsync({ sms: item.sms, undo }),
          )}
        suggestions={usual}
      />
    ),
  }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="sm:max-w-md overflow-visible rounded-[28px] border-foreground/10 bg-background/70 backdrop-blur-2xl backdrop-saturate-150"
        style={{ boxShadow: `0 30px 80px -20px rgba(0,0,0,0.5), ${GLASS_EDGE}` }}
      >
        {/* iOS sheet header: large title, a one-line subtitle, a round close button.
            When the queue is empty the title moves into the hero below. */}
        <DialogHeader className={cn("flex-row items-start gap-3 space-y-0 text-left", !items.length && "sr-only")} style={{ fontFamily: IOS_FONT }}>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-[26px] font-bold leading-tight tracking-[-0.03em]">
              {items.length ? "Confirm payments" : "All caught up"}
            </DialogTitle>
            <DialogDescription className="mt-0.5 flex items-center gap-1.5 text-[14px]">
              {items.length ? (
                <>
                  <span
                    className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums text-white"
                    style={{ background: AMBER }}
                  >
                    {items.length}
                  </span>
                  {items.length === 1 ? "payment" : "payments"} from your SMS
                </>
              ) : (
                "Every imported payment is confirmed."
              )}
            </DialogDescription>
          </div>
          {items.length > 0 && <DialogClose
            className="mt-1 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-foreground/[0.09] text-muted-foreground transition-colors hover:bg-foreground/[0.14] hover:text-foreground active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            aria-label="Close"
          >
            <X className="h-4 w-4" strokeWidth={2.75} />
          </DialogClose>}
        </DialogHeader>

        {items.length > 0 ? (
          // Room above/left for the fanned cards peeking out behind the top one
          <div className="glass-scene relative isolate pl-3 pr-1 pt-4">
            <GlassAmbient accent={accent} />
            <div className="h-[28rem]">
              <CardStack
                ref={stackRef}
                items={stackItems}
                layout="fan"
                visible={3}
                spread={0.35}
                depth={0.45}
                radius={26}
                tilt={18}
                threshold={90}
                shadow={CARD_SHADOW}
                onTopChange={setTopKey}
              />
            </div>
          </div>
        ) : (
          <CaughtUp onClose={() => onOpenChange(false)} />
        )}

        {removed && <UndoBar key={removed.at} removed={removed} onUndo={handleUndo} />}

        {items.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              {items.length > 1 && <><Hand className="h-3.5 w-3.5" /> Swipe a card to skip it</>}
            </span>
            {pendingLeft.length > 1 && (
              <Button
                variant="ghost" size="sm" className={GLASS_BTN}
                onClick={handleConfirmAll} disabled={confirmAll.isPending}
              >
                {confirmAll.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : `Confirm all ${pendingLeft.length}`}
              </Button>
            )}
          </div>
        )}

        <PasteSms pill={!items.length} />
      </DialogContent>
    </Dialog>
  );
}

// ─── Empty queue ──────────────────────────────────────────────────────────────
// A glowing check over the same drifting glass light as the card stack, with
// soft rings rippling out from it, the title, and a quiet "ready" status.

function CaughtUp({ onClose }: { onClose: () => void }) {
  return (
    <div className="glass-scene relative isolate -mx-1 flex flex-col items-center px-2 pb-1 pt-3 text-center" style={{ fontFamily: IOS_FONT }}>
      <GlassAmbient accent={EMERALD} />

      <button
        onClick={onClose}
        aria-label="Close"
        className="absolute right-0 top-0 flex h-[30px] w-[30px] items-center justify-center rounded-full bg-foreground/[0.09] text-muted-foreground backdrop-blur-xl transition-colors hover:bg-foreground/[0.14] hover:text-foreground active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <X className="h-4 w-4" strokeWidth={2.75} />
      </button>

      {/* The orb */}
      <div className="relative mt-6 flex h-32 w-32 items-center justify-center" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="caught-ring absolute inset-4 rounded-full border border-emerald-400/40"
            style={{ animationDelay: `${i * 1.1}s` }}
          />
        ))}
        <span className="absolute inset-3 rounded-full bg-emerald-500/25 blur-2xl" />
        <span
          className="caught-pop relative flex h-[84px] w-[84px] items-center justify-center rounded-full"
          style={{
            background: "radial-gradient(120% 120% at 30% 20%, #6ee7b7 0%, #10b981 45%, #047857 100%)",
            boxShadow: "0 18px 40px -12px rgba(16,185,129,0.65), inset 0 1.5px 0 rgba(255,255,255,0.45), inset 0 -6px 14px rgba(4,120,87,0.45)",
          }}
        >
          {/* specular highlight */}
          <span className="absolute left-3 top-2 h-6 w-10 rounded-full bg-white/30 blur-[6px]" />
          <svg viewBox="0 0 24 24" className="relative h-10 w-10 text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.25)]" fill="none">
            <path
              className="caught-check"
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round"
            />
          </svg>
        </span>
        {/* a few sparks */}
        <span className="caught-spark absolute right-3 top-5 h-1.5 w-1.5 rounded-full bg-emerald-300" />
        <span className="caught-spark absolute bottom-6 left-2 h-1 w-1 rounded-full bg-sky-300" style={{ animationDelay: "0.6s" }} />
        <span className="caught-spark absolute left-6 top-2 h-1 w-1 rounded-full bg-violet-300" style={{ animationDelay: "1.2s" }} />
      </div>

      {/* Visual title; the dialog's own (screen-reader) title says the same */}
      <h2 aria-hidden className="mt-5 text-[28px] font-bold leading-tight tracking-[-0.035em]">All caught up</h2>
      <p aria-hidden className="mt-1 text-[15px] text-muted-foreground">Every imported payment is confirmed.</p>

      {/* Status pill */}
      <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-foreground/10 bg-foreground/[0.05] py-1.5 pl-2.5 pr-3.5 text-[12px] font-medium backdrop-blur-xl" style={{ boxShadow: GLASS_EDGE }}>
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        Ready for the next SMS
        <span className="text-muted-foreground">· bKash · Nagad · Cards</span>
      </div>

      <p className="mt-4 max-w-[17rem] text-[13px] leading-relaxed text-muted-foreground">
        New payments land here the moment your phone forwards the SMS.
      </p>

      <style>{`
        @keyframes caughtRing { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(1.75); opacity: 0; } }
        @keyframes caughtPop { 0% { transform: scale(0.6); opacity: 0; } 60% { transform: scale(1.06); opacity: 1; } 100% { transform: scale(1); } }
        @keyframes caughtDraw { to { stroke-dashoffset: 0; } }
        @keyframes caughtSpark { 0%,100% { opacity: 0; transform: translateY(0) scale(0.6); } 50% { opacity: 1; transform: translateY(-6px) scale(1); } }
        .caught-ring { animation: caughtRing 3.3s cubic-bezier(0.2,0.6,0.3,1) infinite; }
        .caught-pop { animation: caughtPop 0.6s cubic-bezier(0.34,1.56,0.64,1) both; }
        .caught-check { stroke-dasharray: 24; stroke-dashoffset: 24; animation: caughtDraw 0.45s 0.35s ease-out forwards; }
        .caught-spark { animation: caughtSpark 2.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .caught-ring, .caught-spark { animation: none; opacity: 0; }
          .caught-pop { animation: none; }
          .caught-check { animation: none; stroke-dashoffset: 0; }
        }
      `}</style>
    </div>
  );
}

// ─── Undo bar ─────────────────────────────────────────────────────────────────
// Lives inside the dialog, under the stack. Same glass as the cards; says what
// was removed, gives Undo a real button, and drains a bar to show the time left.

function UndoBar({ removed, onUndo }: { removed: Removed; onUndo: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const { title, detail } = removed;
  const isLoan = removed.kind === "loan";
  return (
    <div
      role="status"
      className="relative flex items-center gap-3 overflow-hidden rounded-[22px] border border-foreground/10 bg-foreground/[0.05] py-2.5 pl-2.5 pr-2 backdrop-blur-xl"
      style={{ boxShadow: GLASS_EDGE, animation: "undoIn 0.25s ease both" }}
    >
      <div className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
        isLoan ? "bg-emerald-500/10 text-emerald-500" : "bg-destructive/10 text-destructive",
      )}>
        {isLoan ? <HandCoins className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{title}</p>
        {detail && <p className="truncate text-xs text-muted-foreground tabular-nums">{detail}</p>}
      </div>
      <button
        onClick={async () => {
          setBusy(true);
          try { await onUndo(); } finally { setBusy(false); }
        }}
        disabled={busy}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-foreground px-4 text-sm font-bold text-background transition-transform active:scale-95 disabled:opacity-70"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
        Undo
      </button>
      <div
        aria-hidden
        className={cn("undo-toast-bar absolute bottom-0 left-0 h-[3px] w-full origin-left", isLoan ? "bg-emerald-500/70" : "bg-destructive/70")}
        style={{ animation: `undoDrain ${UNDO_MS}ms linear forwards` }}
      />
      <style>{`
        @keyframes undoDrain { from { transform: scaleX(1); } to { transform: scaleX(0); } }
        @keyframes undoIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .undo-toast-bar { animation: none !important; } }
      `}</style>
    </div>
  );
}

// ─── Ambient colour behind the glass ──────────────────────────────────────────
// Three soft blobs that drift slowly and take the top card's colour, so the
// frosted cards have something vivid to blur — that's what reads as "glass".

function GlassAmbient({ accent }: { accent: string }) {
  const blob = "glass-blob absolute rounded-full blur-3xl transition-[background] duration-700";
  return (
    <div aria-hidden className="pointer-events-none absolute -inset-4 -z-10 overflow-hidden rounded-[32px]">
      <div className={blob} style={{ width: "70%", height: "55%", left: "-10%", top: "5%", background: tint(accent, 0.55), animation: "glassDriftA 14s ease-in-out infinite" }} />
      <div className={blob} style={{ width: "60%", height: "50%", right: "-12%", top: "35%", background: tint("hsl(265, 85%, 65%)", 0.4), animation: "glassDriftB 18s ease-in-out infinite" }} />
      <div className={blob} style={{ width: "55%", height: "45%", left: "15%", bottom: "-8%", background: tint("hsl(195, 90%, 55%)", 0.35), animation: "glassDriftA 22s ease-in-out infinite reverse" }} />
      <style>{`
        @keyframes glassDriftA { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(24px,-18px) scale(1.12); } }
        @keyframes glassDriftB { 0%,100% { transform: translate(0,0) scale(1.05); } 50% { transform: translate(-22px,16px) scale(0.92); } }
        @media (prefers-reduced-motion: reduce) { .glass-blob { animation: none !important; } }
        .glass-blob { will-change: transform; }
        /* Hold the light still while a card is dragged — one less thing to repaint */
        .glass-scene:has([data-dragging]) .glass-blob { animation-play-state: paused; }

        /* Backdrop blur is the expensive part, and it re-renders every frame a
           card moves. Only the top card is real glass; the ones behind are
           frosted panels (they sit under the glass anyway), and the blur gets
           lighter while dragging. */
        .glass-face {
          background: linear-gradient(150deg, hsl(var(--card) / 0.94), hsl(var(--card) / 0.84));
          /* Still scrolls (wheel, touch, keyboard) — just no visible bar, like iOS */
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .glass-face::-webkit-scrollbar { display: none; }
        .ios-press { transition: transform 0.18s cubic-bezier(0.32, 0.72, 0, 1), background-color 0.15s; }
        .ios-press:active { transform: scale(0.97); }
        [data-top] .glass-face {
          /* Solid enough to stay readable even before the blur kicks in */
          background: linear-gradient(150deg, hsl(var(--card) / 0.88), hsl(var(--card) / 0.72));
          backdrop-filter: blur(24px) saturate(170%);
          -webkit-backdrop-filter: blur(24px) saturate(170%);
        }
        [data-dragging] [data-top] .glass-face {
          backdrop-filter: blur(12px) saturate(160%);
          -webkit-backdrop-filter: blur(12px) saturate(160%);
        }
      `}</style>
    </div>
  );
}

// ─── Card shell ───────────────────────────────────────────────────────────────
// Liquid-glass face: translucent + heavy blur/saturation, a bright top edge,
// a diagonal sheen and a faint wash of the card's accent colour.

function CardFace({ accent, children }: { accent: string; children: React.ReactNode }) {
  return (
    <div
      className="glass-face relative h-full overflow-hidden p-5"
      style={{
        fontFamily: IOS_FONT,
        borderRadius: 26,
        border: "1px solid hsl(var(--foreground) / 0.12)",
        boxShadow: GLASS_EDGE,
      }}
    >
      {/* Sheen + accent wash — decorative, behind the content */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          borderRadius: 26,
          background: `linear-gradient(180deg, hsl(0 0% 100% / 0.1) 0%, hsl(0 0% 100% / 0.02) 28%, transparent 50%), radial-gradient(110% 60% at 50% 0%, ${tint(accent, 0.08)}, transparent 65%)`,
        }}
      />
      <div className="relative z-10 flex h-full flex-col gap-3">{children}</div>
    </div>
  );
}

// Reads like an iOS notification: app-style icon, sender, time on the right
function CardHeader({ chip, chipColor, when }: { chip: string; chipColor: string; when: string }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] text-white"
        style={{ background: `linear-gradient(160deg, ${tint(chipColor, 0.95)}, ${chipColor})`, boxShadow: "inset 0 0.5px 0 hsl(0 0% 100% / 0.4)" }}
      >
        <MessageSquareText className="h-3 w-3" strokeWidth={2.5} />
      </span>
      <span className="truncate text-[13px] font-semibold uppercase tracking-[0.02em] text-foreground/75">{chip}</span>
      <span className="ml-auto shrink-0 text-[13px] text-muted-foreground">{when}</span>
    </div>
  );
}

/** The hero figure: big tight digits, the currency symbol lighter beside them, decimals (if any) dimmed. */
function Amount({ text }: { text: string }) {
  const [, sym = "", whole = text, frac = ""] = text.match(/^([^\d-]*)([\d,-]+)(\.\d+)?/) ?? [];
  return (
    <p className="leading-none tabular-nums">
      {/* read (and found) as one figure; the styled split below is visual only */}
      <span className="sr-only">{text}</span>
      <span aria-hidden className="flex items-center justify-center gap-1">
        {sym && <span className="text-[1.8rem] font-medium text-muted-foreground/80">{sym.trim()}</span>}
        <span className="text-[3.3rem] font-semibold tracking-[-0.04em]">{whole}</span>
        {frac && <span className="self-end pb-2 text-[1.5rem] font-semibold text-muted-foreground">{frac}</span>}
      </span>
    </p>
  );
}

/** Who you paid: a Contacts-style monogram, the merchant, and how it was paid. */
function MerchantHeader({ name, source }: { name: string; source: string }) {
  const initials = name.replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "•";
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[16px] font-semibold tracking-[0.01em] text-white"
        style={{
          background: "linear-gradient(180deg, #a5abb8 0%, #858994 100%)",
          boxShadow: "inset 0 0.5px 0 hsl(0 0% 100% / 0.35), 0 1px 3px hsl(0 0% 0% / 0.2)",
        }}
      >
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold tracking-[-0.01em]">{name}</p>
        <p className="truncate text-[13px] text-muted-foreground">Paid via {source}</p>
      </div>
    </div>
  );
}

/** When it happened, right under the amount: "Today", "Yesterday" or the date, then the time. */
function WhenLine({ iso }: { iso: string | null | undefined }) {
  let day = "", time = "", full = "";
  try {
    const d = parseISO(iso ?? "");
    day = isToday(d) ? "Today" : isYesterday(d) ? "Yesterday" : format(d, "EEE, d MMM yyyy");
    time = format(d, "h:mm a");
    full = format(d, "EEEE d MMMM yyyy, h:mm a");
  } catch { return null; }
  return (
    <p
      className="flex items-center gap-1.5 rounded-full border border-foreground/[0.08] bg-foreground/[0.05] px-3 py-1 text-[14px] font-semibold tabular-nums"
      title={full}
    >
      <CalendarDays className="h-4 w-4 text-muted-foreground" strokeWidth={2.25} />
      {day}
      <span className="text-muted-foreground">·</span>
      <span className="text-foreground/80">{time}</span>
    </p>
  );
}

// ─── Pending expense ──────────────────────────────────────────────────────────

function ExpenseCard({
  expense, category, onCategoryChange, amount, onAmountChange, rule, onDone, onDismissed, onMovedToLoan, suggestions,
}: {
  suggestions: string[];
  expense: PendingExpense;
  category: string;
  onCategoryChange: (c: string) => void;
  amount: number;
  onAmountChange: (n: number) => void;
  rule: MerchantRule | null;
  onDone: (direction: Direction) => Promise<void>;
  onDismissed: (message: string, undo: IgnoreUndo) => void;
  onMovedToLoan: (person: string, amount: number, undo: LoanMoveUndo) => void;
}) {
  const { formatAmount } = useCurrency();
  const { data: customCategories = [] } = useCustomCategories();
  const confirm = useConfirmSmsExpense();
  const dismiss = useDismissSmsExpense();
  const merchant = expense.sms?.merchant ?? expense.note ?? "Payment";
  const busy = confirm.isPending || dismiss.isPending;
  const accent = getCategoryColor(category, customCategories);
  const [view, setView] = useState<"card" | "category" | "loan">("card");
  const [editingAmount, setEditingAmount] = useState(false);
  // The importer's note is usually "MERCHANT · provider": only show it when it says something new
  const extraNote = expense.note && !expense.note.toLowerCase().startsWith(merchant.toLowerCase()) ? expense.note : null;

  const handleConfirm = async () => {
    try {
      const learned = await confirm.mutateAsync({
        expenseId: expense.id, category,
        ...(amount !== expense.amount ? { amount } : {}),
      });
      const wasAuto = rule?.auto_confirm && rule.category === category;
      if (learned?.auto_confirm && !wasAuto) {
        toast.success(`${expense.sms?.merchant ?? "This merchant"} is on autopilot now`, {
          description: `Future payments go straight to ${getCategoryDisplayLabel(category)}.`,
        });
      } else {
        toast.success("Confirmed");
      }
      await onDone(KEEP);
    } catch {
      toast.error("Couldn't confirm");
    }
  };

  const handleDismiss = async (alwaysIgnore: boolean) => {
    try {
      const undo = await dismiss.mutateAsync({ expense, alwaysIgnore });
      onDismissed(alwaysIgnore ? `${merchant} will be ignored from now on` : "Removed — not an expense", undo ?? {});
      await onDone(DISCARD);
    } catch {
      toast.error("Couldn't remove it");
    }
  };

  if (view === "category") {
    return (
      <CardFace accent={accent}>
        <CategoryPickerPanel
          value={category}
          onChange={onCategoryChange}
          customCategories={customCategories}
          onClose={() => setView("card")}
        />
      </CardFace>
    );
  }

  if (view === "loan") {
    return (
      <CardFace accent={EMERALD}>
        <LoanPanel
          expense={expense}
          amount={amount}
          onBack={() => setView("card")}
          onSaved={async (person, saved, undo) => {
            onMovedToLoan(person, saved, undo);
            await onDone(KEEP);
          }}
        />
      </CardFace>
    );
  }

  return (
    <CardFace accent={accent}>
      <MerchantHeader
        name={merchant}
        source={expense.sms ? providerLabel(expense.sms.provider) : "SMS"}
      />

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
        <div className="flex flex-col items-center gap-2">
          {editingAmount ? (
            <AmountEditor
              initial={amount}
              onDone={(n) => {
                if (n !== null) onAmountChange(n);
                setEditingAmount(false);
              }}
            />
          ) : (
            <div className="relative">
              <Amount text={formatAmount(amount)} />
              <button
                onClick={() => setEditingAmount(true)}
                disabled={busy}
                aria-label="Edit amount"
                title="Edit amount"
                className="absolute -right-9 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-foreground/[0.07] text-muted-foreground transition-colors hover:bg-foreground/[0.14] hover:text-foreground active:scale-90"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={2.25} />
              </button>
            </div>
          )}
          {/* One line under the figure: what the SMS said if you changed it, else the importer's note */}
          {amount !== expense.amount && !editingAmount ? (
            <p className="text-[12px] leading-4 text-muted-foreground">
              SMS said <span className="line-through tabular-nums">{formatAmount(expense.amount)}</span>
            </p>
          ) : extraNote && (
            <p className="max-w-[18rem] truncate text-[12px] leading-4 text-muted-foreground">{extraNote}</p>
          )}
          <WhenLine iso={expense.sms?.txn_at ?? expense.created_at} />
        </div>
        <CategoryField
          value={category}
          onChange={onCategoryChange}
          customCategories={customCategories}
          onBrowse={() => setView("category")}
          suggestions={suggestions}
        />
      </div>

      <div>
        <Button className={cn(PRIMARY_BTN, "h-[52px] w-full")} onClick={handleConfirm} disabled={busy || !category}>
          {confirm.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Confirm
        </Button>
        {/* Two quiet choices on one row, split by a hairline, so the card never needs to scroll */}
        <div className="mt-1 flex items-center">
          <button
            className={cn(QUIET_LINK, "flex items-center justify-center gap-1.5 text-[15px] font-medium text-emerald-600 hover:text-emerald-500 dark:text-emerald-400")}
            onClick={() => setView("loan")}
            disabled={busy || editingAmount}
          >
            <HandCoins className="h-4 w-4" /> It's a loan
          </button>
          <span aria-hidden className="h-4 w-px shrink-0 bg-foreground/15" />
          <button className={DANGER_LINK} onClick={() => handleDismiss(false)} disabled={busy}>
            Not an expense
          </button>
        </div>
        <div>
          {expense.sms?.merchant_key && (
            <button className={cn(QUIET_LINK, "py-0.5 text-[11px]")} onClick={() => handleDismiss(true)} disabled={busy}>
              Never track payments to {merchant}
            </button>
          )}
        </div>
      </div>
    </CardFace>
  );
}

/** Inline amount edit: Enter or tapping away saves, Escape cancels. Calls onDone(null) to keep the old value. */
function AmountEditor({ initial, onDone }: { initial: number; onDone: (n: number | null) => void }) {
  const [text, setText] = useState(String(initial));
  const commit = () => {
    const n = Number.parseFloat(text.replace(/,/g, ""));
    if (!Number.isFinite(n) || n <= 0) { toast.error("Enter an amount above zero"); onDone(null); return; }
    onDone(Math.round(n * 100) / 100);
  };
  return (
    <Input
      autoFocus
      inputMode="decimal"
      aria-label="Amount"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); commit(); }
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onDone(null); }
      }}
      className="h-16 w-48 rounded-2xl text-center text-[2.2rem] font-semibold tabular-nums tracking-[-0.03em]"
    />
  );
}

// ─── Move to loans ────────────────────────────────────────────────────────────
// For money that left the account but isn't spending: lent to someone.
// The expense row is replaced by a "lent" loan. If you've lent to that person
// before ("ridu bhai" finds "Ridu Bhai"), it's added to their open loan instead.

function LoanPanel({
  expense, amount, onBack, onSaved,
}: {
  expense: PendingExpense;
  amount: number;
  onBack: () => void;
  onSaved: (person: string, amount: number, undo: LoanMoveUndo) => Promise<void>;
}) {
  const move = useMoveSmsExpenseToLoan();
  const { formatAmount } = useCurrency();
  const { data: loans = [] } = useLoans();
  const people = useMemo(() => loanPeople(loans, "lent"), [loans]);
  const direction = "lent" as const;
  const [person, setPerson] = useState(expense.sms?.is_person ? expense.sms.merchant ?? "" : "");
  const [amountText, setAmountText] = useState(String(amount));
  const [due, setDue] = useState("");
  // Escape hatch: same person, but you want this tracked on its own
  const [separate, setSeparate] = useState(false);
  const loanDate = (() => {
    try { return format(parseISO(expense.sms?.txn_at ?? expense.date), "yyyy-MM-dd"); } catch { return expense.date; }
  })();

  const match = findLoanPerson(people, person);
  const topUp = !separate && match?.openLoan ? match : null;
  const value = Number.parseFloat(amountText.replace(/,/g, ""));
  const adding = Number.isFinite(value) && value > 0 ? value : 0;

  // Names you've lent to before: open balances first, filtered as you type.
  // Once the name is someone you know, the choice is made: no more chips
  // (otherwise "Ridu bhai" keeps offering "Ridu bhai and other bhai brothers").
  const typed = normalizePersonName(person);
  const suggestions = match
    ? []
    : people.filter((p) => !typed || normalizePersonName(p.name).includes(typed)).slice(0, 6);

  const handleSave = async () => {
    const name = (match?.name ?? person).trim();
    if (!name) { toast.error("Who did you lend it to?"); return; }
    if (!Number.isFinite(value) || value <= 0) { toast.error("Enter the amount"); return; }
    try {
      const undo = await move.mutateAsync({
        expense,
        loan: { person_name: name, amount: value, direction, loan_date: loanDate, due_date: due || null },
        addTo: topUp?.openLoan ? { id: topUp.openLoan.id } : null,
      });
      toast.success(topUp ? `${name} now owes you ${formatAmount(topUp.open + value)} in total` : `${name} owes you`);
      await onSaved(name, value, undo);
    } catch (err) {
      const e = err as { code?: string; message?: string };
      // PGRST202 / 42883: the database doesn't have move_sms_expense_to_loan yet
      if (e?.code === "PGRST202" || e?.code === "42883") {
        toast.error("Couldn't move it to loans", {
          description: "The database needs updating first: apply the latest Supabase migrations. Nothing was changed.",
        });
      } else {
        toast.error("Couldn't move it to loans", { description: e?.message ? `${e.message}. Nothing was changed.` : undefined });
      }
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          onClick={onBack}
          aria-label="Back"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.07] text-muted-foreground hover:text-foreground active:scale-90"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
        </button>
        <div className="min-w-0">
          <p className="text-[17px] font-semibold tracking-[-0.01em]">Move to loans</p>
          <p className="truncate text-[12px] text-muted-foreground">Money you lent, not money you spent</p>
        </div>
      </div>

      <div className="space-y-2">
        <Input
          autoFocus={!person}
          value={person}
          onChange={(e) => { setPerson(e.target.value); setSeparate(false); }}
          placeholder="Who did you lend to?"
          aria-label="Person"
          autoComplete="off"
          className="h-11 rounded-xl text-base"
        />

        {/* People you've lent to before, one line, tap to fill in */}
        {suggestions.length > 0 && (
          <div className="flex h-8 flex-wrap gap-x-1.5 gap-y-4 overflow-hidden" aria-label="People you've lent to">
            {suggestions.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => { setPerson(p.name); setSeparate(false); }}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] pl-1 pr-3 text-[13px] font-medium transition-transform active:scale-95"
              >
                <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
                  {p.name.trim()[0]?.toUpperCase()}
                </span>
                {p.name}
                {p.open > 0 && <span className="tabular-nums text-muted-foreground">{formatAmount(p.open)}</span>}
              </button>
            ))}
          </div>
        )}

        {/* Same person as before: this adds to what they already owe */}
        {match?.openLoan && (
          <div
            role="status"
            className={cn(
              "flex items-center gap-2.5 rounded-2xl border px-3 py-2 transition-colors",
              topUp ? "border-emerald-500/35 bg-emerald-500/10" : "border-foreground/10 bg-foreground/[0.04]",
            )}
          >
            <HandCoins className={cn("h-4 w-4 shrink-0", topUp ? "text-emerald-500" : "text-muted-foreground")} />
            <p className="min-w-0 flex-1 text-[13px] leading-snug">
              {topUp && match.openCount > 1 ? (
                // Several open loans: say which one changes, and what they owe in total
                <>
                  Adds to {match.name}'s latest loan:{" "}
                  <span className="tabular-nums text-muted-foreground">{formatAmount(Number(match.openLoan.amount))}</span>
                  {" → "}
                  <span className="font-semibold tabular-nums">{formatAmount(Number(match.openLoan.amount) + adding)}</span>
                  <span className="block text-[12px] text-muted-foreground">
                    Owes {formatAmount(match.open + adding)} in total, over {match.openCount} loans
                  </span>
                </>
              ) : topUp ? (
                <>
                  Adds to {match.name}'s loan:{" "}
                  <span className="tabular-nums text-muted-foreground">{formatAmount(match.open)}</span>
                  {" → "}
                  <span className="font-semibold tabular-nums">{formatAmount(match.open + adding)}</span>
                </>
              ) : (
                <>A new loan, separate from the {formatAmount(match.open)} {match.name} owes</>
              )}
            </p>
            <button
              type="button"
              onClick={() => setSeparate((v) => !v)}
              className="shrink-0 text-[12px] font-medium text-primary active:opacity-50"
            >
              {topUp ? "Keep separate" : "Add to it"}
            </button>
          </div>
        )}

        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
            Amount
          </span>
          <Input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-label="Loan amount"
            className="h-11 rounded-xl pl-[4.5rem] text-base font-semibold tabular-nums"
          />
        </div>
        {/* A top-up keeps the existing loan's due date */}
        {!topUp && (
          <label className="flex items-center gap-2">
            <span className="shrink-0 text-xs font-bold text-muted-foreground">Due back</span>
            <Input
              type="date"
              value={due}
              min={loanDate}
              onChange={(e) => setDue(e.target.value)}
              aria-label="Due date (optional)"
              className="h-10 rounded-xl text-sm"
            />
          </label>
        )}
      </div>

      <p className="mt-auto text-[11px] leading-snug text-muted-foreground">
        Paying back money you borrowed? Mark that loan paid in Loans, then tap Not an expense.
      </p>
      <Button
        className={cn(PRIMARY_BTN, "h-[52px] w-full from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 shadow-[0_8px_22px_-8px_rgba(16,185,129,0.7),inset_0_1px_0_rgba(255,255,255,0.28)]")}
        onClick={handleSave}
        disabled={move.isPending}
      >
        {move.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <HandCoins className="h-4 w-4" />}
        {topUp ? `Add to ${topUp.name}` : "Save as loan"}
      </Button>
    </>
  );
}

// ─── SMS that needs a decision ────────────────────────────────────────────────

function SmsReviewCard({
  sms, onDone, onIgnored, suggestions,
}: {
  sms: SmsMessage;
  suggestions: string[];
  onDone: (direction: Direction) => Promise<void>;
  onIgnored: (message: string, undo: IgnoreUndo) => void;
}) {
  const { data: customCategories = [] } = useCustomCategories();
  const logExpense = useLogSmsAsExpense();
  const logIncome = useLogSmsAsIncome();
  const ignore = useIgnoreSms();
  const busy = logExpense.isPending || logIncome.isPending || ignore.isPending;

  const isForeign = sms.currency !== "BDT";
  const isCredit = sms.direction === "credit";
  const [mode, setMode] = useState<"expense" | "income">(isCredit ? "income" : "expense");
  const [amount, setAmount] = useState(!isForeign && sms.amount ? String(sms.amount + (sms.direction === "debit" ? sms.fee : 0)) : "");
  const [category, setCategory] = useState("other:uncategorized");
  const [source, setSource] = useState<string>("Other");
  const [picking, setPicking] = useState(false);
  const [showSms, setShowSms] = useState(false);
  const date = (() => { try { return format(parseISO(sms.txn_at), "yyyy-MM-dd"); } catch { return format(new Date(), "yyyy-MM-dd"); } })();
  const who = sms.merchant ?? providerLabel(sms.provider);
  const headline = isCredit ? "Money in" : isForeign ? "Foreign-currency charge" : "Couldn't read this one";
  const accent = isCredit ? EMERALD : AMBER;

  const handleSave = async () => {
    const value = Number.parseFloat(amount.replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0) { toast.error("Enter the amount"); return; }
    try {
      if (mode === "expense") await logExpense.mutateAsync({ sms, amount: value, category, date });
      else await logIncome.mutateAsync({ sms, amount: value, source, date });
      toast.success(mode === "expense" ? "Logged as expense" : "Logged as income");
      await onDone(KEEP);
    } catch {
      toast.error("Couldn't save");
    }
  };

  const handleIgnore = async (alwaysIgnore: boolean) => {
    try {
      const undo = await ignore.mutateAsync({ sms, alwaysIgnore });
      onIgnored(alwaysIgnore ? `${who} will be ignored from now on` : "Ignored", undo ?? {});
      await onDone(DISCARD);
    } catch {
      toast.error("Couldn't ignore it");
    }
  };

  if (picking) {
    return (
      <CardFace accent={accent}>
        <CategoryPickerPanel
          value={category}
          onChange={setCategory}
          customCategories={customCategories}
          onClose={() => setPicking(false)}
        />
      </CardFace>
    );
  }

  // The original message gets the whole card face instead of unfolding inside it (cards don't scroll)
  if (showSms) {
    return (
      <CardFace accent={accent}>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSms(false)}
            aria-label="Back"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.07] text-muted-foreground hover:text-foreground active:scale-90"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
          </button>
          <p className="text-[17px] font-semibold tracking-[-0.01em]">The SMS</p>
          <span className="ml-auto text-[13px] text-muted-foreground">{whenLabel(sms.txn_at)}</span>
        </div>
        <p className="line-clamp-[14] whitespace-pre-wrap rounded-2xl border border-foreground/10 bg-foreground/[0.05] p-3 font-mono text-[12px] leading-relaxed">
          {sms.raw_text}
        </p>
      </CardFace>
    );
  }

  return (
    <CardFace accent={accent}>
      <CardHeader chip={headline} chipColor={accent} when={whenLabel(sms.txn_at)} />

      <div className="space-y-0.5">
        {sms.amount !== null && (
          <p className="text-3xl font-black tabular-nums tracking-tight">
            {sms.currency} {sms.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}
          </p>
        )}
        <div className="flex items-baseline gap-2">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">
            {isCredit ? "from " : ""}{who} · {providerLabel(sms.provider)}
          </p>
          <button onClick={() => setShowSms(true)} className="shrink-0 text-[12px] font-medium text-primary active:opacity-50">
            Show SMS
          </button>
        </div>
      </div>

      <div className="mt-auto space-y-2">
        <div className="flex gap-1 rounded-full border border-foreground/10 bg-foreground/[0.05] p-1 backdrop-blur-xl">
          {(["expense", "income"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={cn(
                "flex-1 rounded-full py-1.5 text-xs font-bold uppercase tracking-wider transition-all",
                mode === m ? "bg-card/90 text-foreground shadow-[0_2px_8px_-2px_rgba(0,0,0,0.25),inset_0_1px_0_hsl(0_0%_100%/0.3)]" : "text-muted-foreground",
              )}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Stacked, not side by side — the category picker needs the card's full width */}
        <div className="space-y-2">
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">
              BDT
            </span>
            <Input
              inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
              placeholder="0" aria-label="Amount (BDT)"
              className="h-10 rounded-xl pl-12 text-base font-semibold tabular-nums"
            />
          </div>
          {mode === "expense" ? (
            <CategoryField
              value={category}
              onChange={setCategory}
              customCategories={customCategories}
              onBrowse={() => setPicking(true)}
              suggestions={suggestions}
              railAtRest={false}
            />
          ) : (
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger aria-label="Income source" className="h-12 rounded-[18px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {INCOME_SOURCES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
        {isForeign && (
          <p className="truncate text-[11px] leading-4 text-muted-foreground">
            Charged in {sms.currency}. Enter the BDT amount from your statement.
          </p>
        )}
      </div>

      <div>
        <Button className={cn(PRIMARY_BTN, "h-[52px] w-full")} onClick={handleSave} disabled={busy}>
          {(logExpense.isPending || logIncome.isPending) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Save {mode}
        </Button>
        <div className="mt-1 flex items-center">
          <button className={DANGER_LINK} onClick={() => handleIgnore(false)} disabled={busy}>
            Ignore
          </button>
          {sms.merchant_key && (
            <>
              <span aria-hidden className="h-4 w-px shrink-0 bg-foreground/15" />
              <button
                className={cn(QUIET_LINK, "truncate px-1 text-[12px]")}
                onClick={() => handleIgnore(true)}
                disabled={busy}
                aria-label={`Always ignore ${isCredit ? "money from" : "payments to"} ${who}`}
              >
                Always ignore
              </button>
            </>
          )}
        </div>
      </div>
    </CardFace>
  );
}

// ─── Paste a missed SMS ───────────────────────────────────────────────────────

export function PasteSms({ defaultOpen = false, bare = false, pill = false }: {
  defaultOpen?: boolean;
  bare?: boolean;
  /** Closed state as a glass pill button instead of a text link under a rule */
  pill?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [text, setText] = useState("");
  const ingest = useIngestSms();

  const handleImport = async () => {
    if (!text.trim()) return;
    try {
      const result = await ingest.mutateAsync(text);
      const msg = result.message.replace(/^NoSkip:\s*/, "");
      if (result.status === "skipped" || result.status === "duplicate") toast.info(msg);
      else toast.success(msg);
      setText("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't import that SMS");
    }
  };

  if (!open && pill) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="ios-press mx-auto flex h-11 items-center gap-2 rounded-full border border-foreground/10 bg-foreground/[0.06] px-5 text-[14px] font-medium text-foreground backdrop-blur-xl hover:bg-foreground/[0.1]"
        style={{ boxShadow: GLASS_EDGE, fontFamily: IOS_FONT }}
      >
        <ClipboardPaste className="h-4 w-4 text-muted-foreground" /> Missed an SMS? Paste it
      </button>
    );
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className={cn("flex w-full items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors",
          !bare && "border-t border-border/40 pt-3")}
      >
        <ClipboardPaste className="h-3.5 w-3.5" /> Missed an SMS? Paste it
      </button>
    );
  }

  return (
    <div className={cn("space-y-2", !bare && "border-t border-border/40 pt-3")}>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste a bKash, Nagad or card SMS…"
        rows={3}
        className="resize-none text-xs font-mono"
      />
      <Button size="sm" className="w-full rounded-xl" onClick={handleImport} disabled={ingest.isPending || !text.trim()}>
        {ingest.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ClipboardPaste className="h-3.5 w-3.5" />}
        Import SMS
      </Button>
    </div>
  );
}
