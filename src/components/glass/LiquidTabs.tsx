import type { ElementType, ReactNode } from "react";
import RubberSegment from "./RubberSegment";
import { cn } from "@/lib/utils";

// The app's tab bar: a glass track with a rubber thumb (RubberSegment). A tap
// stretches the thumb across the old and new tab before it snaps in, and the
// thumb can be dragged or flicked. Colours come from the theme tokens, so it
// suits every theme.

export interface LiquidTabOption<T extends string> {
  value: T;
  label: string;
  icon?: ElementType;
  /** Extra content after the label: a count, an amount, a badge. */
  extra?: ReactNode;
  /** Colour for the thumb when this option is selected. */
  tint?: string;
}

// The track is glass: it carries the touch glow (see usePointerLight) like other glass
const GLASS_TRACK =
  "radial-gradient(200px circle at var(--tx, 50%) var(--ty, 50%), hsl(0 0% 100% / calc(var(--tg) * 0.2)), transparent 70%), " +
  "linear-gradient(160deg, hsl(var(--card) / 0.34), hsl(var(--card) / 0.12))";
// The selected tab is a smaller drop of glass: bright rim, a soft lift
export const GLASS_LENS_SHADOW = "var(--glass-rim), var(--glass-depth-sm), 0 6px 18px -8px rgb(0 0 0 / 0.55)";
// Convex: brightest where the light hits the top-left, clearer in the middle
export const GLASS_LENS = "radial-gradient(130% 150% at 30% 0%, hsl(0 0% 100% / 0.22), hsl(0 0% 100% / 0.07) 55%, hsl(0 0% 100% / 0.12))";

export function LiquidTabs<T extends string>({
  options, value, onChange, ariaLabel, size = "md", iconOnlyOnMobile = false, hideIconsOnMobile = false, className,
}: {
  options: LiquidTabOption<T>[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  /** md: 44px tall, lg: 52px. */
  size?: "md" | "lg";
  /** Below `sm`, show just the icons (the labels stay readable to screen readers). */
  iconOnlyOnMobile?: boolean;
  /** Below `sm`, show just the labels. */
  hideIconsOnMobile?: boolean;
  className?: string;
}) {
  const active = options.find((o) => o.value === value);
  const tall = size === "lg";
  const height = tall ? 52 : 44;

  return (
    <RubberSegment
      aria-label={ariaLabel}
      value={value}
      onChange={(v) => onChange(v as T)}
      size={tall ? "xl" : "lg"}
      radius={height / 2}
      inset={4}
      className={cn("lg w-full", className)}
      trackColor={GLASS_TRACK}
      thumbColor="transparent"
      lens={{
        background: active?.tint
          ? `linear-gradient(180deg, color-mix(in srgb, ${active.tint} 42%, transparent), color-mix(in srgb, ${active.tint} 22%, transparent))`
          : GLASS_LENS,
        shadow: GLASS_LENS_SHADOW,
      }}
      textColor="hsl(var(--foreground))"
      activeTextColor="hsl(var(--foreground))"
      ringColor="hsl(var(--primary))"
      items={options.map((o) => {
        const Icon = o.icon;
        return {
          value: o.value,
          ariaLabel: iconOnlyOnMobile ? o.label : undefined,
          icon: Icon ? <Icon className={cn("shrink-0", tall ? "h-[18px] w-[18px]" : "h-4 w-4", hideIconsOnMobile && "hidden sm:block")} strokeWidth={2.2} /> : undefined,
          label: (
            <>
              <span className={cn("truncate", iconOnlyOnMobile && "hidden sm:inline")}>{o.label}</span>
              {o.extra}
            </>
          ),
        };
      })}
    />
  );
}
