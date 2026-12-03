import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme, THEMES } from "@/contexts/ThemeContext";
import LineSpiral from "./LineSpiral";

const COLORS = ["#f2f5ff", "#7fb2ff", "#2f6bff"];

// The animated spiral behind every signed-in page. Mounted once in App (not in
// AppLayout) so the WebGL context and intro survive page switches. It sits at
// z -10 in the root stacking context, above the body's background colour and
// below everything else; AppLayout's root is transparent so it shows through.
export function AppBackground() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { pathname } = useLocation();
  if (!user || pathname.startsWith("/admin") || pathname === "/auth") return null;
  const dark = THEMES.find((t) => t.id === theme)?.dark ?? true;

  return (
    // Blurred a little past the viewport edges so the blur doesn't leave a soft dark frame.
    // Rendered at low resolution: under a 6px blur the extra pixels wouldn't show.
    <div aria-hidden className="pointer-events-none fixed -inset-6 -z-10 blur-[6px]">
      <LineSpiral
        colors={COLORS}
        lines={5}
        layers={3}
        twist={1}
        speed={1}
        spin={0.2}
        streaks={0.6}
        glow={0.6}
        mouseInteraction
        clickBurst
        colorSpread={1}
        colorSpeed={0.15}
        direction="clockwise"
        thickness={1}
        warp={0.5}
        depth={1}
        blur={1.5}
        brightness={1}
        grain={0}
        fade={0}
        variation={0}
        opacity={1}
        intro
        mouseStrength={0}
        lightMode={!dark}
        dpr={0.4}
        maxFps={30}
      />
    </div>
  );
}
