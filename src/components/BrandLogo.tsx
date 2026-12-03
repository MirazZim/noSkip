import type { CSSProperties } from "react";
import { Zap } from "lucide-react";
import NeonLogo from "@/components/NeonLogo";

// Heat map from the glowing rim to the dark core of each stroke: pink rim, cyan glow, deep blue core.
const NEON_COLORS = ["#ffc9f4", "#ea6fe0", "#d351b6", "#a6f3fa", "#6fd6f7", "#5aaef0", "#2b4bb8", "#121646"];
// Where the drifting hot spot isn't, the sign rests in this purple.
const NEON_BASE = "#a855f7";
const SCRIPT_FONT = "'Yellowtail', cursive"; // loaded in index.html

let webgl2: boolean | undefined;
function supportsWebGL2() {
  if (webgl2 === undefined) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      webgl2 = !!gl;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      webgl2 = false;
    }
  }
  return webgl2;
}

// The zap keeps its pulsing glow (noskip-zap keyframes), retinted to the sign's pink
// by overriding --primary on the icon alone, whatever the app theme.
const zap = (
  <Zap
    className="h-[16px] w-[16px] shrink-0 text-primary fill-primary"
    style={{ "--primary": "305 75% 68%", animation: "noskip-zap 2s ease-in-out infinite" } as CSSProperties}
  />
);

/** The NoSkip wordmark: the zap plus "NoSkip" as a script neon sign that heats up under the cursor. */
export function BrandLogo() {
  if (!supportsWebGL2()) {
    return (
      <span className="flex items-center gap-1.5 text-[22px] leading-none" style={{ fontFamily: SCRIPT_FONT, color: NEON_BASE }}>
        {zap}
        NoSkip
      </span>
    );
  }

  return (
    <span className="flex items-center">
      {zap}
      {/* The canvas leaves room around the word for the glow, so pull it in toward the zap. */}
      <span className="relative block h-[46px] w-[96px] -mr-1.5">
        <NeonLogo
          text="NoSkip"
          fontFamily={SCRIPT_FONT}
          fontWeight={400}
          scale={0.86}
          colors={NEON_COLORS}
          baseColor={NEON_BASE}
          heat={0.5}
          radius={1.5}
          softness={0.25}
          swell={0.1}
          idle="drift"
          speed={2}
          igniteOnClick
        />
      </span>
    </span>
  );
}
