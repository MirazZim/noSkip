import { useState, useRef } from "react";
import { format, parseISO } from "date-fns";
import {
  Trash2, Pencil, Receipt, ShoppingCart, Utensils, Car, Home,
  Zap, Heart, Plane, Monitor, Music, BookOpen, Coffee, Gift, MoreHorizontal,
} from "lucide-react";
import {
  Expense, useDeleteExpense, getCategoryColor, getSubCategoryLabel, getSubCategoryEmoji,
} from "@/hooks/useExpenses";
import { useCustomCategories } from "@/hooks/useCustomCategories";
import { useCurrency } from "@/hooks/useCurrency";
import { openReviewQueue } from "@/hooks/useSmsImport";
import { Button } from "@/components/ui/button";
import { EditExpenseDialog } from "./EditExpenseDialog";
import { toast } from "sonner";
import { hslAlpha } from "@/lib/utils";

interface ExpenseListProps {
  expenses: Expense[];
  title?: string;
}

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  Food: Utensils,
  Groceries: ShoppingCart,
  Transport: Car,
  Housing: Home,
  Utilities: Zap,
  Health: Heart,
  Travel: Plane,
  Entertainment: Music,
  Education: BookOpen,
  Tech: Monitor,
  Coffee: Coffee,
  Gifts: Gift,
  Shopping: ShoppingCart,
  Other: MoreHorizontal,
};

const ACTION_WIDTH = 136;
const SWIPE_THRESH = 40;
const EASE = "cubic-bezier(0.25,1,0.5,1)";
const DURATION = "0.28s";

function CategoryIcon({ category, color }: { category: string; color: string }) {
  const emoji = getSubCategoryEmoji(category);
  const Icon = CATEGORY_ICONS[category] ?? MoreHorizontal;
  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
      style={{
        background: `radial-gradient(circle at 34% 28%, hsl(0 0% 100% / 0.32), ${hslAlpha(color, 0.3)} 46%, ${hslAlpha(color, 0.12)} 72%)`,
        boxShadow: `inset 0 1px 1px hsl(0 0% 100% / 0.4), inset 0 -5px 10px ${hslAlpha(color, 0.28)}, 0 8px 18px -10px ${color}`,
      }}
    >
      {emoji
        ? <span className="text-[20px] leading-none" style={{ filter: "drop-shadow(0 2px 2px hsl(0 0% 0% / 0.25))" }}>{emoji}</span>
        : <Icon className="h-4 w-4" style={{ color }} strokeWidth={2} />
      }
    </div>
  );
}

interface SwipeRowProps {
  exp: Expense;
  color: string;
  formatAmount: (n: number) => string;
  onEdit: () => void;
  onDelete: () => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
}

function SwipeRow({ exp, color, formatAmount, onEdit, onDelete, openId, setOpenId }: SwipeRowProps) {
  const isOpen = openId === exp.id;
  const time = (() => {
    try { return exp.created_at ? format(parseISO(exp.created_at), "h:mm a") : ""; } catch { return ""; }
  })();
  const startX = useRef(0);
  const startY = useRef(0);
  const baseX = useRef(0);
  const curX = useRef(0);
  const dragging = useRef(false);
  const axisLocked = useRef<"h" | "v" | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);

  function commit(x: number, animated: boolean) {
    const row = rowRef.current;
    const content = contentRef.current;
    if (!row || !content) return;
    const t = animated ? `${DURATION} ${EASE}` : "none";
    row.style.transition = t;
    row.style.transform = `translateX(${x}px)`;
    // The row is glass, so the Edit/Delete tray behind it only shows while it's pulled aside
    if (trayRef.current) {
      trayRef.current.style.transition = animated ? `opacity ${DURATION} ${EASE}` : "none";
      trayRef.current.style.opacity = x < 0 ? "1" : "0";
    }
    const pct = Math.abs(x) / ACTION_WIDTH;
    const opacity = 1 - pct * 0.78;
    content.style.transition = t;
    content.style.opacity = String(opacity);
  }

  function snapTo(open: boolean) {
    commit(open ? -ACTION_WIDTH : 0, true);
    setOpenId(open ? exp.id : null);
  }

  function onTouchStart(e: React.TouchEvent) {
    startX.current = e.touches[0].clientX;
    startY.current = e.touches[0].clientY;
    baseX.current = isOpen ? -ACTION_WIDTH : 0;
    curX.current = baseX.current;
    dragging.current = true;
    axisLocked.current = null;
    commit(baseX.current, false);
  }

  function onTouchMove(e: React.TouchEvent) {
    if (!dragging.current) return;
    const dx = e.touches[0].clientX - startX.current;
    const dy = e.touches[0].clientY - startY.current;
    if (axisLocked.current === null) {
      axisLocked.current = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
    }
    if (axisLocked.current !== "h") return;
    e.preventDefault();
    if (openId && openId !== exp.id) setOpenId(null);
    curX.current = Math.max(-ACTION_WIDTH, Math.min(0, baseX.current + dx));
    commit(curX.current, false);
  }

  function onTouchEnd() {
    dragging.current = false;
    if (axisLocked.current !== "h") return;
    const delta = curX.current - baseX.current;
    snapTo(isOpen ? delta < -(SWIPE_THRESH / 2) : curX.current < -SWIPE_THRESH);
  }

  return (
    <div className="relative overflow-hidden rounded-[22px]">
      {/* Action tray */}
      <div ref={trayRef} className="absolute inset-y-0 right-0 flex overflow-hidden rounded-r-[22px]" style={{ width: ACTION_WIDTH, opacity: 0 }}>
        <button
          onPointerDown={(e) => { e.stopPropagation(); snapTo(false); onEdit(); }}
          className="flex flex-1 flex-col items-center justify-center gap-1.5 bg-violet-500 text-white select-none active:brightness-90 transition-[filter]"
        >
          <Pencil className="h-4 w-4" />
          <span className="text-[9px] font-black uppercase tracking-widest">Edit</span>
        </button>
        <button
          onPointerDown={(e) => { e.stopPropagation(); snapTo(false); onDelete(); }}
          className="flex flex-1 flex-col items-center justify-center gap-1.5 bg-rose-500 text-white select-none active:brightness-90 transition-[filter]"
        >
          <Trash2 className="h-4 w-4" />
          <span className="text-[9px] font-black uppercase tracking-widest">Delete</span>
        </button>
      </div>

      {/* Sliding row */}
      <div
        ref={rowRef}
        className="lg-card group relative rounded-[22px] will-change-transform sm:hover:-translate-y-0.5"
        style={{ touchAction: "pan-y" }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClick={() => { if (isOpen) snapTo(false); }}
      >
        <div ref={contentRef} className="flex items-center gap-3 px-3.5 py-3 sm:px-4">
          <CategoryIcon category={exp.category} color={color} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="truncate text-[15px] font-semibold leading-snug tracking-[-0.01em]">{getSubCategoryLabel(exp.category) ?? exp.category}</p>
              {exp.review_status === "pending" ? (
                <button
                  onClick={(e) => { e.stopPropagation(); openReviewQueue(); }}
                  className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400"
                >
                  Confirm
                </button>
              ) : exp.origin === "sms" && (
                <span className="lg-chip shrink-0 rounded-full px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                  SMS
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
              {[time, exp.note].filter(Boolean).join(" · ")}
            </p>
          </div>
          <span className="shrink-0 text-[16px] font-semibold tabular-nums tracking-[-0.01em] transition-opacity sm:group-hover:opacity-0">
            {formatAmount(exp.amount)}
          </span>
        </div>

        {/* Desktop hover actions */}
        <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:flex items-center
          opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0
          transition-all duration-150 pointer-events-none group-hover:pointer-events-auto">
          <div className="lg-chip flex gap-0.5 rounded-full p-1">
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={onEdit} aria-label="Edit">
              <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-rose-500/10" onClick={onDelete} aria-label="Delete">
              <Trash2 className="h-3.5 w-3.5 text-rose-500" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   ExpenseList
═══════════════════════════════════════════════════════════════════════ */
export function ExpenseList({ expenses, title }: ExpenseListProps) {
  const { formatAmount } = useCurrency();
  const deleteExpense = useDeleteExpense();
  const { data: customCategories = [] } = useCustomCategories();
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [openRowId, setOpenRowId] = useState<string | null>(null);

  function resolveColor(category: string): string {
    return getCategoryColor(category, customCategories);
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteExpense.mutateAsync(id);
      toast.success("Expense deleted");
    } catch {
      toast.error("Failed to delete");
    }
  };

  if (!expenses.length) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-border/60 bg-card/30 py-20 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-muted">
          <Receipt className="h-6 w-6 text-muted-foreground" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold tracking-tight">Nothing here yet</p>
          <p className="text-xs text-muted-foreground">Tap + to log your first expense</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {title && (
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
          {title}
        </p>
      )}

      <p className="mb-1 select-none pr-2 text-right text-[11px] text-muted-foreground/50 sm:hidden">
        ← swipe to edit · delete
      </p>

      <div className="space-y-2">
        {expenses.map((exp, idx) => (
          <div
            key={exp.id}
            style={{ animation: "rowIn 0.45s cubic-bezier(0.32,0.72,0,1) both", animationDelay: `${idx * 45}ms` }}
          >
            <SwipeRow
              exp={exp}
              color={resolveColor(exp.category)}
              formatAmount={formatAmount}
              onEdit={() => setEditingExpense(exp)}
              onDelete={() => handleDelete(exp.id)}
              openId={openRowId}
              setOpenId={setOpenRowId}
            />
          </div>
        ))}
      </div>

      <style>{`
        @keyframes rowIn {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <EditExpenseDialog
        expense={editingExpense}
        open={!!editingExpense}
        onOpenChange={(open) => !open && setEditingExpense(null)}
      />
    </>
  );
}