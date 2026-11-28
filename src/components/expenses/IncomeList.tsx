import { useState, useRef } from "react";
import { TrendingUp, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Income, INCOME_SOURCE_COLORS, type IncomeSource } from "@/hooks/useIncomes";
import { useCurrency } from "@/hooks/useCurrency";
import { Button } from "@/components/ui/button";
import { AddIncomeDialog } from "./AddIncomeDialog";
import { hslAlpha } from "@/lib/utils";

// ─── Constants ────────────────────────────────────────────────────────────────

const ACTION_WIDTH = 136;
const SWIPE_THRESH = 40;
const EASE = "cubic-bezier(0.25,1,0.5,1)";
const DURATION = "0.28s";

// ─── Income Icon ──────────────────────────────────────────────────────────────

function IncomeIcon({ source, color }: { source: string; color: string }) {
    return (
        <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            aria-label={source}
            style={{
                background: `radial-gradient(circle at 34% 28%, hsl(0 0% 100% / 0.32), ${hslAlpha(color, 0.3)} 46%, ${hslAlpha(color, 0.12)} 72%)`,
                boxShadow: `inset 0 1px 1px hsl(0 0% 100% / 0.4), inset 0 -5px 10px ${hslAlpha(color, 0.28)}, 0 8px 18px -10px ${color}`,
            }}
        >
            <TrendingUp className="h-[18px] w-[18px]" style={{ color }} strokeWidth={2.25} />
        </div>
    );
}

// ─── Swipe Row ────────────────────────────────────────────────────────────────

interface SwipeRowProps {
    inc: Income;
    color: string;
    formatAmount: (n: number) => string;
    onEdit: () => void;
    openId: string | null;
    setOpenId: (id: string | null) => void;
}

function SwipeRow({ inc, color, formatAmount, onEdit, openId, setOpenId }: SwipeRowProps) {
    const isOpen = openId === inc.id;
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
        // The row is glass, so the Edit button behind it only shows while it's pulled aside
        if (trayRef.current) {
            trayRef.current.style.transition = animated ? `opacity ${DURATION} ${EASE}` : "none";
            trayRef.current.style.opacity = x < 0 ? "1" : "0";
        }
        content.style.transition = t;
        content.style.opacity = String(1 - (Math.abs(x) / ACTION_WIDTH) * 0.78);
    }

    function snapTo(open: boolean) {
        commit(open ? -ACTION_WIDTH : 0, true);
        setOpenId(open ? inc.id : null);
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
        if (axisLocked.current === null)
            axisLocked.current = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
        if (axisLocked.current !== "h") return;
        e.preventDefault();
        if (openId && openId !== inc.id) setOpenId(null);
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
            {/* Action tray — single Edit button opens the unified dialog (edit+delete inside) */}
            <div ref={trayRef} className="absolute inset-y-0 right-0 flex overflow-hidden rounded-r-[22px]" style={{ width: ACTION_WIDTH / 2, opacity: 0 }}>
                <button
                    onPointerDown={(e) => { e.stopPropagation(); snapTo(false); onEdit(); }}
                    className="flex flex-1 flex-col items-center justify-center gap-1.5 bg-violet-500 text-white select-none active:brightness-90 transition-[filter]"
                >
                    <Pencil className="h-4 w-4" />
                    <span className="text-[9px] font-black uppercase tracking-widest">Edit</span>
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
                    <IncomeIcon source={inc.source} color={color} />
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                            <p className="truncate text-[15px] font-semibold leading-snug tracking-[-0.01em]">{inc.source}</p>
                            <span
                                className="shrink-0 text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full"
                                style={{ backgroundColor: hslAlpha(color, 0.09), color }}
                            >
                                Income
                            </span>
                        </div>
                        {inc.note && (
                            <p className="text-xs text-muted-foreground truncate mt-0.5">{inc.note}</p>
                        )}
                    </div>
                    <span className="shrink-0 text-[16px] font-semibold tabular-nums tracking-[-0.01em] transition-opacity sm:group-hover:opacity-0" style={{ color }}>
                        +{formatAmount(inc.amount)}
                    </span>
                </div>

                {/* Desktop hover — single Edit action, delete is inside the dialog */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden sm:flex items-center
          opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0
          transition-all duration-150 pointer-events-none group-hover:pointer-events-auto">
                    <div className="lg-chip flex gap-0.5 rounded-full p-1">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full"
                            onClick={onEdit}
                            aria-label="Edit"
                        >
                            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ─── IncomeList ───────────────────────────────────────────────────────────────

interface IncomeListProps {
    incomes: Income[];
    title?: string;
}

export function IncomeList({ incomes, title }: IncomeListProps) {
    const { formatAmount } = useCurrency();
    const [editingIncome, setEditingIncome] = useState<Income | null>(null);
    const [openRowId, setOpenRowId] = useState<string | null>(null);

    function resolveColor(source: string): string {
        return INCOME_SOURCE_COLORS[source as IncomeSource] ?? "hsl(142, 72%, 45%)";
    }

    if (!incomes.length) return null;

    return (
        <>
            {title && (
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
                    {title}
                </p>
            )}

            <p className="mb-1 select-none pr-2 text-right text-[11px] text-muted-foreground/50 sm:hidden">
                ← swipe to edit
            </p>

            <div className="space-y-2">
                {incomes.map((inc, idx) => (
                    <div
                        key={inc.id}
                        style={{ animation: "rowIn 0.45s cubic-bezier(0.32,0.72,0,1) both", animationDelay: `${idx * 45}ms` }}
                    >
                        <SwipeRow
                            inc={inc}
                            color={resolveColor(inc.source)}
                            formatAmount={formatAmount}
                            onEdit={() => setEditingIncome(inc)}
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

            {/* Unified dialog handles edit + delete */}
            <AddIncomeDialog
                income={editingIncome}
                open={!!editingIncome}
                onOpenChange={(open) => !open && setEditingIncome(null)}
            />
        </>
    );
}