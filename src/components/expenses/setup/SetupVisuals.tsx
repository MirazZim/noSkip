import type { ReactNode, SVGProps } from "react";
import { AlertTriangle, Check, ChevronDown, Globe, MessageSquare, Play } from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Setup visuals ────────────────────────────────────────────────────────────
// Small drawings of the screens a setup step happens on (Google Apps Script,
// Google's permission pages, iOS Shortcuts), with a pulsing dot on what to tap.
// They depict other apps, so they keep those apps' own colours in either theme.

/** A numbered vertical timeline. */
export function Steps({ children }: { children: ReactNode }) {
  return <ol className="space-y-6">{children}</ol>;
}

export function Step({ n, title, done, last, children, visual }: {
  n: number; title: ReactNode; done?: boolean; last?: boolean; children?: ReactNode; visual?: ReactNode;
}) {
  return (
    <li className="relative flex gap-3.5">
      {!last && <span aria-hidden className="absolute bottom-[-24px] left-[13px] top-9 w-px bg-border" />}
      <span className={cn(
        "relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-4 ring-card",
        done ? "bg-emerald-500 text-white" : "bg-foreground text-background",
      )}>
        {done ? <Check className="h-3.5 w-3.5" /> : n}
      </span>
      <div className="min-w-0 flex-1 space-y-2.5 pt-1">
        <p className="text-sm font-semibold leading-5">{title}</p>
        {children && <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">{children}</div>}
        {visual}
      </div>
    </li>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-[1.6rem] items-center justify-center rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground shadow-[0_1.5px_0_hsl(var(--border))]">
      {children}
    </kbd>
  );
}

/** The pulsing "tap here" dot. */
export function Tap({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute flex h-3 w-3", className ?? "-right-1 -top-1")}>
      <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
      <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
    </span>
  );
}

/** One connected source: an app tile, a name and how it's doing. */
export type Health = "ok" | "wait" | "off";

export function StatusDot({ health }: { health: Health }) {
  return (
    <span className={cn(
      "inline-block h-2 w-2 shrink-0 rounded-full",
      health === "ok" ? "bg-emerald-500 shadow-[0_0_0_3px_rgb(16_185_129/0.18)]"
        : health === "wait" ? "bg-amber-500 shadow-[0_0_0_3px_rgb(245_158_11/0.18)]"
        : "bg-muted-foreground/40",
    )} />
  );
}

export function SourceHeader({ tile, title, health, status, detail, action }: {
  tile: ReactNode; title: string; health: Health; status: string; detail?: string; action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      {tile}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <StatusDot health={health} />
          <span className="truncate">{status}</span>
        </p>
        {detail && <p className="truncate pl-3.5 text-[11px] text-muted-foreground/70">{detail}</p>}
      </div>
      {action}
    </div>
  );
}

/** "Live" with a beating dot, or a quiet "Not connected". */
export function LivePill({ live }: { live: boolean }) {
  return live ? (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75 motion-safe:animate-ping" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
      </span>
      Live
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
      Off
    </span>
  );
}

/** One import source in the row: its status, and a toggle for its setup steps below the row. */
export function SourceCard({ tile, title, health, status, detail, blurb, selected, onToggle, glow }: {
  tile: ReactNode; title: string; health: Health; status: string; detail?: string; blurb: string;
  selected: boolean; onToggle: () => void;
  glow: string;   // the app's own colour, as a soft light behind its icon
}) {
  return (
    <div className={cn(
      "relative flex flex-col overflow-hidden rounded-[22px] border bg-card/70 backdrop-blur-xl transition-all duration-300",
      "shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04)] hover:-translate-y-0.5 hover:shadow-lg",
      selected ? "border-foreground/25 shadow-lg" : "border-border/60",
    )}>
      <div aria-hidden className="pointer-events-none absolute -left-10 -top-12 h-36 w-36 rounded-full opacity-[0.18] blur-3xl"
        style={{ background: glow }} />
      <div className="relative flex-1 space-y-3 p-4">
        <SourceHeader tile={tile} title={title} health={health} status={status} detail={detail}
          action={health === "ok" ? <LivePill live /> : undefined} />
        <p className="text-xs leading-relaxed text-muted-foreground">{blurb}</p>
      </div>
      <button
        onClick={onToggle}
        aria-expanded={selected}
        className={cn(
          "relative flex items-center justify-between border-t border-border/50 px-4 py-2.5 text-xs font-semibold transition-colors",
          selected ? "bg-foreground/[0.05]" : "hover:bg-foreground/[0.03]",
          health === "off" && !selected && "text-emerald-600 dark:text-emerald-400",
        )}
      >
        {health === "off" ? "Set it up" : "Setup steps"}
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", selected && "rotate-180")} />
      </button>
    </div>
  );
}

export function GmailTile({ className }: { className?: string }) {
  return (
    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/5", className)}>
      <GmailLogo className="h-5 w-5" />
    </span>
  );
}

export function MessagesTile({ className }: { className?: string }) {
  return (
    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#5ff777] to-[#14c235] shadow-sm", className)}>
      <MessageSquare className="h-5 w-5 fill-white text-white" />
    </span>
  );
}

export function GmailLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 36" aria-hidden {...props}>
      <path fill="#4285F4" d="M3.3 36h7.6V17.5L0 9.4v23.3C0 34.5 1.5 36 3.3 36z" />
      <path fill="#34A853" d="M37.1 36h7.6c1.8 0 3.3-1.5 3.3-3.3V9.4l-10.9 8.1z" />
      <path fill="#FBBC04" d="M37.1 3.4v14.1L48 9.4V5c0-4.1-4.7-6.4-7.9-4z" />
      <path fill="#EA4335" d="M10.9 17.5V3.4L24 13.2l13.1-9.8v14.1L24 27.3z" />
      <path fill="#C5221F" d="M0 5v4.4l10.9 8.1V3.4L7.9 1C4.7-1.4 0 .9 0 5z" />
    </svg>
  );
}

// ─── Google Apps Script ───────────────────────────────────────────────────────

/** A small desktop browser window. */
export function MockWindow({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-black/10 bg-white text-[11px] text-[#202124] shadow-sm", className)}>
      <div className="flex items-center gap-1.5 border-b border-black/[0.06] bg-[#f1f3f4] px-3 py-1.5">
        <span className="h-2 w-2 rounded-full bg-[#ff5f57]" />
        <span className="h-2 w-2 rounded-full bg-[#febc2e]" />
        <span className="h-2 w-2 rounded-full bg-[#28c840]" />
        <span className="ml-2 truncate text-[10px] text-[#5f6368]">{title}</span>
      </div>
      {children}
    </div>
  );
}

function CodeLines({ lines, tone }: { lines: string[]; tone: "old" | "new" }) {
  return (
    <div className="flex font-mono text-[10.5px] leading-[1.7]">
      <div className="select-none border-r border-black/[0.06] px-2 py-1.5 text-right text-[#9aa0a6]">
        {lines.map((_, i) => <div key={i}>{i + 1}</div>)}
      </div>
      <div className="min-w-0 flex-1 overflow-hidden px-2.5 py-1.5">
        {lines.map((l, i) => (
          <div key={i} className={cn("truncate whitespace-pre",
            tone === "old" ? "text-[#80868b] line-through decoration-[#d93025]/70" : i === 0 ? "text-[#188038]" : "text-[#1967d2]")}>
            {l || " "}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Replace Google's sample code with the copied script, rather than pasting inside it. */
export function PasteMock() {
  return (
    <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
      <MockWindow title="Untitled project · Code.gs">
        <CodeLines tone="old" lines={["function myFunction() {", "", "}"]} />
        <p className="border-t border-black/[0.06] bg-[#fce8e6] px-2.5 py-1 text-[10px] font-medium text-[#c5221f]">
          Google's sample: select it all and replace it
        </p>
      </MockWindow>
      <div className="flex items-center justify-center gap-1 text-muted-foreground sm:flex-col">
        <Kbd>Ctrl A</Kbd><span className="text-[10px]">then</span><Kbd>Ctrl V</Kbd>
      </div>
      <MockWindow title="Untitled project · Code.gs" className="ring-2 ring-emerald-500/60">
        <CodeLines tone="new" lines={["/**  NoSkip: import bank alert emails", "const NOSKIP_KEY = 'nsk_…';", "function install() {"]} />
        <p className="border-t border-black/[0.06] bg-[#e6f4ea] px-2.5 py-1 text-[10px] font-medium text-[#137333]">
          Starts with /** · then <span className="font-mono">Ctrl S</span> to save
        </p>
      </MockWindow>
    </div>
  );
}

/** The editor toolbar: install picked, then Run. */
export function RunMock() {
  return (
    <MockWindow title="script.google.com">
      <div className="flex items-center gap-1 overflow-hidden px-2.5 py-2 text-[11px]">
        <span className="px-1 text-[#5f6368]">↶</span>
        <span className="px-1 text-[#5f6368]">↷</span>
        <span className="mx-1 h-4 w-px bg-black/10" />
        <span className="relative flex items-center gap-1 rounded-md bg-[#e8f0fe] px-2 py-1 font-medium text-[#1967d2]">
          <Play className="h-3 w-3 fill-current" /> Run
          <Tap />
        </span>
        <span className="px-2 py-1 text-[#5f6368]">Debug</span>
        <span className="flex items-center gap-1 rounded-md border-2 border-emerald-500/70 px-2 py-0.5 font-medium">
          install <ChevronDown className="h-3 w-3 text-[#5f6368]" />
        </span>
        <span className="ml-auto hidden px-2 text-[#5f6368] sm:inline">Execution log</span>
      </div>
    </MockWindow>
  );
}

/** Google's two permission screens. */
export function ConsentMock() {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <MockWindow title="accounts.google.com">
        <div className="space-y-2 px-3 py-2.5">
          <AlertTriangle className="h-5 w-5 fill-[#d93025] text-white" />
          <p className="text-[12px] font-medium leading-tight">Google hasn't verified this app</p>
          <p className="text-[10px] text-[#5f6368]">The developer is you: it's your own script.</p>
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[10px] text-[#5f6368] underline">Advanced</span>
            <span className="rounded bg-[#4285f4] px-2 py-0.5 text-[9px] font-semibold text-white opacity-50">BACK TO SAFETY</span>
          </div>
          <span className="relative inline-block rounded bg-emerald-500/10 px-1 text-[10px] text-[#1a0dab] underline">
            Go to Untitled project (unsafe)
            <Tap />
          </span>
        </div>
      </MockWindow>
      <MockWindow title="accounts.google.com">
        <div className="space-y-1.5 px-3 py-2.5">
          <p className="text-[12px] font-medium leading-tight">Select what Untitled project can access</p>
          <span className="relative flex items-center gap-2 rounded-md bg-emerald-500/10 px-1.5 py-1 font-medium">
            <CheckBox /> Select all
            <Tap className="-right-1 top-1/2 -translate-y-1/2" />
          </span>
          {["Gmail", "Connect to an external service", "Run when you are not present"].map((t) => (
            <span key={t} className="flex items-center gap-2 px-1.5 text-[10px] text-[#5f6368]">
              <CheckBox /> {t}
            </span>
          ))}
          <div className="flex justify-end pt-1">
            <span className="relative rounded-full bg-[#0b57d0] px-3 py-1 text-[10px] font-medium text-white">
              Continue
              <Tap />
            </span>
          </div>
        </div>
      </MockWindow>
    </div>
  );
}

function CheckBox() {
  return (
    <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] bg-[#0b57d0]">
      <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
    </span>
  );
}

/** What a good first run prints. */
export function LogMock() {
  const rows = [
    ["Info", "200 NoSkip: Tk 850 · Foodpanda → Food Delivery"],
    ["Info", "200 NoSkip: Tk 240 already came in by SMS"],
    ["Info", "NoSkip Gmail import is on."],
  ];
  return (
    <MockWindow title="Execution log">
      <div className="space-y-0.5 px-2.5 py-2 font-mono text-[10px]">
        {rows.map(([lvl, msg]) => (
          <div key={msg} className="flex gap-2">
            <span className="shrink-0 text-[#1967d2]">{lvl}</span>
            <span className="truncate text-[#137333]">{msg}</span>
          </div>
        ))}
      </div>
    </MockWindow>
  );
}

// ─── iOS Shortcuts ────────────────────────────────────────────────────────────

/** A small iPhone sheet in iOS dark mode. */
export function MockPhone({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-[18px] border border-white/10 bg-black p-2.5 text-[11px] text-white shadow-sm", className)}>
      <p className="mb-2 text-center text-[11px] font-semibold">{title}</p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function IosRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("relative flex items-center gap-2 rounded-[10px] bg-[#1c1c1e] px-2.5 py-2", className)}>{children}</div>;
}

/** Token pills, the way Shortcuts shows variables. */
function Token({ children, tone = "blue" }: { children: ReactNode; tone?: "blue" | "plain" }) {
  return (
    <span className={cn("rounded-md px-1.5 py-0.5 text-[10px] font-medium",
      tone === "blue" ? "bg-[#0a84ff]/20 text-[#64b5ff]" : "bg-white/10 text-white")}>
      {children}
    </span>
  );
}

/** Automation → Message → "Message Contains". */
export function TriggerMock() {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <MockPhone title="New Automation">
        <IosRow>
          <MessagesTile className="h-6 w-6 rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5" />
          <span className="flex-1 font-medium">Message</span>
          <span className="text-white/40">›</span>
          <Tap className="right-2 top-1/2 -translate-y-1/2" />
        </IosRow>
        <IosRow className="opacity-40"><span className="flex-1">Email</span><span>›</span></IosRow>
      </MockPhone>
      <MockPhone title="When I get a message">
        <IosRow>
          <span className="flex-1 text-white/60">Message Contains</span>
          <Token>TrxID</Token>
        </IosRow>
        <p className="px-1 pt-0.5 text-[10px] leading-snug text-white/50">
          One automation per word. Make 4:
        </p>
        <div className="flex flex-wrap gap-1 px-1">
          {["TrxID", "TxnID", "BDT", "Tk"].map((w) => <Token key={w} tone="plain">{w}</Token>)}
        </div>
      </MockPhone>
    </div>
  );
}

/** Run Immediately, notifications off. */
export function RunImmediatelyMock() {
  return (
    <MockPhone title="Automation" className="sm:max-w-[260px]">
      <IosRow className="opacity-50"><span className="flex-1">Run After Confirmation</span></IosRow>
      <IosRow>
        <span className="flex-1 font-medium">Run Immediately</span>
        <Check className="h-3.5 w-3.5 text-[#0a84ff]" strokeWidth={3} />
        <Tap className="right-7 top-1/2 -translate-y-1/2" />
      </IosRow>
      <IosRow>
        <span className="flex-1">Notify When Run</span>
        <span className="flex h-4 w-7 items-center rounded-full bg-white/20 p-0.5"><span className="h-3 w-3 rounded-full bg-white" /></span>
      </IosRow>
    </MockPhone>
  );
}

/** The one action: Get Contents of URL. */
export function UrlActionMock() {
  return (
    <MockPhone title="Do">
      <IosRow className="flex-wrap gap-1.5">
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#0a84ff]"><Globe className="h-3 w-3" /></span>
        <span>Get contents of</span>
        <Token>URL</Token>
      </IosRow>
      <div className="space-y-1 rounded-[10px] bg-[#1c1c1e] px-2.5 py-2 text-[10px]">
        <div className="flex items-center justify-between"><span className="text-white/60">Method</span><Token tone="plain">POST</Token></div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-white/60">Header</span>
          <span className="flex gap-1"><Token tone="plain">x-noskip-key</Token><Token tone="plain">your key</Token></span>
        </div>
        <div className="flex items-center justify-between"><span className="text-white/60">Request Body</span><Token tone="plain">JSON</Token></div>
        <div className="flex items-center justify-between gap-2 pl-2">
          <span className="font-mono text-white/80">text</span><Token>Shortcut Input · Content</Token>
        </div>
        <div className="flex items-center justify-between gap-2 pl-2">
          <span className="font-mono text-white/80">sender</span><Token>Shortcut Input · Sender</Token>
        </div>
      </div>
    </MockPhone>
  );
}

/** The notification you get when it works. */
export function NotificationMock() {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-[#2c2c2e]/95 px-3 py-2.5 text-white shadow-sm sm:max-w-[320px]">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#ff4f8b] to-[#5856d6] text-[11px] font-bold">✓</span>
      <div className="min-w-0 flex-1">
        <p className="flex justify-between text-[10px] text-white/60"><span>SHORTCUTS</span><span>now</span></p>
        <p className="truncate text-[11px] font-medium">NoSkip: Tk 120 · Foodpanda → Food Delivery</p>
      </div>
    </div>
  );
}
