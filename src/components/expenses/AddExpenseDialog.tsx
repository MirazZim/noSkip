import { useState, useEffect } from "react";
import { format, isToday, isYesterday } from "date-fns";
import { CalendarIcon, Plus, Check, ChevronDown, X, Tag, Palette, Loader2, Trash2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useAddExpense, getCategoryColor, EXPENSE_CATEGORIES, parseCategoryValue, buildCategoryValue, getCategoryDisplayLabel } from "@/hooks/useExpenses";
import { useCurrency } from "@/hooks/useCurrency";
import {
  useCustomCategories,
  useCreateCustomCategory,
  useDeleteCustomCategory,
  type CustomCategory,
} from "@/hooks/useCustomCategories";
import { toast } from "sonner";
// Constants only from here; CategoryPickerPanel imports CreateCategoryPanel back, which is fine at render time
import { IOS_FONT, UNCATEGORIZED } from "@/components/expenses/CategoryPickerPanel";
import { describeCategory, searchCategories } from "@/lib/categorySearch";

// ─── Palette ──────────────────────────────────────────────────────────────────

const PALETTE = [
  "#ef4444", "#f97316", "#eab308", "#22c55e",
  "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899",
  "#14b8a6", "#a16207", "#64748b", "#d946ef",
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Format a numeric string with thousand-separator commas, preserving a trailing decimal point/zeros. */
function formatWithCommas(raw: string): string {
  if (!raw) return "";
  const [intPart, decPart] = raw.split(".");
  const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart !== undefined ? `${formatted}.${decPart}` : formatted;
}

// ─── Create Category Panel ────────────────────────────────────────────────────

interface CreateCategoryPanelProps {
  onCreated: (cat: CustomCategory) => void;
  onCancel: () => void;
  existingNames: string[];
}

export function CreateCategoryPanel({ onCreated, onCancel, existingNames }: CreateCategoryPanelProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(PALETTE[5]);
  const [error, setError] = useState("");

  const createCategory = useCreateCustomCategory();

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) { setError("Name is required"); return; }
    if (trimmed.length > 24) { setError("Max 24 characters"); return; }
    if (existingNames.map((n) => n.toLowerCase()).includes(trimmed.toLowerCase())) {
      setError("Category already exists");
      return;
    }

    try {
      const newCat = await createCategory.mutateAsync({ name: trimmed, color });
      onCreated(newCat);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create category";
      setError(message);
    }
  };

  return (
    <div className="flex flex-col gap-4 pt-1">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors duration-300"
            style={{ backgroundColor: `${color}20` }}
          >
            <Tag className="h-3.5 w-3.5 transition-colors duration-300" style={{ color }} />
          </div>
          <span className="text-sm font-semibold text-foreground">New Category</span>
        </div>
        <button
          onClick={onCancel}
          className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-muted transition-colors"
          aria-label="Cancel"
        >
          <X className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </div>

      {/* Name */}
      <div className="space-y-1.5">
        <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Label
        </label>
        <div className="relative">
          <Input
            autoFocus
            value={name}
            onChange={(e) => { setName(e.target.value); setError(""); }}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            placeholder="e.g. Smoking, Gym, Coffee…"
            maxLength={24}
            className="h-10 rounded-xl border-border/60 pr-10 text-sm"
            // Prevent iOS zoom on focus
            style={{ fontSize: "16px" }}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground/50 tabular-nums select-none">
            {name.length}/24
          </span>
        </div>
        {error && <p className="text-[11px] text-destructive">{error}</p>}
      </div>

      {/* Color */}
      <div className="space-y-2">
        <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
          <Palette className="h-3 w-3" /> Color
        </label>
        <div className="grid grid-cols-6 gap-2">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className="h-8 w-full rounded-lg transition-transform duration-150 hover:scale-110 active:scale-95 flex items-center justify-center"
              style={{ backgroundColor: c }}
              aria-label={c}
            >
              {c === color && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
            </button>
          ))}
        </div>
      </div>

      {/* Preview */}
      <div
        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition-colors duration-300"
        style={{ backgroundColor: `${color}12` }}
      >
        <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-sm font-medium" style={{ color }}>
          {name.trim() || "Your category"}
        </span>
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1 h-9 rounded-xl border-border/60 text-xs"
          onClick={onCancel}
          disabled={createCategory.isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          className="flex-1 h-9 rounded-xl text-xs font-semibold text-white"
          style={{ backgroundColor: color }}
          onClick={handleCreate}
          disabled={createCategory.isPending}
        >
          {createCategory.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            "Create"
          )}
        </Button>
      </div>
    </div>
  );
}

// ─── Category Selector ────────────────────────────────────────────────────────

interface CategorySelectorProps {
  value: string;
  onChange: (val: string) => void;
  customCategories: CustomCategory[];
  allNames: string[];
  onCategoryCreated: (cat: CustomCategory) => void;
}

export function CategorySelector({
  value,
  onChange,
  customCategories,
  allNames,
  onCategoryCreated,
}: CategorySelectorProps) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [expandedParentId, setExpandedParentId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const deleteCategory = useDeleteCustomCategory();

  const selectedColor = value ? getCategoryColor(value, customCategories) : null;
  const matches = searchCategories(query, customCategories);
  const searching = query.trim().length > 0;

  useEffect(() => {
    const { parentId } = parseCategoryValue(value);
    setExpandedParentId(parentId || null);
  }, [value]);

  // A fresh search every time the picker opens
  useEffect(() => { if (!open) setQuery(""); }, [open]);
  useEffect(() => { setActiveIdx(0); }, [query]);

  const pick = (val: string) => {
    onChange(val);
    setOpen(false);
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (matches.length) setActiveIdx((i) => (i + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === "Enter") {
      e.preventDefault(); // never submit the surrounding expense form
      if (matches[activeIdx]) pick(matches[activeIdx].value);
    } else if (e.key === "Escape" && query) {
      e.preventDefault();
      e.stopPropagation(); // clear the search, don't close the dialog
      setQuery("");
    }
  };

  const handleCreated = (cat: CustomCategory) => {
    onCategoryCreated(cat);
    onChange(cat.name);
    setCreating(false);
    setOpen(false);
  };

  const handleDelete = async (e: React.MouseEvent, cat: CustomCategory) => {
    e.stopPropagation();
    try {
      await deleteCategory.mutateAsync(cat.id);
      if (value === cat.name) onChange("");
      toast.success(`"${cat.name}" removed`);
    } catch {
      toast.error("Failed to delete category");
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => { if (open) { setOpen(false); setCreating(false); } else { setOpen(true); } }}
        className={cn(
          "w-full h-11 flex items-center justify-between gap-2 px-3.5 rounded-xl border text-sm transition-all duration-200",
          open
            ? "border-primary/50 ring-2 ring-primary/10"
            : "border-border/60 hover:border-border"
        )}
        style={selectedColor ? { borderColor: `${selectedColor}50` } : {}}
      >
        {value ? (
          <span className="flex min-w-0 items-center gap-2.5 font-medium">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: selectedColor ?? undefined }}
            />
            <span className="truncate">{getCategoryDisplayLabel(value)}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">Choose a category</span>
        )}
        <ChevronDown
          className={cn(
            "h-4 w-4 text-muted-foreground transition-transform duration-200 shrink-0",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div
          className="rounded-2xl border border-border/60 p-2"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
        >
          {!creating && (
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                // Desktop: type straight away. Touch: don't throw the keyboard up just for opening.
                autoFocus={typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onSearchKey}
                placeholder="Search categories…"
                aria-label="Search categories"
                role="combobox"
                aria-expanded={searching}
                aria-controls="category-search-results"
                aria-activedescendant={searching && matches[activeIdx] ? `category-opt-${activeIdx}` : undefined}
                enterKeyHint="done"
                className="h-11 rounded-xl border-transparent bg-foreground/[0.06] pl-9 pr-9 placeholder:text-muted-foreground/70 focus-visible:border-primary/40 focus-visible:ring-0 focus-visible:ring-offset-0"
                // Prevent iOS zoom on focus
                style={{ fontSize: "16px" }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full hover:bg-muted"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              )}
            </div>
          )}

          {creating ? (
            <CreateCategoryPanel
              onCreated={handleCreated}
              onCancel={() => setCreating(false)}
              existingNames={allNames}
            />
          ) : searching ? (
            <div id="category-search-results" role="listbox" aria-label="Matching categories" className="flex flex-col gap-0.5">
              {matches.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-3 py-4 text-center">
                  <p className="text-sm text-muted-foreground">No category matches “{query.trim()}”.</p>
                  <button
                    type="button"
                    onClick={() => setCreating(true)}
                    className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10 transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" /> Create a custom category
                  </button>
                </div>
              ) : (
                matches.map((m, i) => {
                  const isSelected = value === m.value;
                  return (
                    <button
                      key={m.value}
                      id={`category-opt-${i}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => pick(m.value)}
                      onMouseEnter={() => setActiveIdx(i)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors",
                        i === activeIdx ? "bg-muted" : "hover:bg-muted",
                        isSelected && "font-semibold",
                      )}
                      style={isSelected ? { color: m.color } : {}}
                    >
                      {m.emoji ? (
                        <span className="w-6 text-center text-lg leading-none">{m.emoji}</span>
                      ) : (
                        <span className="flex w-6 justify-center">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{m.label}</span>
                        <span className="block truncate text-[11px] font-normal text-muted-foreground">
                          {m.parent || "Custom"}
                        </span>
                      </span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          ) : expandedParentId ? (
            (() => {
              const parentCat = EXPENSE_CATEGORIES.find((c) => c.id === expandedParentId);
              if (!parentCat) return null;
              const color = getCategoryColor(parentCat.id, customCategories) ?? "#64748b";
              const { parentId: selectedParent, subId: selectedSub } = parseCategoryValue(value);
              const isParentSelected = selectedParent === parentCat.id;
              return (
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => setExpandedParentId(null)}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors w-full mb-0.5"
                  >
                    <ChevronDown className="h-3.5 w-3.5 rotate-90 shrink-0" />
                    <span className="text-base">{parentCat.emoji}</span>
                    <span className="font-semibold text-foreground text-sm">{parentCat.label}</span>
                  </button>
                  <div className="mx-2 mb-1 h-px bg-border/50" />
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-1.5">
                    {parentCat.subcategories.map((sub) => {
                      const isSubSelected = isParentSelected && selectedSub === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            onChange(buildCategoryValue(parentCat.id, sub.id));
                            setOpen(false);
                          }}
                          className={cn(
                            "flex flex-col items-center gap-1 px-1.5 py-2.5 rounded-xl text-xs text-center transition-all",
                            isSubSelected
                              ? "font-semibold"
                              : "hover:bg-muted text-foreground/70 hover:text-foreground"
                          )}
                          style={isSubSelected
                            ? { backgroundColor: `${color}15`, color, outline: `1.5px solid ${color}40` }
                            : {}}
                        >
                          <span className="text-xl">{sub.emoji}</span>
                          <span className="leading-tight">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-1.5">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const color = getCategoryColor(cat.id, customCategories) ?? "#64748b";
                  const { parentId: selectedParent } = parseCategoryValue(value);
                  const isParentSelected = selectedParent === cat.id;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setExpandedParentId(cat.id)}
                      className={cn(
                        "flex flex-col items-center gap-1 px-1.5 py-2.5 rounded-xl text-xs text-center transition-all",
                        isParentSelected
                          ? "font-semibold"
                          : "hover:bg-muted text-foreground/70 hover:text-foreground"
                      )}
                      style={isParentSelected
                        ? { backgroundColor: `${color}15`, color, outline: `1.5px solid ${color}40` }
                        : {}}
                    >
                      <span className="text-xl">{cat.emoji}</span>
                      <span className="leading-tight">{cat.label}</span>
                    </button>
                  );
                })}
              </div>

              {customCategories.length > 0 && (
                <>
                  <div className="mx-3 my-1.5 h-px bg-border/50" />
                  <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">
                    Custom
                  </p>
                  {customCategories.map((cat) => {
                    const isSelected = value === cat.name;
                    return (
                      <div
                        key={cat.id}
                        className={cn(
                          "group flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-colors",
                          isSelected
                            ? "font-semibold"
                            : "hover:bg-muted text-foreground/80 hover:text-foreground"
                        )}
                        style={isSelected ? { backgroundColor: `${cat.color}15`, color: cat.color } : {}}
                      >
                        <button
                          type="button"
                          className="flex items-center gap-2.5 flex-1 text-left"
                          onClick={() => { onChange(cat.name); setOpen(false); }}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="flex-1">{cat.name}</span>
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, cat)}
                          disabled={deleteCategory.isPending}
                          className="opacity-0 group-hover:opacity-100 flex h-6 w-6 items-center justify-center rounded-lg hover:bg-destructive/10 transition-all duration-150 shrink-0"
                          aria-label={`Delete ${cat.name}`}
                        >
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </button>
                      </div>
                    );
                  })}
                </>
              )}

              <div className="mx-3 my-1.5 h-px bg-border/50" />
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors w-full"
              >
                <Plus className="h-3.5 w-3.5" />
                Create custom category…
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Dialog ──────────────────────────────────────────────────────────────
// A big two-panel sheet. Left: the expense as a live receipt (huge amount, the
// chosen category, quick dates, a note, one button that says what it saves).
// Right: every category, always open: search, then each group as a tile that
// opens into its categories. On a phone the panels
// stack and only the category list scrolls.

interface AddExpenseDialogProps {
  defaultDate?: string;
  onDateUsed?: () => void;
}

const BLUE_BTN =
  "rounded-full border-0 bg-gradient-to-b from-[#3d9bff] to-[#0a7aff] text-[17px] font-semibold tracking-[-0.01em] text-white shadow-[0_8px_22px_-8px_rgba(10,122,255,0.75),inset_0_1px_0_rgba(255,255,255,0.28)] transition-transform active:scale-[0.98] disabled:opacity-50";
const mix = (c: string, a: number) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;
const GREY = "#8e8e93";
const CUSTOM_GROUP = "__custom";

export function AddExpenseDialog({ defaultDate, onDateUsed }: AddExpenseDialogProps) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(""); // raw digits, no commas
  const [category, setCategory] = useState(UNCATEGORIZED);
  const [date, setDate] = useState<Date>(() => new Date());
  const [note, setNote] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);

  const addExpense = useAddExpense();
  const { symbol, formatAmount } = useCurrency();
  const { data: customCategories = [] } = useCustomCategories();

  const value = Number.parseFloat(amount);
  const hasAmount = Number.isFinite(value) && value > 0;
  const hasCategory = !!category && category !== UNCATEGORIZED;
  const info = hasCategory ? describeCategory(category, customCategories) : null;
  const accent = info?.color ?? "#0a84ff";
  const display = formatWithCommas(amount);
  const yesterday = new Date(Date.now() - 86400000);

  const reset = () => {
    setAmount("");
    setCategory(UNCATEGORIZED);
    setDate(new Date());
    setNote("");
  };

  const handleOpenChange = (o: boolean) => {
    setOpen(o);
    if (!o) reset();
  };

  // Calendar tab: open straight onto the day that was tapped
  useEffect(() => {
    if (defaultDate) {
      setDate(new Date(defaultDate + "T00:00:00"));
      setOpen(true);
      onDateUsed?.();
    }
  }, [defaultDate, onDateUsed]);

  const onAmount = (raw: string) => {
    const stripped = raw.replace(/,/g, "");
    if (stripped !== "" && !/^\d*\.?\d{0,2}$/.test(stripped)) return;
    if (stripped.replace(".", "").length > 9) return;
    setAmount(stripped);
  };

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!hasAmount) { toast.error("Enter the amount"); return; }
    if (!hasCategory) { toast.error("Pick a category"); return; }
    try {
      await addExpense.mutateAsync({
        amount: value,
        category,
        date: format(date, "yyyy-MM-dd"),
        note: note.trim() || undefined,
      });
      toast.success(`Added ${formatAmount(value)} · ${getCategoryDisplayLabel(category)}`);
      handleOpenChange(false);
    } catch {
      toast.error("Couldn't add it");
    }
  };

  const dateChip = (on: boolean) => cn(
    "flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition-colors",
    on ? "border-transparent bg-foreground text-background" : "border-foreground/10 bg-foreground/[0.04] text-foreground/80 hover:bg-foreground/[0.08]",
  );
  const otherDay = !isToday(date) && !isYesterday(date);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {/* FAB */}
      <DialogTrigger asChild>
        {/* A droplet of the theme colour: glossy highlight, inner shade, soft glow */}
        <button className="group fixed bottom-6 right-6 z-50 rounded-full" aria-label="Add expense">
          <span
            className="relative flex h-[60px] w-[60px] items-center justify-center rounded-full text-primary-foreground transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-active:scale-95"
            style={{
              background: "radial-gradient(circle at 32% 24%, hsl(0 0% 100% / 0.6), hsl(var(--primary) / 0.95) 36%, hsl(var(--primary) / 0.78) 78%)",
              boxShadow: "inset 0 1px 1px hsl(0 0% 100% / 0.7), inset 0 -10px 18px hsl(0 0% 0% / 0.2), 0 16px 34px -12px hsl(var(--primary) / 0.85)",
            }}
          >
            <Plus className="h-6 w-6 transition-transform duration-300 group-hover:rotate-90" strokeWidth={2.75} />
          </span>
        </button>
      </DialogTrigger>

      <DialogContent
        hideClose
        className="h-[min(92dvh,720px)] w-[calc(100vw-16px)] max-w-[920px] gap-0 overflow-hidden rounded-[30px] border-foreground/10 bg-background/85 p-0 backdrop-blur-2xl sm:w-[calc(100vw-48px)]"
        style={{ fontFamily: IOS_FONT, boxShadow: "0 40px 100px -24px rgba(0,0,0,0.6), inset 0 1px 0 hsl(0 0% 100% / 0.2)" }}
      >
        <form
          onSubmit={save}
          className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:grid-rows-[minmax(0,1fr)_auto]"
        >
          {/* ── Left: the receipt ─────────────────────────────────────────── */}
          <section
            className="relative isolate flex flex-col overflow-hidden border-b border-foreground/[0.07] px-5 pb-4 pt-5 sm:col-start-1 sm:row-start-1 sm:border-b-0 sm:border-r sm:px-7 sm:pt-7"
          >
            {/* The category's colour, lit behind the amount */}
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
              <div className="absolute -left-20 -top-24 h-80 w-80 rounded-full blur-3xl transition-[background] duration-700" style={{ background: mix(accent, 0.32) }} />
              <div className="absolute -bottom-28 -right-10 h-64 w-64 rounded-full blur-3xl" style={{ background: mix("hsl(265, 85%, 65%)", 0.14) }} />
            </div>

            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-[22px] font-bold leading-tight tracking-[-0.03em] sm:text-[26px]">New expense</DialogTitle>
                <DialogDescription className="text-[13px]">Type the amount, pick what it was for.</DialogDescription>
              </div>
              <DialogClose
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.09] text-muted-foreground transition-colors hover:bg-foreground/[0.14] hover:text-foreground sm:hidden"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={2.75} />
              </DialogClose>
            </div>

            {/* Amount: huge, typed straight in */}
            <div className="flex flex-1 flex-col items-center justify-center gap-3 py-3 sm:py-6">
              <label className="flex max-w-full cursor-text items-center justify-center gap-1.5 tabular-nums">
                <span className={cn("text-[2rem] font-medium sm:text-[2.6rem]", hasAmount ? "text-muted-foreground/80" : "text-muted-foreground/40")}>{symbol}</span>
                <input
                  autoFocus
                  inputMode="decimal"
                  value={display}
                  onChange={(e) => onAmount(e.target.value)}
                  placeholder="0"
                  aria-label="Amount"
                  className="min-w-0 bg-transparent text-center text-[3.4rem] font-semibold leading-none tracking-[-0.045em] outline-none placeholder:text-muted-foreground/30 sm:text-[4.6rem]"
                  style={{ width: `${Math.max(1, display.length || 1) * 0.6 + 0.25}em` }}
                />
              </label>

              {/* The chosen category, mirrored from the picker; nothing until one is picked */}
              {info && (
                <div
                  className="flex h-11 max-w-full items-center gap-2.5 rounded-full border pl-2 pr-4"
                  style={{
                    borderColor: mix(accent, 0.45),
                    background: mix(accent, 0.12),
                    boxShadow: `0 10px 24px -14px ${mix(accent, 0.9)}`,
                    animation: "catTileIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both",
                  }}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[18px]"
                    style={{ background: mix(accent, 0.22) }}
                  >
                    {info.emoji || "•"}
                  </span>
                  <span className="min-w-0 truncate text-[15px] font-semibold">
                    {info.label}
                    {info.parent && <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">{info.parent}</span>}
                  </span>
                </div>
              )}
            </div>

            {/* When */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button type="button" onClick={() => setDate(new Date())} className={dateChip(isToday(date))}>Today</button>
              <button type="button" onClick={() => setDate(yesterday)} className={dateChip(isYesterday(date))}>Yesterday</button>
              <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                <PopoverTrigger asChild>
                  <button type="button" className={dateChip(otherDay)} aria-label="Pick a date">
                    <CalendarIcon className="h-3.5 w-3.5" strokeWidth={2.5} />
                    {otherDay ? format(date, "EEE d MMM") : "Other day"}
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto rounded-2xl p-0" align="center">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(d) => { if (d) { setDate(d); setCalendarOpen(false); } }}
                    disabled={(d) => d > new Date()}
                    initialFocus
                    className="pointer-events-auto p-3"
                  />
                </PopoverContent>
              </Popover>
            </div>
          </section>

          {/* ── Right: every category ─────────────────────────────────────── */}
          <section className="flex min-h-0 flex-col sm:col-start-2 sm:row-span-2 sm:row-start-1">
            <div className="hidden items-center justify-end px-5 pt-5 sm:flex">
              <DialogClose
                className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/[0.09] text-muted-foreground transition-colors hover:bg-foreground/[0.14] hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={2.75} />
              </DialogClose>
            </div>
            <CategoryBrowser
              value={category}
              onChange={setCategory}
              customCategories={customCategories}
            />
          </section>

          {/* ── Footer: note + save ───────────────────────────────────────── */}
          <section className="space-y-2.5 border-t border-foreground/[0.07] px-5 pb-5 pt-3 sm:col-start-1 sm:row-start-2 sm:border-r sm:px-7 sm:pb-7">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 200))}
              placeholder="Add a note (optional)"
              aria-label="Note"
              className="h-11 w-full rounded-[16px] border border-foreground/[0.09] bg-foreground/[0.04] px-3.5 text-[16px] outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground/25"
            />
            <Button type="submit" className={cn(BLUE_BTN, "h-[54px] w-full")} disabled={addExpense.isPending}>
              {addExpense.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={3} />}
              <span className="truncate">
                {hasAmount && hasCategory
                  ? `Add ${formatAmount(value)} · ${getCategoryDisplayLabel(category)}`
                  : !hasAmount ? "Add expense" : "Pick a category"}
              </span>
            </Button>
          </section>
        </form>
        <style>{`
          .cat-scroll { scrollbar-width: thin; scrollbar-color: hsl(var(--foreground) / 0.15) transparent; }
          .cat-tile { animation: catTileIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i, 0) * 12ms); }
          @keyframes catTileIn { from { opacity: 0; transform: scale(0.9) translateY(4px); } to { opacity: 1; transform: none; } }
          @media (prefers-reduced-motion: reduce) { .cat-tile { animation: none; } }
        `}</style>
      </DialogContent>
    </Dialog>
  );
}

// ─── Category browser ─────────────────────────────────────────────────────────

interface TileData { value: string; emoji: string; label: string; sub?: string; color: string }

function CategoryBrowser({
  value, onChange, customCategories,
}: {
  value: string;
  onChange: (v: string) => void;
  customCategories: CustomCategory[];
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const searching = query.trim().length > 0;

  const results: TileData[] = searching
    ? searchCategories(query, customCategories).slice(0, 24).map((m) => ({ value: m.value, emoji: m.emoji, label: m.label, sub: m.parent || "Custom", color: m.color }))
    : [];

  const currentGroup = customCategories.some((c) => c.name === value) ? CUSTOM_GROUP : parseCategoryValue(value).parentId;
  const groupTiles: TileData[] = [
    ...EXPENSE_CATEGORIES.map((c) => ({ value: c.id, emoji: c.emoji, label: c.label, color: getCategoryColor(c.id, customCategories) ?? GREY })),
    ...(customCategories.length ? [{ value: CUSTOM_GROUP, emoji: "✨", label: "Custom", color: GREY }] : []),
  ];
  const openGroup = group === CUSTOM_GROUP
    ? { label: "Custom", emoji: "✨", tiles: customCategories.map((c) => ({ value: c.name, emoji: "", label: c.name, color: c.color })) }
    : (() => {
        const p = EXPENSE_CATEGORIES.find((c) => c.id === group);
        if (!p) return null;
        const color = getCategoryColor(p.id, customCategories) ?? GREY;
        return { label: p.label, emoji: p.emoji, tiles: p.subcategories.map((s) => ({ value: buildCategoryValue(p.id, s.id), emoji: s.emoji, label: s.label, color })) };
      })();

  const pick = (v: string) => { onChange(v); setQuery(""); };

  if (creating) {
    return (
      <div className="cat-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4 sm:px-6">
        <CreateCategoryPanel
          existingNames={[...EXPENSE_CATEGORIES.map((c) => c.id), ...customCategories.map((c) => c.name)]}
          onCancel={() => setCreating(false)}
          onCreated={(cat) => { setCreating(false); pick(cat.name); }}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-5 pt-4 sm:px-6 sm:pt-2">
        <label className="flex h-11 items-center gap-2 rounded-[16px] border border-foreground/[0.09] bg-foreground/[0.05] px-3.5 transition-colors focus-within:border-[#0a84ff]/60 focus-within:shadow-[0_0_0_4px_rgba(10,132,255,0.14)]">
          <Search className="h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={2.5} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && searching) { e.preventDefault(); if (results[0]) pick(results[0].value); }
              if (e.key === "Escape" && query) { e.preventDefault(); e.stopPropagation(); setQuery(""); }
            }}
            placeholder="Search categories"
            aria-label="Search categories"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-muted-foreground/60 text-background">
              <X className="h-3 w-3" strokeWidth={3} />
            </button>
          )}
        </label>
      </div>

      <div className="cat-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3 sm:px-6">
        {searching ? (
          results.length ? (
            <TileGrid tiles={results} value={value} onPick={pick} label="Matching categories" />
          ) : (
            <div className="flex flex-col items-center py-10 text-center">
              <p className="text-[17px] font-semibold">No match for “{query.trim()}”</p>
              <button type="button" onClick={() => setCreating(true)} className="mt-2 text-[14px] font-medium text-primary">
                Create “{query.trim().slice(0, 24)}” as a category
              </button>
            </div>
          )
        ) : openGroup ? (
          <>
            <button
              type="button"
              onClick={() => setGroup(null)}
              className="mb-3 flex items-center gap-1.5 text-[15px] font-semibold text-primary active:opacity-60"
            >
              <ChevronDown className="h-4 w-4 rotate-90" strokeWidth={2.75} />
              All groups
              <span className="ml-1 text-foreground">· {openGroup.emoji} {openGroup.label}</span>
            </button>
            <TileGrid key={group} tiles={openGroup.tiles} value={value} onPick={pick} label={openGroup.label} />
          </>
        ) : (
          <>
            <SectionLabel>All categories</SectionLabel>
            <div role="list" aria-label="Category groups" className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
              {groupTiles.map((t, i) => {
                const here = t.value === currentGroup && value !== UNCATEGORIZED;
                return (
                  <button
                    key={t.value}
                    type="button"
                    role="listitem"
                    onClick={() => setGroup(t.value)}
                    aria-label={`${t.label} group`}
                    className="cat-tile group/t flex flex-col items-center gap-1 rounded-[16px] px-1 py-2.5 text-center transition-colors hover:bg-foreground/[0.05]"
                    style={{ "--i": i } as React.CSSProperties}
                  >
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-[14px] text-[22px] transition-transform group-hover/t:-translate-y-0.5"
                      style={{
                        background: `linear-gradient(160deg, ${mix(t.color, here ? 0.4 : 0.2)}, ${mix(t.color, 0.06)})`,
                        boxShadow: here ? `0 0 0 2px ${mix(t.color, 0.8)}, 0 8px 18px -8px ${mix(t.color, 0.9)}` : "inset 0 1px 0 hsl(0 0% 100% / 0.08)",
                      }}
                    >
                      {t.emoji}
                    </span>
                    <span className={cn("line-clamp-2 text-[11px] leading-tight", here ? "font-semibold text-foreground" : "text-foreground/75")}>{t.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="cat-tile flex flex-col items-center gap-1 rounded-[16px] px-1 py-2.5 text-center transition-colors hover:bg-foreground/[0.05]"
                style={{ "--i": groupTiles.length } as React.CSSProperties}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-dashed border-primary/50 text-primary">
                  <Plus className="h-5 w-5" strokeWidth={2.5} />
                </span>
                <span className="text-[11px] leading-tight text-primary">New</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 mt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground first:mt-0 [&:not(:first-child)]:mt-4">{children}</p>;
}

/** Category tiles: emoji in a soft square of its colour, the name, and its group when it helps. */
function TileGrid({
  tiles, value, onPick, label,
}: {
  tiles: TileData[]; value: string; onPick: (v: string) => void; label: string;
}) {
  return (
    <div role="listbox" aria-label={label} className="grid grid-cols-3 gap-2">
      {tiles.map((t, i) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="option"
            aria-selected={on}
            onClick={() => onPick(t.value)}
            className={cn(
              "cat-tile relative flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-[16px] border px-1.5 pb-2.5 pt-3 text-center transition-[border-color,box-shadow,transform] active:scale-[0.97]",
            )}
            style={{
              "--i": i,
              background: on
                ? `linear-gradient(160deg, ${mix(t.color, 0.38)}, ${mix(t.color, 0.14)})`
                : `linear-gradient(160deg, ${mix(t.color, 0.12)}, hsl(var(--foreground) / 0.03))`,
              borderColor: on ? mix(t.color, 0.75) : "hsl(var(--foreground) / 0.07)",
              boxShadow: on ? `0 10px 24px -12px ${mix(t.color, 0.9)}` : "none",
            } as React.CSSProperties}
          >
            <span aria-hidden className="shrink-0 text-[28px] leading-none" style={{ filter: "drop-shadow(0 2px 3px hsl(0 0% 0% / 0.25))" }}>
              {t.emoji || <span className="inline-block h-3 w-3 rounded-full" style={{ background: t.color }} />}
            </span>
            <span className="min-w-0">
              <span className={cn("line-clamp-2 block text-[13px] leading-tight", on && "font-semibold")}>{t.label}</span>
              {t.sub && <span className="block truncate text-[11px] text-muted-foreground">{t.sub}</span>}
            </span>
            {on && (
              <span
                className="absolute right-1.5 top-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full text-white"
                style={{ background: t.color }}
              >
                <Check className="h-3 w-3" strokeWidth={3.5} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
