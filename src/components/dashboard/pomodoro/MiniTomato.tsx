import { useId } from "react";
import { LEAF, LEAF_DARK, PHASE_THEME } from "./theme";

const RED = PHASE_THEME.focus;

/**
 * A tiny tomato glyph. `done`: ripe. `todo`: a faint silhouette. `current`:
 * an outline that fills with red from the bottom as the session runs (`fill` 0..1).
 */
export function MiniTomato({ size = 15, state = "done", fill = 0, className }: {
  size?: number;
  state?: "done" | "current" | "todo";
  fill?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const level = Math.max(0, Math.min(1, fill));
  const top = 3.6, bottom = 18.6;               // body extent in the 20×20 box
  const waterline = bottom - (bottom - top) * level;

  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`body-${uid}`} cx="0.38" cy="0.32" r="0.75">
          <stop offset="0%" stopColor={RED.to} />
          <stop offset="55%" stopColor={RED.solid} />
          <stop offset="100%" stopColor={RED.from} />
        </radialGradient>
        <clipPath id={`clip-${uid}`}>
          <rect x="0" y={waterline} width="20" height={20 - waterline} style={{ transition: "y 0.3s linear, height 0.3s linear" }} />
        </clipPath>
      </defs>

      {state === "done" ? (
        <>
          <ellipse cx="10" cy="11.4" rx="8" ry="7.2" fill={`url(#body-${uid})`} />
          <ellipse cx="7.2" cy="8.6" rx="2" ry="1.1" fill="#fff" fillOpacity="0.45" transform="rotate(-35 7.2 8.6)" />
        </>
      ) : (
        <>
          <ellipse cx="10" cy="11.4" rx="8" ry="7.2" fill="currentColor" fillOpacity={state === "current" ? 0.08 : 0.1} />
          {state === "current" && (
            <>
              <ellipse cx="10" cy="11.4" rx="8" ry="7.2" fill={`url(#body-${uid})`} clipPath={`url(#clip-${uid})`} />
              <ellipse cx="10" cy="11.4" rx="7.4" ry="6.6" fill="none" stroke={RED.solid} strokeWidth="1.2" />
            </>
          )}
        </>
      )}

      {/* calyx */}
      <g transform="translate(10 4.6) scale(1 0.62)" opacity={state === "todo" ? 0.35 : 1}>
        {[0, 72, 144, 216, 288].map((a) => (
          <path key={a} d="M0 0 Q1.6 -2.2 0 -5 Q-1.6 -2.2 0 0Z" transform={`rotate(${a + 18})`}
            fill={state === "todo" ? "currentColor" : LEAF} stroke={state === "todo" ? "none" : LEAF_DARK} strokeWidth="0.4" />
        ))}
      </g>
    </svg>
  );
}
