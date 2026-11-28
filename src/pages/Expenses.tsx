import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import {
  format, startOfMonth, endOfMonth, addMonths, subMonths,
  setDate, isBefore, isAfter, parseISO,
} from "date-fns";
import { AppLayout } from "@/components/AppLayout";
import { MonthPicker } from "@/components/expenses/MonthPicker";
import { AddExpenseDialog } from "@/components/expenses/AddExpenseDialog";
import { AddIncomeDialog } from "@/components/expenses/AddIncomeDialog";
import { EditExpenseDialog } from "@/components/expenses/EditExpenseDialog";
import { EditIncomeDialog } from "@/components/expenses/EditIncomeDialog";
import { EditLoanDialog } from "@/components/expenses/EditLoanDialog";
import { ExpenseList } from "@/components/expenses/ExpenseList";
import { LoanList } from "@/components/expenses/LoanList";
import type { Expense } from "@/hooks/useExpenses";
import type { Income } from "@/hooks/useIncomes";
import type { Loan } from "@/hooks/useLoans";
import { ExpenseSummaryCards } from "@/components/expenses/ExpenseSummaryCards";
import { ExpenseCharts } from "@/components/expenses/ExpenseCharts";
import { BudgetManager } from "@/components/expenses/BudgetManager";
import { MonthCalendarView } from "@/components/expenses/MonthCalendarView";
import { MedievalQuote } from "@/components/expenses/MedievalQuote";
import { DayDetailView } from "@/components/expenses/DayDetailView";
import { useExpenses, usePrevMonthExpenses, useBudgets } from "@/hooks/useExpenses";
import { useIncomes, usePrevMonthIncomes } from "@/hooks/useIncomes";
import { useLoans } from "@/hooks/useLoans";
import { IncomeList } from "@/components/expenses/IncomeList";
import { Skeleton } from "@/components/ui/skeleton";
import { LoanOverviewWidget } from "@/components/expenses/LoanOverviewWidget";
import {
  List, CalendarDays, LayoutGrid, ChevronLeft, ChevronRight,
  HandCoins, X, Plus, SlidersHorizontal,
} from "lucide-react";
import { LiquidBackdrop } from "@/components/glass/LiquidBackdrop";
import { LiquidTabs } from "@/components/glass/LiquidTabs";
import { usePointerLight } from "@/components/glass/usePointerLight";
import { CycleHero } from "@/components/expenses/CycleHero";
import { SmsInboxButton } from "@/components/expenses/SmsInboxButton";
import { cn } from "@/lib/utils";
import { loadCycleConfig, CYCLE_CHANGE_EVENT } from "@/components/expenses/BudgetManager";
import { SavingsTracker } from "@/components/expenses/SavingsTracker";
import { useSavings } from "@/hooks/useSavings";
import { useCurrency } from "@/hooks/useCurrency";

// ── Semantic meaning-carriers — never theme colors ───────────────────────────
const S = {
  emerald: "#10b981",
  rose: "#f43f5e",
  amber: "#f59e0b",
  violet: "#8b5cf6",
} as const;

type Tab = "transactions" | "calendar" | "overview" | "loans";

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "transactions", label: "Transactions", icon: List },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "loans", label: "Loans", icon: HandCoins },
];

type CycleType = "calendar" | "payday";
interface CycleConfig { type: CycleType; payday: number }
interface CycleRange { start: Date; end: Date }

function getCycleRangeForOffset(config: CycleConfig, offset: number): CycleRange {
  if (config.type === "calendar") {
    const ref = addMonths(new Date(), offset);
    return { start: startOfMonth(ref), end: endOfMonth(ref) };
  }
  const day = config.payday;
  const today = new Date();
  let currentStart: Date;
  if (today.getDate() >= day) {
    currentStart = setDate(new Date(today.getFullYear(), today.getMonth(), day), day);
  } else {
    const prev = subMonths(today, 1);
    currentStart = setDate(new Date(prev.getFullYear(), prev.getMonth(), day), day);
  }
  const targetStart = addMonths(currentStart, offset);
  const targetEnd = new Date(addMonths(targetStart, 1).getTime() - 86_400_000);
  return { start: targetStart, end: targetEnd };
}

export default function Expenses() {
  const [month, setMonth] = useState(new Date());
  const [activeTab, setActiveTab] = useState<Tab>("transactions");
  const [addDialogDate, setAddDialogDate] = useState<string | undefined>();
  const [addIncomeDialogDate, setAddIncomeDialogDate] = useState<string | undefined>();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [txDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [budgetDialogOpen, setBudgetDialogOpen] = useState(false);
  const [savingsModalOpen, setSavingsModalOpen] = useState(false);
  const [cycleOffset, setCycleOffset] = useState(0);
  const [cycleConfig, setCycleConfig] = useState<CycleConfig>(loadCycleConfig);
  // add this line alongside your other hooks, near the top of the Expenses() function
  const { formatAmount } = useCurrency();

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<CycleConfig>).detail;
      setCycleConfig(detail ?? loadCycleConfig());
    };
    window.addEventListener(CYCLE_CHANGE_EVENT, handler);
    return () => window.removeEventListener(CYCLE_CHANGE_EVENT, handler);
  }, []);

  useEffect(() => { setCycleOffset(0); }, [cycleConfig.type]);

  useEffect(() => {
    if (!savingsModalOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setSavingsModalOpen(false); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [savingsModalOpen]);

  const { data: expenses, isLoading } = useExpenses(month);
  const { data: prevExpenses } = usePrevMonthExpenses(month);
  const { data: budgets } = useBudgets(month);
  const { data: incomes } = useIncomes(month);
  const { data: prevIncomes } = usePrevMonthIncomes(month);
  const { data: loans } = useLoans();

  const allExpenses = expenses || [];
  const allPrev = prevExpenses || [];
  const allBudgets = budgets || [];
  const allIncomes = incomes || [];
  const allPrevIncomes = prevIncomes || [];
  const allLoans = loans || [];

  const cycleRange = useMemo(
    () => getCycleRangeForOffset(cycleConfig, cycleOffset),
    [cycleConfig, cycleOffset],
  );

  const cycleMonth1 = useMemo(() => startOfMonth(cycleRange.start), [cycleRange]);
  const cycleMonth2 = useMemo(() => startOfMonth(cycleRange.end), [cycleRange]);

  const { data: cycleM1Expenses } = useExpenses(cycleMonth1);
  const { data: cycleM2Expenses } = useExpenses(cycleMonth2);
  const { data: cycleM1Incomes } = useIncomes(cycleMonth1);
  const { data: cycleM2Incomes } = useIncomes(cycleMonth2);

  const cycleExpenses = useMemo(() => {
    const seen = new Set<string>();
    return [...(cycleM1Expenses || []), ...(cycleM2Expenses || [])].filter(e => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      const d = parseISO(e.date);
      return !isBefore(d, cycleRange.start) && !isAfter(d, cycleRange.end);
    });
  }, [cycleM1Expenses, cycleM2Expenses, cycleRange]);

  const cycleIncomes = useMemo(() => {
    const seen = new Set<string>();
    return [...(cycleM1Incomes || []), ...(cycleM2Incomes || [])].filter(i => {
      if (seen.has(i.id)) return false;
      seen.add(i.id);
      const d = parseISO(i.date);
      return !isBefore(d, cycleRange.start) && !isAfter(d, cycleRange.end);
    });
  }, [cycleM1Incomes, cycleM2Incomes, cycleRange]);

  const { data: allSavings = [] } = useSavings();

  const savedThisCycle = useMemo(() => {
    const key = format(cycleRange.start, "yyyy-MM-dd");
    const entry = allSavings.find(s => s.cycle_start === key);
    return entry?.amount ?? 0;
  }, [allSavings, cycleRange.start]);

  const isCurrentCycle = cycleOffset === 0;
  const activeLoans = allLoans.filter(l => !l.is_paid).length;
  const txExpenses = allExpenses.filter(e => e.date === txDate);
  const txIncomes = allIncomes.filter(i => i.date === txDate);
  const [txType, setTxType] = useState<"expenses" | "income">("expenses");

  const cycleLabel =
    cycleConfig.type === "payday"
      ? `${format(cycleRange.start, "MMM d")} – ${format(cycleRange.end, "MMM d, yyyy")}`
      : format(cycleRange.start, "MMMM yyyy");

  // Total spend this cycle for header context
  const cycleTotal = cycleExpenses.reduce((s, e) => s + e.amount, 0);
  const cycleIncomeTotal = cycleIncomes.reduce((s, i) => s + i.amount, 0);
  const todayTotal = txExpenses.reduce((s, e) => s + e.amount, 0);
  const todayIncomeTotal = txIncomes.reduce((s, i) => s + i.amount, 0);

  // The overall budget for the cycle's month fills the hero's tank
  const { data: cycleBudgets = [] } = useBudgets(cycleMonth1);
  const overallBudget = cycleBudgets.find((b) => b.category === "Overall")?.amount ?? null;

  const pageRef = useRef<HTMLDivElement>(null);
  usePointerLight(pageRef);

  // Scroll edge: once the tab bar is pinned, rows dissolve as they pass under it
  const tabsSentinel = useRef<HTMLDivElement>(null);
  const [tabsStuck, setTabsStuck] = useState(false);
  useEffect(() => {
    const el = tabsSentinel.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setTabsStuck(!e.isIntersecting && e.boundingClientRect.top < 100), {
      rootMargin: "-76px 0px 0px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [isLoading]);

  const handleDayClick = (date: string) => setSelectedDay(date);
  const handleAddFromDay = (date: string) => setAddDialogDate(date);
  const handleAddIncomeFromDay = (date: string) => setAddIncomeDialogDate(date);
  const switchTab = (tab: Tab) => { setActiveTab(tab); setSelectedDay(null); };
  const handleEditExpense = (expense: Expense) => setEditingExpense(expense);
  const handleEditIncome = (income: Income) => setEditingIncome(income);
  const handleEditLoan = (loan: Loan) => setEditingLoan(loan);

  // ── Loading skeleton ──────────────────────────────────────────────────────
  if (isLoading) return (
    <AppLayout>
      <div className="space-y-5 pb-28 sm:pb-8">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-2.5 w-14 rounded-full" />
            <Skeleton className="h-8 w-32 rounded-2xl" />
          </div>
          <Skeleton className="h-9 w-28 rounded-2xl" />
        </div>
        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-10 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
        <Skeleton className="h-40 rounded-2xl" />
      </div>
      <style>{`@keyframes expIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </AppLayout>
  );

  return (
    <AppLayout backdrop={<LiquidBackdrop mood="#38bdf8" />}>
      <style>{`
        @keyframes expIn {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fabIn {
          from { opacity: 0; transform: scale(0.75) translateY(10px); }
          to   { opacity: 1; transform: scale(1)    translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes sheetUp {
          from { opacity: 0; transform: translateY(28px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)    scale(1); }
        }
        @keyframes urgentPulse {
          0%,100% { opacity: 1; }
          50%      { opacity: 0.45; }
        }
        @keyframes fabPulse {
          0%,100% { box-shadow: 0 0 0 0 hsl(var(--primary) / 0.4); }
          60%     { box-shadow: 0 0 0 12px hsl(var(--primary) / 0); }
        }
        html, body { overflow-x: hidden; max-width: 100vw; }
      `}</style>

      <div
        ref={pageRef}
        className="lg-page w-full space-y-4 overflow-x-clip pb-32 sm:space-y-5 sm:pb-24"
        style={{ animation: "expIn 0.3s ease both" }}
      >

        {/* ══ HEADER ════════════════════════════════════════════════════════ */}
        <header className="flex items-end justify-between gap-3 pt-1">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground sm:text-[12px]">
              {format(new Date(), "EEEE, d MMMM")}
            </p>
            <h1 className="mt-1 bg-gradient-to-br from-foreground via-foreground to-foreground/45 bg-clip-text pb-1 text-[clamp(32px,8vw,48px)] font-semibold leading-none tracking-[-0.045em] text-transparent">
              Expenses
            </h1>
          </div>

          {/* One glass toolbar: budget, SMS inbox, income */}
          <div className="lg flex h-12 shrink-0 items-center gap-0.5 rounded-full p-1">
            <BudgetManager
              part="dialog"
              budgets={allBudgets}
              expenses={cycleExpenses}
              month={month}
              open={budgetDialogOpen}
              onOpenChange={setBudgetDialogOpen}
              trigger={<ToolbarButton icon={SlidersHorizontal} label="Budget" />}
            />
            <span aria-hidden className="h-5 w-px bg-foreground/10" />
            <SmsInboxButton bare />
            <span aria-hidden className="h-5 w-px bg-foreground/10" />
            <AddIncomeDialog
              defaultDate={activeTab === "transactions" ? addIncomeDialogDate : undefined}
              onDateUsed={() => setAddIncomeDialogDate(undefined)}
              trigger={<ToolbarButton icon={Plus} label="Income" tone={S.emerald} />}
            />
          </div>
        </header>

        {/* ══ CYCLE HERO, with the day's quote to its left on wide screens ══ */}
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="order-2 lg:order-1" style={{ animation: "expIn 0.36s ease both", animationDelay: "60ms" }}>
            <MedievalQuote className="h-full" />
          </div>
          <div className="order-1 min-w-0 lg:order-2">
            <CycleHero
              spent={cycleTotal}
              budget={overallBudget}
              start={cycleRange.start}
              end={cycleRange.end}
              isCurrent={isCurrentCycle}
              todaySpent={todayTotal}
              cycleIncome={cycleIncomeTotal}
              onSetBudget={() => setBudgetDialogOpen(true)}
            />
          </div>
        </div>

        {/* ══ TABS: liquid glass, pinned under the navbar while scrolling ════ */}
        <div ref={tabsSentinel} aria-hidden className="h-0" />
        <div className="sticky top-[76px] z-30" style={{ animation: "expIn 0.36s ease both", animationDelay: "90ms" }}>
          <div className="lg-edge" data-on={tabsStuck ? "" : undefined} />
          <LiquidTabs
            ariaLabel="Expenses sections"
            size="lg"
            iconOnlyOnMobile
            value={activeTab}
            onChange={switchTab}
            options={TABS.map(({ id, label, icon }) => ({
              value: id,
              label,
              icon,
              extra: id === "loans" && activeLoans > 0 ? (
                <span
                  className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums text-white"
                  style={{ background: S.rose, boxShadow: `0 2px 8px ${S.rose}66` }}
                >
                  {activeLoans > 9 ? "9+" : activeLoans}
                </span>
              ) : undefined,
            }))}
          />
        </div>

        {/* ══ TAB: TRANSACTIONS ═════════════════════════════════════════════ */}
        {activeTab === "transactions" && (
          <div className="space-y-3" style={{ animation: "expIn 0.28s ease both" }}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 px-1">
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Today</p>
                <p className="text-[20px] font-semibold tracking-[-0.02em]">
                  {format(new Date(txDate + "T12:00:00"), "EEEE d MMM")}
                </p>
              </div>
              <LiquidTabs<"expenses" | "income">
                ariaLabel="Spent or earned"
                className="w-full sm:w-[340px]"
                value={txType}
                onChange={setTxType}
                options={[
                  {
                    value: "expenses",
                    label: "Spent",
                    extra: <span className="tabular-nums text-[12px] opacity-70">{formatAmount(todayTotal)}</span>,
                  },
                  {
                    value: "income",
                    label: "Earned",
                    extra: <span className="tabular-nums text-[12px] opacity-70">{formatAmount(todayIncomeTotal)}</span>,
                  },
                ]}
              />
            </div>

            {txType === "expenses" && (
              txExpenses.length > 0 ? (
                <ExpenseList expenses={txExpenses} />
              ) : (
                <EmptyState
                  icon="🧾"
                  title="Nothing logged today"
                  // Dark psych: implies something is missing / incomplete
                  sub={`Every untracked expense is a blind spot. Log for ${format(new Date(txDate + "T12:00:00"), "MMM d")}.`}
                  accent={S.rose}
                />
              )
            )}

            {txType === "income" && (
              txIncomes.length > 0 ? (
                <IncomeList incomes={txIncomes} />
              ) : (
                <EmptyState
                  icon="💰"
                  title="No income logged today"
                  sub="Tap Income in the header to record it — don't leave gaps in your cycle."
                  accent={S.emerald}
                />
              )
            )}
          </div>
        )}

        {/* ══ TAB: CALENDAR ════════════════════════════════════════════════ */}
        {activeTab === "calendar" && !selectedDay && (
          <div style={{ animation: "expIn 0.28s ease both" }}>
            <MonthCalendarView
              expenses={allExpenses}
              incomes={allIncomes}
              month={month}
              onMonthChange={setMonth}
              onDayClick={handleDayClick}
            />
          </div>
        )}

        {activeTab === "calendar" && selectedDay && (
          <div style={{ animation: "expIn 0.28s ease both" }}>
            {/* Premium back breadcrumb */}
            <div className="flex items-center gap-3 mb-4">
              <button
                onClick={() => setSelectedDay(null)}
                className="lg-chip lg-press flex h-9 items-center gap-1 rounded-full pl-2 pr-3.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <ChevronLeft size={14} />
                Calendar
              </button>
              <p
                style={{
                  fontSize: 14, fontWeight: 800,
                  color: "hsl(var(--foreground))",
                  letterSpacing: "-0.02em",
                }}
              >
                {format(new Date(selectedDay + "T12:00:00"), "EEEE, MMMM d")}
              </p>
            </div>
            <DayDetailView
              date={selectedDay}
              expenses={allExpenses}
              incomes={allIncomes}
              onBack={() => setSelectedDay(null)}
              onAddExpense={handleAddFromDay}
              onAddIncome={handleAddIncomeFromDay}
              onEditExpense={handleEditExpense}
              onEditIncome={handleEditIncome}
            />
          </div>
        )}

        {/* ══ TAB: OVERVIEW ════════════════════════════════════════════════ */}
        {activeTab === "overview" && (
          <div className="space-y-4" style={{ animation: "expIn 0.28s ease both" }}>

            {/* ── Cycle navigator: a glass capsule ─────────────────────────── */}
            <div className="lg-card flex items-center gap-2 rounded-full p-1.5">
              <button
                onClick={() => setCycleOffset(o => o - 1)}
                className="lg-chip lg-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
                aria-label="Previous cycle"
              >
                <ChevronLeft size={17} />
              </button>

              <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {cycleConfig.type === "payday" && (
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: S.violet, background: `${S.violet}1f` }}>
                      Payday
                    </span>
                  )}
                  <span className="truncate text-[14px] font-semibold tracking-[-0.01em]">{cycleLabel}</span>
                  {!isCurrentCycle && (
                    <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: S.amber, background: `${S.amber}1f` }}>
                      History
                    </span>
                  )}
                </div>
                {!isCurrentCycle && (
                  <button onClick={() => setCycleOffset(0)} className="text-[11px] font-medium leading-none text-primary hover:underline">
                    Back to this cycle
                  </button>
                )}
              </div>

              <button
                onClick={() => setCycleOffset(o => o + 1)}
                disabled={isCurrentCycle}
                className="lg-chip lg-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-25"
                aria-label="Next cycle"
              >
                <ChevronRight size={17} />
              </button>
            </div>

            <ExpenseSummaryCards
              expenses={cycleExpenses}
              prevExpenses={allPrev}
              budgets={allBudgets}
              incomes={cycleIncomes}
              prevIncomes={allPrevIncomes}
              savedThisCycle={savedThisCycle}
              onBudgetClick={() => setBudgetDialogOpen(true)}
              onSavingsClick={() => setSavingsModalOpen(true)}
            />

            {allLoans.some(l => !l.is_paid) && (
              <LoanOverviewWidget loans={allLoans} onGoToLoans={() => switchTab("loans")} />
            )}

            {allBudgets.filter(b => b.category !== "Overall").length > 0 && (
              <BudgetManager part="bars" budgets={allBudgets} expenses={cycleExpenses} month={month} />
            )}

            <ExpenseCharts expenses={cycleExpenses} month={cycleMonth1} />
          </div>
        )}

        {/* ══ TAB: LOANS ═══════════════════════════════════════════════════ */}
        {activeTab === "loans" && (
          <div style={{ animation: "expIn 0.28s ease both" }}>
            {/* The balance hero inside LoanList carries the totals and the New button */}
            <LoanList loans={allLoans} onEdit={handleEditLoan} />
          </div>
        )}
      </div>

      {/* ══ SAVINGS MODAL ════════════════════════════════════════════════════ */}
      {savingsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          style={{ animation: "fadeIn 0.18s ease both" }}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0"
            style={{ background: "hsl(var(--background) / 0.6)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)" }}
            onClick={() => setSavingsModalOpen(false)}
          />

          {/* Sheet */}
          <div
            className="lg relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] sm:max-w-lg sm:rounded-[28px]"
            style={{ animation: "sheetUp 0.22s cubic-bezier(0.34,1.56,0.64,1) both" }}
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div
                className="sm:hidden rounded-full"
                style={{ width: 36, height: 4, background: "hsl(var(--muted-foreground) / 0.3)" }}
              />
            </div>

            {/* Modal header */}
            <div
              className="sticky top-0 z-10 flex items-center justify-between px-5 pt-3 pb-3"
              style={{
                background: "hsl(var(--card) / 0.6)",
                backdropFilter: "blur(16px)",
                WebkitBackdropFilter: "blur(16px)",
                borderBottom: "1px solid hsl(var(--foreground) / 0.06)",
              }}
            >
              <div className="flex items-center gap-2">
                <span style={{ fontSize: 16 }}>💰</span>
                <p
                  style={{
                    fontSize: 12, fontWeight: 900,
                    letterSpacing: "0.12em", textTransform: "uppercase",
                    color: "hsl(var(--foreground))",
                  }}
                >
                  Savings Tracker
                </p>
              </div>
              <button
                onClick={() => setSavingsModalOpen(false)}
                className="flex items-center justify-center rounded-xl transition-colors active:scale-90"
                style={{
                  width: 30, height: 30,
                  background: "hsl(var(--muted))",
                  border: "1px solid hsl(var(--border)/0.4)",
                }}
                aria-label="Close"
              >
                <X size={13} style={{ color: "hsl(var(--muted-foreground))" }} />
              </button>
            </div>

            <div className="p-4">
              <SavingsTracker
                cycleExpenses={cycleExpenses}
                cycleIncomes={cycleIncomes}
                cycleStart={cycleRange.start}
                cycleEnd={cycleRange.end}
              />
            </div>
          </div>
        </div>
      )}

      {/* ══ DESKTOP FAB ══════════════════════════════════════════════════════ */}
      {activeTab === "transactions" && !selectedDay && (
        <div
          className="hidden sm:block fixed bottom-8 right-8 z-40"
          style={{ animation: "fabIn 0.4s cubic-bezier(0.34,1.56,0.64,1) both", animationDelay: "200ms" }}
        >
          {/* Dark psych: pulse if nothing logged yet today */}
          <div className="rounded-full" style={{ animation: txExpenses.length === 0 ? "fabPulse 2.4s ease-in-out infinite" : "none" }}>
            <AddExpenseDialog />
          </div>
        </div>
      )}

      {/* Calendar tab hidden dialogs */}
      {activeTab === "calendar" && selectedDay && (
        <div className="hidden">
          <AddExpenseDialog
            defaultDate={addDialogDate}
            onDateUsed={() => setAddDialogDate(undefined)}
          />
          <AddIncomeDialog
            defaultDate={addIncomeDialogDate}
            onDateUsed={() => setAddIncomeDialogDate(undefined)}
          />
        </div>
      )}

      {activeTab === "calendar" && selectedDay && (
        <>
          <EditExpenseDialog
            expense={editingExpense}
            open={!!editingExpense}
            onOpenChange={open => !open && setEditingExpense(null)}
          />
          <EditIncomeDialog
            income={editingIncome}
            open={!!editingIncome}
            onOpenChange={open => !open && setEditingIncome(null)}
          />
        </>
      )}

      <EditLoanDialog
        loan={editingLoan}
        open={!!editingLoan}
        onOpenChange={open => !open && setEditingLoan(null)}
      />

      {/* Mobile FAB */}
      {activeTab === "transactions" && (
        <div
          className="sm:hidden fixed z-40"
          style={{
            bottom: 96,
            right: 12,
            animation: "fabIn 0.4s cubic-bezier(0.34,1.56,0.64,1) both",
            animationDelay: "200ms",
          }}
        >
          <div className="rounded-full" style={{ animation: txExpenses.length === 0 ? "fabPulse 2.4s ease-in-out infinite" : "none" }}>
            <AddExpenseDialog />
          </div>
        </div>
      )}
    </AppLayout>
  );
}

// ── Empty State component ─────────────────────────────────────────────────────
function EmptyState({
  icon, title, sub, accent,
}: { icon: string; title: string; sub: string; accent: string }) {
  return (
    <div className="lg-card relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-[28px] px-6 py-12 text-center">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-6 -z-10 h-40 w-40 -translate-x-1/2 rounded-full blur-3xl" style={{ background: `${accent}2e` }} />
      {/* A glass bubble with the icon floating in it */}
      <div
        className="relative flex h-16 w-16 items-center justify-center rounded-full text-[30px]"
        style={{
          background: `radial-gradient(circle at 35% 30%, hsl(0 0% 100% / 0.35), ${accent}26 45%, ${accent}12 70%)`,
          boxShadow: `inset 0 1px 1px hsl(0 0% 100% / 0.45), inset 0 -6px 14px ${accent}33, 0 12px 28px -14px ${accent}`,
          animation: "emptyFloat 4s ease-in-out infinite",
        }}
      >
        {icon}
      </div>
      <div className="max-w-xs space-y-1">
        <p className="text-[17px] font-semibold tracking-[-0.02em]">{title}</p>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{sub}</p>
      </div>
      <style>{`
        @keyframes emptyFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @media (prefers-reduced-motion: reduce) { @keyframes emptyFloat { from, to { transform: none; } } }
      `}</style>
    </div>
  );
}

// ── Toolbar button (header glass toolbar) ────────────────────────────────────
// forwardRef: it's used as a Radix DialogTrigger child
const ToolbarButton = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ElementType; label: string; tone?: string }
>(function ToolbarButton({ icon: Icon, label, tone, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      {...props}
      className={cn(
        "lg-press flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors hover:bg-foreground/[0.07]",
        className,
      )}
      style={tone ? { color: tone } : undefined}
    >
      <Icon className="h-4 w-4 shrink-0" strokeWidth={2.25} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
});
