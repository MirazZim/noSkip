// The colour that liquid glass refracts. Four soft light blobs drift slowly
// behind the page (radial gradients, not filters, so it stays cheap on
// phones), with a fine grain on top so the glass reads as a real material.
// `mood` tints the strongest blob.

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

const blob = (color: string, strength: number) =>
  `radial-gradient(closest-side, color-mix(in srgb, ${color} ${Math.round(strength * 100)}%, transparent), transparent)`;

export function LiquidBackdrop({ mood = "#8b5cf6" }: { mood?: string }) {
  return (
    <div aria-hidden className="lg-backdrop absolute inset-0 overflow-hidden">
      <div
        className="lg-blob absolute -left-[18vw] -top-[22vh] h-[75vh] w-[75vh] rounded-full"
        style={{ background: blob("hsl(var(--primary))", 0.34), animation: "lgDriftA 26s ease-in-out infinite" }}
      />
      <div
        className="lg-blob absolute -right-[20vw] top-[8vh] h-[80vh] w-[80vh] rounded-full transition-[background] duration-1000"
        style={{ background: blob(mood, 0.4), animation: "lgDriftB 32s ease-in-out infinite" }}
      />
      <div
        className="lg-blob absolute -bottom-[30vh] left-[10vw] h-[70vh] w-[70vh] rounded-full"
        style={{ background: blob("#38bdf8", 0.24), animation: "lgDriftC 38s ease-in-out infinite" }}
      />
      <div
        className="lg-blob absolute bottom-[10vh] right-[18vw] h-[42vh] w-[42vh] rounded-full"
        style={{ background: blob("#a855f7", 0.22), animation: "lgDriftA 30s ease-in-out infinite reverse" }}
      />
      {/* Grain, so the glass has a surface */}
      <div className="absolute inset-0 opacity-[0.035] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
    </div>
  );
}
