// ─── Rolling time digits ──────────────────────────────────────────────────────
// Sleek glass numerals (.sko-glass in sky.ts), with AM/PM and the seconds set
// beside them past a hairline. Each digit is a little reel that rolls to its
// next number, odometer-style — and in a blur when you drag through the day.

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const DISPLAY = '"SF Pro Display", -apple-system, system-ui, "Inter", sans-serif';

function Reel({ ch }: { ch: string }) {
  if (!/\d/.test(ch)) return <span className="sko-glass inline-block h-[1em] -translate-y-[0.04em] px-[0.03em] leading-[1em]">{ch}</span>;
  return (
    <span className="relative inline-block h-[1em] overflow-hidden" style={{ width: "1ch" }}>
      <span
        className="absolute inset-x-0 top-0 transition-transform duration-500 ease-[cubic-bezier(0.2,0.9,0.25,1)]"
        style={{ transform: `translateY(-${Number(ch)}em)` }}
      >
        {DIGITS.map((d) => <span key={d} className="sko-glass block h-[1em] text-center leading-[1em]">{d}</span>)}
      </span>
    </span>
  );
}

export function RollingTime({ date }: { date: Date }) {
  const h = date.getHours();
  const hm = `${h % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")}`;
  const ss = String(date.getSeconds()).padStart(2, "0");
  return (
    <time dateTime={date.toISOString()} className="inline-flex items-center gap-2 tabular-nums" style={{ fontFamily: DISPLAY }}>
      <span className="sr-only">{date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}</span>
      <span aria-hidden="true"
        className="sko-glass-glow flex text-[34px] font-extralight leading-none tracking-[-0.04em] sm:text-[38px]">
        {hm.split("").map((c, i) => <Reel key={`${hm.length}-${i}`} ch={c} />)}
      </span>
      <span aria-hidden="true" className="h-6 w-px bg-gradient-to-b from-transparent via-foreground/25 to-transparent" />
      <span aria-hidden="true" className="flex flex-col items-start gap-1 leading-none">
        <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-foreground/50">{h < 12 ? "am" : "pm"}</span>
        <span className="sko-glass-glow flex text-[14px] font-light tracking-[-0.02em] opacity-80">
          {ss.split("").map((c, i) => <Reel key={i} ch={c} />)}
        </span>
      </span>
    </time>
  );
}
