import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, CornerDownLeft, LayoutGrid, Plus, Search, X } from "lucide-react";
import { CreateCategoryPanel } from "@/components/expenses/AddExpenseDialog";
import { EXPENSE_CATEGORIES, buildCategoryValue, getCategoryColor, parseCategoryValue } from "@/hooks/useExpenses";
import type { CustomCategory } from "@/hooks/useCustomCategories";
import { describeCategory, searchCategories, type CategoryMatch } from "@/lib/categorySearch";
import { cn } from "@/lib/utils";

// iOS-flavoured category picking for the SMS review cards:
//   CategoryField        — on the card: a search field, a rail of chips under it,
//                          and a grid button that opens the full picker
//   CategoryPickerPanel  — tapping it swaps the card face for a nav bar, an iOS
//                          search bar and the list of groups; tapping a group
//                          drills into its categories, like a Settings page.
// Colours come from theme tokens, so it reads right in light and dark.

/** San Francisco on Apple devices, Inter elsewhere. */
export const IOS_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", Inter, system-ui, sans-serif';

const tint = (color: string, alpha: number) => `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`;
const CUSTOM = "__custom";
/** Search shows this many matches at most, so the results fit on the card too. */
const MAX_RESULTS = 4;
/** Group names that won't fit under a grid icon. */
const SHORT: Record<string, string> = {
  health: "Health",
  "personal-habits": "Habits",
  communication: "Phone & Net",
  entertainment: "Fun",
  family: "Family",
};

/** Just the emoji, big, with a soft shadow; `glow` adds a halo in the category's colour. */
function IconSquare({ emoji, color, size = 30, glow = false }: { emoji?: string; color: string; size?: number; glow?: boolean }) {
  return (
    <span
      aria-hidden
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, fontSize: size * 0.82, lineHeight: 1 }}
    >
      {glow && (
        <span
          className="ios-halo pointer-events-none absolute rounded-full"
          style={{ inset: -size * 0.28, background: `radial-gradient(circle, ${tint(color, 0.55)} 0%, ${tint(color, 0.18)} 45%, transparent 70%)` }}
        />
      )}
      {emoji ? (
        <span className="relative" style={{ filter: "drop-shadow(0 2px 3px hsl(0 0% 0% / 0.3))" }}>{emoji}</span>
      ) : (
        <span className="relative rounded-full" style={{ width: size * 0.38, height: size * 0.38, background: color }} />
      )}
    </span>
  );
}

// ─── Search-first field ───────────────────────────────────────────────────────
// Lives right on the card in place of the pill. Type to search, or tap a chip
// on the rail under it; the grid button on the right opens every category.
//
//   ┌──────────────────────────────────────┐
//   │ 🔍  Search a category…          [▦] │
//   └──────────────────────────────────────┘
//    (🛒 Groceries) (🍜 Dining Out) (🚖 Ride…   ← suggestions, or live results

export const UNCATEGORIZED = "other:uncategorized";
/** Fallback chips when there's no history to learn from: the everyday stuff. */
const EVERYDAY = [
  "food-drinks:groceries", "food-drinks:dining-out", "transport:ride-share", "food-drinks:meal-delivery",
  "shopping:clothing", "communication:mobile-data", "health:medicine", "housing:electricity", "finance:bank-charges",
];
/** Chips offered; the rail shows as many of these as fit on one line. */
const RAIL_SIZE = 8;

export function CategoryField({
  value, onChange, customCategories, onBrowse, suggestions = [], railAtRest = true,
}: {
  value: string;
  onChange: (c: string) => void;
  customCategories: CustomCategory[];
  /** Opens the full picker (CategoryPickerPanel). */
  onBrowse: () => void;
  /** Categories to offer first, most used first (see useTopCategories). */
  suggestions?: string[];
  /** Show the chips while nothing is chosen, not only while searching. Off where the card is short on room. */
  railAtRest?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  // How many chips fit on the rail's one line; the rest wrap out of sight
  const [fit, setFit] = useState(RAIL_SIZE);

  const unset = !value || value === UNCATEGORIZED;
  const info = unset ? null : describeCategory(value, customCategories);
  const color = info?.color ?? "#8e8e93";
  const searching = query.trim().length > 0;

  const chips: CategoryMatch[] = searching
    ? searchCategories(query, customCategories).slice(0, RAIL_SIZE)
    : [...new Set([...suggestions, ...EVERYDAY])]
        .filter((v) => v !== value && v !== UNCATEGORIZED)
        .slice(0, RAIL_SIZE)
        .flatMap((v) => {
          const d = describeCategory(v, customCategories);
          return d ? [{ ...d, value: v }] : [];
        });
  // The rail shows while choosing, and always while there's nothing chosen
  const showRail = focused || searching || (unset && railAtRest);

  useEffect(() => setActive(0), [query]);
  const chipKey = chips.map((c) => c.value).join("|");
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const measure = () => {
      const els = [...rail.querySelectorAll<HTMLElement>("[data-i]")];
      const top = els[0]?.offsetTop ?? 0;
      setFit(els.filter((el) => el.offsetTop === top).length || els.length);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(rail);
    return () => ro?.disconnect();
  }, [chipKey, showRail]);
  // Keyboard only walks the chips you can see
  const reachable = Math.max(1, Math.min(fit, chips.length));

  const pick = (v: string) => {
    onChange(v);
    setQuery("");
    inputRef.current?.blur();
    setFocused(false);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const horizontal = e.key === "ArrowRight" || e.key === "ArrowLeft";
    if (horizontal || e.key === "ArrowDown" || e.key === "ArrowUp") {
      // Left/right move the text cursor while there's text; up/down always walk the chips
      if (!chips.length || (horizontal && query)) return;
      e.preventDefault();
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : reachable - 1;
      setActive((i) => (i + step) % reachable);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (chips[active]) pick(chips[active].value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // leave the search, not the dialog
      if (query) setQuery(""); else { inputRef.current?.blur(); setFocused(false); }
    }
  };

  return (
    // No data-no-drag here: the field's controls already opt out of card drags,
    // and the gaps around them should still let you swipe the card (on a mouse too)
    <div className="cat-field w-full">
      <div
        className={cn(
          "relative flex h-12 items-center gap-2 rounded-[18px] border pl-3 pr-1.5 transition-[border-color,box-shadow,background-color] duration-300",
          focused ? "bg-foreground/[0.09]" : "bg-foreground/[0.055] hover:bg-foreground/[0.075]",
        )}
        style={{
          borderColor: focused ? tint("#0a84ff", 0.55) : info ? tint(color, 0.35) : "hsl(var(--foreground) / 0.09)",
          boxShadow: focused
            ? `0 0 0 4px ${tint("#0a84ff", 0.14)}, inset 0 1px 0 hsl(0 0% 100% / 0.08)`
            : info
              ? `0 10px 26px -14px ${tint(color, 0.9)}, inset 0 1px 0 hsl(0 0% 100% / 0.08)`
              : "inset 0 1px 0 hsl(0 0% 100% / 0.06)",
        }}
      >
        {/* Chosen category's emoji glowing in its colour; a magnifier while searching or when unset */}
        {info && !focused && !searching ? (
          <IconSquare emoji={info.emoji} color={color} size={26} glow />
        ) : (
          <Search className="h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={2.5} />
        )}

        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={info && !focused ? "" : "Search a category…"}
          aria-label={info ? `Category: ${info.label}. Search to change` : "Search categories"}
          role="combobox"
          aria-expanded={showRail}
          aria-controls="cat-rail"
          aria-activedescendant={showRail && chips[active] && (searching || focused) ? `cat-chip-${active}` : undefined}
          enterKeyHint="done"
          autoComplete="off"
          className={cn(
            "peer min-w-0 flex-1 bg-transparent text-[16px] font-medium tracking-[-0.01em] outline-none placeholder:font-normal placeholder:text-muted-foreground",
            info && !focused && !searching && "absolute inset-0 cursor-text pl-12 opacity-0",
          )}
        />
        {/* At rest with a choice made: the name reads like a value, not a placeholder */}
        {info && !focused && !searching && (
          <span className="pointer-events-none flex min-w-0 flex-1 items-baseline gap-1.5">
            <span className="truncate text-[16px] font-semibold tracking-[-0.01em]">{info.label}</span>
            {info.parent && <span className="hidden shrink-0 text-[12px] text-muted-foreground min-[360px]:inline">{info.parent}</span>}
          </span>
        )}

        {query && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-muted-foreground/60 text-background"
          >
            <X className="h-3 w-3" strokeWidth={3} />
          </button>
        )}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onBrowse}
          aria-label="All categories"
          title="All categories"
          className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-foreground/[0.08] text-foreground/80 shadow-[inset_0_1px_0_hsl(0_0%_100%/0.12)] transition-all hover:bg-foreground/[0.13] hover:text-foreground active:scale-90"
        >
          <LayoutGrid className="h-[17px] w-[17px]" strokeWidth={2.25} />
        </button>
      </div>

      {/* The rail: horizontally scrolling chips, faded at the edges */}
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
          showRail ? "mt-2 grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {chips.length ? (
            <div
              ref={railRef}
              id="cat-rail"
              role="listbox"
              aria-label={searching ? "Matching categories" : "Suggested categories"}
              // Wraps, one row tall: chips that don't fit drop out of sight whole. Nothing to scroll.
              className="cat-rail -mx-1 flex h-10 flex-wrap gap-x-1.5 gap-y-4 overflow-hidden px-1 py-1"
            >
              {chips.map((c, i) => {
                const hot = (searching || focused) && i === active;
                return (
                  <button
                    key={c.value}
                    id={`cat-chip-${i}`}
                    data-i={i}
                    type="button"
                    role="option"
                    aria-selected={hot}
                    tabIndex={showRail && i < reachable ? 0 : -1}
                    aria-hidden={i >= reachable || undefined}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(c.value)}
                    className="cat-chip flex h-8 shrink-0 items-center gap-1.5 rounded-full border pl-1.5 pr-3 text-[13px] font-medium transition-all active:scale-95"
                    style={{
                      "--i": i,
                      background: hot
                        ? `linear-gradient(160deg, ${tint(c.color, 0.4)}, ${tint(c.color, 0.2)})`
                        : `linear-gradient(160deg, ${tint(c.color, 0.16)}, hsl(var(--foreground) / 0.04))`,
                      borderColor: hot ? tint(c.color, 0.75) : tint(c.color, 0.22),
                      boxShadow: hot ? `0 6px 16px -8px ${tint(c.color, 0.9)}` : "none",
                    } as React.CSSProperties}
                  >
                    <span aria-hidden className="text-[15px] leading-none">{c.emoji || "•"}</span>
                    <span className="max-w-[9rem] truncate">{c.label}</span>
                    {hot && searching && (
                      <CornerDownLeft aria-hidden className="h-3 w-3 shrink-0 opacity-60" strokeWidth={2.5} />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="px-1 py-1.5 text-[13px] text-muted-foreground">
              Nothing matches “{query.trim()}”.{" "}
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onBrowse} className="font-medium text-primary">
                Browse all
              </button>
            </p>
          )}
        </div>
      </div>

      <style>{`
        .cat-chip { animation: catChip 0.36s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i, 0) * 22ms); }
        @keyframes catChip { from { opacity: 0; transform: translateX(10px) scale(0.9); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .cat-chip { animation: none; } }
      `}</style>
    </div>
  );
}

// ─── Full-card picker ─────────────────────────────────────────────────────────

interface Row {
  value: string; emoji?: string; label: string; sub?: string; color: string;
  /** Drill-in row: shows `detail` in grey on the right and a chevron instead of a checkmark. */
  drill?: boolean; detail?: string;
}

/** An inset grouped list: rounded section, hairline separators inset past the icon. */
function GroupedList({
  rows, selected, active, onPick, idPrefix,
}: {
  rows: Row[];
  selected: string;
  active?: number;
  onPick: (value: string) => void;
  idPrefix?: string;
}) {
  return (
    <div className="overflow-hidden rounded-[14px] bg-foreground/[0.06]" role="listbox">
      {rows.map((r, i) => {
        const isSel = !r.drill && r.value === selected;
        return (
          <button
            key={r.value}
            id={idPrefix ? `${idPrefix}-${i}` : undefined}
            type="button"
            role={r.drill ? undefined : "option"}
            aria-selected={r.drill ? undefined : isSel}
            onClick={() => onPick(r.value)}
            className={cn(
              "ios-row relative flex w-full items-center gap-3 px-3 py-[9px] text-left transition-colors",
              i === active ? "bg-foreground/[0.07]" : "hover:bg-foreground/[0.04] active:bg-foreground/[0.08]",
            )}
          >
            <IconSquare emoji={r.emoji} color={r.color} />
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate text-[16px] tracking-[-0.01em]", isSel && "font-semibold")}>{r.label}</span>
              {r.sub && <span className="block truncate text-[12px] text-muted-foreground">{r.sub}</span>}
            </span>
            {r.drill ? (
              <span className="flex min-w-0 max-w-[45%] shrink-0 items-center gap-0.5 text-[15px] text-muted-foreground">
                {r.detail && <span className="truncate">{r.detail}</span>}
                <ChevronRight className="h-4 w-4 shrink-0 opacity-50" strokeWidth={2.5} />
              </span>
            ) : (
              isSel && <Check className="h-[18px] w-[18px] shrink-0 text-primary" strokeWidth={2.75} />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function CategoryPickerPanel({
  value, onChange, customCategories, onClose,
}: {
  value: string;
  onChange: (c: string) => void;
  customCategories: CustomCategory[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const [creating, setCreating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // null = the list of groups; a group id = that group's categories
  const [group, setGroup] = useState<string | null>(null);

  const isCustom = customCategories.some((c) => c.name === value);
  const currentGroup = isCustom ? CUSTOM : parseCategoryValue(value).parentId;
  const current = describeCategory(value, customCategories);

  const matches: CategoryMatch[] = searchCategories(query, customCategories);
  const searching = query.trim().length > 0;
  useEffect(() => setActive(0), [query]);

  const pick = (v: string) => { onChange(v); onClose(); };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (matches.length) setActive((i) => (i + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (matches[active]) pick(matches[active].value);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); // leave the search, not the dialog
      if (query) setQuery(""); else inputRef.current?.blur();
    }
  };

  const cancelSearch = () => { setQuery(""); inputRef.current?.blur(); setFocused(false); };

  const groupList: Row[] = [
    ...EXPENSE_CATEGORIES.map((c) => ({
      value: c.id, emoji: c.emoji, label: c.label, color: getCategoryColor(c.id, customCategories) ?? "#8e8e93",
      drill: true, detail: c.id === currentGroup ? current?.label : undefined,
    })),
    ...(customCategories.length
      ? [{ value: CUSTOM, emoji: "✨", label: "Custom", color: "#8e8e93", drill: true, detail: isCustom ? value : undefined }]
      : []),
  ];

  const groupRows: Row[] = group === CUSTOM
    ? customCategories.map((c) => ({ value: c.name, label: c.name, color: c.color }))
    : (() => {
        const p = EXPENSE_CATEGORIES.find((c) => c.id === group) ?? EXPENSE_CATEGORIES[0];
        const color = getCategoryColor(p.id, customCategories) ?? "#8e8e93";
        return p.subcategories.map((s) => ({ value: buildCategoryValue(p.id, s.id), emoji: s.emoji, label: s.label, color }));
      })();
  const groupTitle = group === CUSTOM ? "Custom" : EXPENSE_CATEGORIES.find((c) => c.id === group)?.label ?? "Category";
  const glow = group && !searching
    ? (groupRows[0]?.color ?? "#8e8e93")
    : (current?.color ?? "#8e8e93");
  // Back: out of a group to the list of groups, or from there back to the payment
  const back = () => (group && !searching ? setGroup(null) : onClose());

  if (creating) {
    return (
      <div className="ios-panel" data-no-drag>
        <CreateCategoryPanel
          existingNames={[...EXPENSE_CATEGORIES.map((c) => c.id), ...customCategories.map((c) => c.name)]}
          onCancel={() => setCreating(false)}
          onCreated={(cat) => pick(cat.name)}
        />
      </div>
    );
  }

  return (
    // data-no-drag: no accidental card swipes while choosing
    <div className="ios-panel relative flex flex-col gap-2.5" data-no-drag>
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-5 -z-10 transition-[background] duration-500"
        style={{ background: `radial-gradient(90% 55% at 50% 0%, ${tint(glow, group && !searching ? 0.32 : 0.14)}, transparent 70%)` }}
      />
      {/* Nav bar */}
      <div className="relative flex h-9 items-center justify-center">
        <button
          type="button"
          onClick={back}
          className="absolute -left-1.5 flex items-center text-[17px] text-primary active:opacity-50"
        >
          <ChevronLeft className="h-6 w-6" strokeWidth={2.5} /> {group && !searching ? "Groups" : "Back"}
        </button>
        <p className="max-w-[55%] truncate text-[17px] font-semibold tracking-[-0.02em]">{searching || !group ? "Category" : groupTitle}</p>
      </div>

      {/* Search bar, with Cancel sliding in while in use */}
      <div className="flex items-center gap-2">
        <label className="flex h-9 flex-1 items-center gap-1.5 rounded-full bg-foreground/[0.08] px-3 shadow-[inset_0_1px_2px_hsl(0_0%_0%/0.12),0_0.5px_0_hsl(0_0%_100%/0.08)] transition-colors focus-within:bg-foreground/[0.11]">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={2.5} />
          <input
            ref={inputRef}
            autoFocus={typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search"
            aria-label="Search categories"
            role="combobox"
            aria-expanded={searching}
            aria-activedescendant={searching && matches[active] ? `cat-res-${active}` : undefined}
            enterKeyHint="done"
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => { setQuery(""); inputRef.current?.focus(); }}
              aria-label="Clear search"
              className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-muted-foreground/60 text-background"
            >
              <X className="h-3 w-3" strokeWidth={3} />
            </button>
          )}
        </label>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={cancelSearch}
          className={cn(
            "overflow-hidden whitespace-nowrap text-[17px] text-primary transition-all duration-200",
            focused || query ? "max-w-24 opacity-100" : "max-w-0 opacity-0",
          )}
          tabIndex={focused || query ? 0 : -1}
        >
          Cancel
        </button>
      </div>

      {searching ? (
        matches.length ? (
          <>
            <GroupedList
              rows={matches.slice(0, MAX_RESULTS).map((m) => ({ value: m.value, emoji: m.emoji, label: m.label, sub: m.parent || "Custom", color: m.color }))}
              selected={value}
              active={active}
              onPick={pick}
              idPrefix="cat-res"
            />
            {matches.length > MAX_RESULTS && (
              <p className="text-center text-[12px] text-muted-foreground">
                {matches.length - MAX_RESULTS} more. Keep typing to narrow it down.
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-1 py-8 text-center">
            <Search className="mb-2 h-9 w-9 text-muted-foreground/50" strokeWidth={2} />
            <p className="text-[20px] font-bold tracking-[-0.02em]">No Results</p>
            <p className="text-[15px] text-muted-foreground">for “{query.trim()}”</p>
            <button type="button" onClick={() => setCreating(true)} className="mt-3 text-[15px] font-medium text-primary active:opacity-50">
              Create “{query.trim().slice(0, 24)}” as a category
            </button>
          </div>
        )
      ) : (
        // Grids, not lists: every group (and every category in a group) fits on the card without scrolling
        group ? (
          <div key={group} className="grid grid-cols-4 gap-1.5">
            {groupRows.map((r, i) => {
              const on = r.value === value;
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => pick(r.value)}
                  aria-pressed={on}
                  className="ios-pop ios-tile relative flex flex-col items-center gap-1.5 overflow-hidden rounded-[16px] border px-1 pb-2 pt-2.5 text-center"
                  style={{
                    "--i": i,
                    background: on
                      ? `linear-gradient(160deg, ${tint(r.color, 0.42)}, ${tint(r.color, 0.18)})`
                      : `linear-gradient(160deg, ${tint(r.color, 0.13)}, hsl(var(--foreground) / 0.04))`,
                    borderColor: on ? tint(r.color, 0.7) : "hsl(var(--foreground) / 0.07)",
                    boxShadow: on ? `0 8px 22px -8px ${tint(r.color, 0.8)}, inset 0 1px 0 hsl(0 0% 100% / 0.18)` : "inset 0 1px 0 hsl(0 0% 100% / 0.06)",
                  } as React.CSSProperties}
                >
                  <IconSquare emoji={r.emoji} color={r.color} size={30} glow={on} />
                  <span className={cn("line-clamp-2 text-[11px] leading-[1.2]", on ? "font-semibold" : "text-foreground/85")}>{r.label}</span>
                  {on && (
                    <span
                      className="absolute right-1.5 top-1.5 flex h-[18px] w-[18px] items-center justify-center rounded-full text-white"
                      style={{ background: r.color, boxShadow: `0 0 0 2px hsl(var(--card)), 0 2px 6px ${tint(r.color, 0.7)}` }}
                    >
                      <Check className="h-3 w-3" strokeWidth={3.5} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div key="groups" className="grid grid-cols-4 gap-x-1 gap-y-1.5">
            {groupList.map((r, i) => {
              const on = r.value === currentGroup;
              return (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => setGroup(r.value)}
                  aria-label={on && r.detail ? `${r.label}, now ${r.detail}` : r.label}
                  className="ios-pop ios-icon flex flex-col items-center gap-[3px] rounded-[12px] py-0.5 text-center"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <span className={cn(on && "ios-here")}>
                    <IconSquare emoji={r.emoji} color={r.color} size={34} glow={on} />
                  </span>
                  <span className={cn("w-full truncate px-0.5 text-[11px] leading-tight", on ? "font-semibold text-foreground" : "text-foreground/75")}>
                    {SHORT[r.value] ?? r.label}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="ios-pop ios-icon flex flex-col items-center gap-[3px] rounded-[12px] py-0.5 text-center"
              style={{ "--i": groupList.length } as React.CSSProperties}
            >
              <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[9px] border border-dashed border-primary/50 text-primary">
                <Plus className="h-4 w-4" strokeWidth={2.75} />
              </span>
              <span className="text-[11px] leading-tight text-primary">New</span>
            </button>
          </div>
        )
      )}

      <style>{`
        .ios-panel { animation: iosPush 0.32s cubic-bezier(0.32, 0.72, 0, 1) both; }
        @keyframes iosPush { from { opacity: 0; transform: translateX(22px); } to { opacity: 1; transform: none; } }
        .ios-fade { animation: iosFade 0.2s ease both; }
        .ios-push { animation: iosPush 0.3s cubic-bezier(0.32, 0.72, 0, 1) both; }
        /* tiles spring in one after another */
        .ios-pop { animation: iosPop 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i, 0) * 14ms); }
        @keyframes iosPop { from { opacity: 0; transform: scale(0.6) translateY(6px); } to { opacity: 1; transform: none; } }
        /* press: a quick squish, like a home-screen icon */
        .ios-icon:active > span:first-child, .ios-tile:active { transform: scale(0.88); transition: transform 0.12s; }
        .ios-icon > span:first-child, .ios-tile { transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .ios-icon:hover > span:first-child { transform: translateY(-2px); }
        /* the group you're in breathes softly */
        .ios-here .ios-halo { animation: iosHere 2.4s ease-in-out infinite; }
        @keyframes iosHere { 50% { transform: scale(1.15); opacity: 0.75; } }
        @keyframes iosFade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
        .ios-section { padding: 0 12px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.02em; color: hsl(var(--muted-foreground)); }
        .ios-row + .ios-row::before {
          content: ""; position: absolute; top: 0; right: 0; left: 54px; height: 0.5px;
          background: hsl(var(--foreground) / 0.12);
        }
        @media (prefers-reduced-motion: reduce) { .ios-panel, .ios-fade, .ios-push, .ios-pop, .ios-here { animation: none; } }
      `}</style>
    </div>
  );
}
