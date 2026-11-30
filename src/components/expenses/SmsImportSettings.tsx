import { useState, type ReactNode } from "react";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { ArrowRight, Check, Copy, KeyRound, Loader2, Pencil, Receipt, Trash2, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SettingsGroup } from "@/components/settings/SettingsSection";
import { CategorySelector } from "@/components/expenses/AddExpenseDialog";
import { PasteSms } from "@/components/expenses/ReviewQueueDialog";
import { GmailSetup, SetupPanel, useGmailHealth } from "@/components/expenses/GmailImportSettings";
import {
  GmailTile, MessagesTile, NotificationMock, RunImmediatelyMock, SourceCard, Step, Steps, StatusDot,
  TriggerMock, UrlActionMock, type Health,
} from "@/components/expenses/setup/SetupVisuals";
import { EXPENSE_CATEGORIES, getCategoryDisplayLabel } from "@/hooks/useExpenses";
import { useCustomCategories } from "@/hooks/useCustomCategories";
import {
  AUTO_CONFIRM_AFTER, openReviewQueue,
  useCreateIngestKey, useIngestKeys, useLastSms, usePendingExpenses, useReviewSms,
  useMerchantRules, useUpdateMerchantRule, useDeleteMerchantRule,
  type MerchantRule,
} from "@/hooks/useSmsImport";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ingest-sms`;
const QUIET_AFTER_DAYS = 14;

function CopyField({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); toast.success(`${label} copied`); }
    catch { toast.error("Couldn't copy"); }
  };
  return (
    <div className={cn("flex items-center gap-2 rounded-xl px-3 py-2", secret ? "bg-emerald-500/10 ring-1 ring-emerald-500/30" : "bg-muted/60")}>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-xs text-foreground">{value}</p>
      </div>
      <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={copy} aria-label={`Copy ${label}`}>
        <Copy className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

/** How the iPhone Shortcut is doing, for its card and the overview. */
function useSmsHealth(): { health: Health; status: string; detail?: string } {
  const { data: last } = useLastSms("sms");
  const { data: keys = [] } = useIngestKeys();
  if (!last) {
    return keys.some((k) => k.channel === "shortcut")
      ? { health: "wait", status: "Waiting for the first SMS" }
      : { health: "off", status: "Not set up" };
  }
  const at = parseISO(last.created_at);
  return {
    health: Date.now() - at.getTime() < QUIET_AFTER_DAYS * 86_400_000 ? "ok" : "wait",
    status: `Last SMS ${formatDistanceToNow(at, { addSuffix: true })}`,
    detail: [last.merchant, last.amount ? `${last.currency} ${last.amount}` : null].filter(Boolean).join(" · ") || undefined,
  };
}

export function SmsImportSettings() {
  return (
    <>
      <ImportOverview />
      <ImportSources />
      <SettingsGroup className="px-4 py-3 sm:px-5">
        <PasteSms bare />
      </SettingsGroup>
      <MerchantRulesCard />
    </>
  );
}

// ─── How it works ─────────────────────────────────────────────────────────────

function ImportOverview() {
  const sms = useSmsHealth();
  const gmail = useGmailHealth();
  const { data: pending = [] } = usePendingExpenses();
  const { data: review = [] } = useReviewSms();
  const waiting = pending.length + review.length;

  const source = (tile: ReactNode, name: string, health: Health) => (
    <div className="flex items-center gap-2 rounded-xl bg-foreground/[0.04] py-1.5 pl-1.5 pr-2.5">
      {tile}
      <span className="text-xs font-medium">{name}</span>
      <StatusDot health={health} />
    </div>
  );
  const arrow = (
    <span aria-hidden className="flex items-center text-muted-foreground/60">
      <span className="h-px w-3 bg-gradient-to-r from-transparent to-current sm:w-6" />
      <ArrowRight className="-ml-1 h-3.5 w-3.5" />
    </span>
  );
  const node = (icon: ReactNode, name: string, note: string) => (
    <div className="flex min-w-0 flex-col items-center gap-1 text-center">
      {icon}
      <span className="text-xs font-semibold">{name}</span>
      <span className="text-[10px] leading-tight text-muted-foreground">{note}</span>
    </div>
  );

  return (
    <SettingsGroup>
      <div className="space-y-4 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold">Payments log themselves</p>
          <p className="text-xs text-muted-foreground">
            Every bank and bKash/Nagad alert is read and filed as an expense. You only confirm shops NoSkip hasn't learned yet.
          </p>
        </div>

        <div className="flex items-center justify-between gap-1.5 rounded-2xl border border-border/60 bg-background/40 p-3 sm:gap-3 sm:p-4">
          <div className="flex flex-col gap-1.5">
            {source(<MessagesTile className="h-7 w-7 rounded-lg [&_svg]:h-4 [&_svg]:w-4" />, "SMS", sms.health)}
            {source(<GmailTile className="h-7 w-7 rounded-lg [&_svg]:h-3.5 [&_svg]:w-3.5" />, "Gmail", gmail.health)}
          </div>
          {arrow}
          {node(
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground text-background shadow-sm">
              <Zap className="h-5 w-5 fill-current" />
            </span>,
            "NoSkip", "reads amount & shop",
          )}
          {arrow}
          {node(
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Receipt className="h-5 w-5" />
            </span>,
            "Expenses", "learns your categories",
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {waiting > 0 ? <><b className="text-foreground">{waiting}</b> waiting for you to confirm</> : "Nothing waiting. You're all caught up."}
          </p>
          <Button variant="outline" size="sm" className="shrink-0 rounded-xl" onClick={openReviewQueue}>
            Review queue
          </Button>
        </div>
      </div>
    </SettingsGroup>
  );
}

// ─── The two sources, side by side ────────────────────────────────────────────

type Source = "sms" | "gmail";

function ImportSources() {
  const sms = useSmsHealth();
  const gmail = useGmailHealth();
  // Until you choose, a source that isn't set up shows its steps
  const [chosen, setChosen] = useState<Source | null | undefined>(undefined);
  const open = chosen !== undefined ? chosen : sms.health === "off" ? "sms" : gmail.health === "off" ? "gmail" : null;
  const toggle = (s: Source) => setChosen(open === s ? null : s);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <SourceCard
          tile={<MessagesTile />} title="iPhone SMS" {...sms}
          blurb="A Shortcut sends each bank and wallet SMS to NoSkip the moment it arrives."
          selected={open === "sms"} onToggle={() => toggle("sms")}
        />
        <SourceCard
          tile={<GmailTile />} title="Gmail" {...gmail}
          blurb="Bank alert emails arrive within a minute, even with your phone off."
          selected={open === "gmail"} onToggle={() => toggle("gmail")}
        />
      </div>
      {open === "sms" && <IphoneSetup />}
      {open === "gmail" && <GmailSetup />}
    </>
  );
}

// ─── iPhone Shortcut ──────────────────────────────────────────────────────────

function IphoneSetup() {
  const { health } = useSmsHealth();
  const { data: keys = [] } = useIngestKeys();
  const createKey = useCreateIngestKey();
  const shortcutKey = keys.find((k) => k.channel === "shortcut") ?? null;
  const [madeKey, setMadeKey] = useState<string | null>(null);

  const makeKey = async () => {
    try {
      setMadeKey(await createKey.mutateAsync("shortcut"));
      toast.success("Key made", { description: "Copy it into the Shortcut's header now: it's only shown once" });
    } catch {
      toast.error("Couldn't make a key. Try again.");
    }
  };

  return (
    <SetupPanel title="Set up iPhone SMS" note="5 minutes, once, in the Shortcuts app. OTPs and promos are never stored.">
            <Steps>
              <Step n={1} title="Make an automation for messages" visual={<TriggerMock />}>
                <p>
                  Open <b className="text-foreground">Shortcuts → Automation → +</b> and pick{" "}
                  <b className="text-foreground">Message</b>. Set <i>Message Contains</i> to <code>TrxID</code>. iOS matches one
                  word per automation, so repeat this for <code>TxnID</code>, <code>BDT</code> and <code>Tk</code>.
                </p>
              </Step>

              <Step n={2} title="Let it run by itself" visual={<RunImmediatelyMock />}>
                <p>Choose <b className="text-foreground">Run Immediately</b> and turn off <i>Notify When Run</i>.</p>
              </Step>

              <Step n={3} title="Send the SMS to NoSkip" visual={<UrlActionMock />}>
                <p>
                  Add the action <b className="text-foreground">Get Contents of URL</b>. Fill it in with the values below,
                  and a <b className="text-foreground">JSON</b> body with <code>text</code> = <i>Shortcut Input → Content</i> and{" "}
                  <code>sender</code> = <i>Shortcut Input → Sender</i>.
                </p>
                <div className="space-y-1.5">
                  <CopyField label="URL" value={ENDPOINT} />
                  <CopyField label="Header name" value="x-noskip-key" />
                  {madeKey ? (
                    <CopyField label="Header value · your key, shown once" value={madeKey} secret />
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2">
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 flex-1">
                        {shortcutKey
                          ? `Header value: your key from ${format(parseISO(shortcutKey.created_at), "d MMM yyyy")}. Lost it? A new one replaces it.`
                          : "Header value: your private key."}
                      </span>
                      <Button size="sm" variant={shortcutKey ? "outline" : "default"} className="h-7 rounded-lg"
                        onClick={makeKey} disabled={createKey.isPending}>
                        {createKey.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {shortcutKey ? "Make a new key" : "Make my key"}
                      </Button>
                    </div>
                  )}
                </div>
              </Step>

              <Step n={4} last done={health === "ok"} title="Test it once" visual={<NotificationMock />}>
                <p>
                  Tap <b className="text-foreground">▶</b> once by hand and allow network access, or iOS stops it with
                  "interrupted". Optional: add <b className="text-foreground">Get Dictionary Value</b> <code>message</code> →{" "}
                  <b className="text-foreground">Show Notification</b> to see each payment as it's filed.
                </p>
              </Step>
            </Steps>
    </SetupPanel>
  );
}

// ─── Learned merchant rules ───────────────────────────────────────────────────

function MerchantRulesCard() {
  const { data: rules = [], isLoading } = useMerchantRules();

  return (
    <SettingsGroup>
      <div className="space-y-3 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold">Merchant rules</p>
          <p className="text-xs text-muted-foreground">
            Learned from your confirmations. A merchant is auto-filed after {AUTO_CONFIRM_AFTER} confirms of the same category.
          </p>
        </div>
        {isLoading ? null : rules.length === 0 ? (
          <p className="text-sm text-muted-foreground">No rules yet. Confirm a few payments and they'll appear here.</p>
        ) : (
          <div className="divide-y divide-border/50 rounded-2xl border border-border/60">
            {rules.map((r) => <RuleRow key={r.id} rule={r} />)}
          </div>
        )}
      </div>
    </SettingsGroup>
  );
}

function RuleRow({ rule }: { rule: MerchantRule }) {
  const update = useUpdateMerchantRule();
  const remove = useDeleteMerchantRule();
  const { data: customCategories = [] } = useCustomCategories();
  const [editing, setEditing] = useState(false);
  const [pattern, setPattern] = useState(rule.pattern);
  const allNames = [...EXPENSE_CATEGORIES.map((c) => c.id), ...customCategories.map((c) => c.name)];

  const save = async (patch: Partial<MerchantRule>, ok?: string) => {
    try { await update.mutateAsync({ id: rule.id, ...patch }); if (ok) toast.success(ok); }
    catch { toast.error("Couldn't update rule"); }
  };

  const status =
    rule.action === "ignore" ? { text: "Ignored", cls: "bg-muted text-muted-foreground" }
    : rule.always_ask ? { text: "Always asks", cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400" }
    : rule.auto_confirm ? { text: "Auto", cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" }
    : { text: `${rule.confirm_count}/${AUTO_CONFIRM_AFTER}`, cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400" };

  return (
    <div className="space-y-2 px-3 py-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="flex items-center gap-1">
              <Input
                value={pattern} onChange={(e) => setPattern(e.target.value)}
                className="h-8 font-mono text-xs" autoFocus
              />
              <Button
                size="icon" variant="ghost" className="h-8 w-8"
                onClick={async () => {
                  if (!pattern.trim()) return;
                  await save({ pattern }, "Pattern updated");
                  setEditing(false);
                }}
                aria-label="Save pattern"
              >
                <Check className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon" variant="ghost" className="h-8 w-8"
                onClick={() => { setPattern(rule.pattern); setEditing(false); }}
                aria-label="Cancel"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <>
              <p className="truncate text-sm font-semibold">{rule.label ?? rule.pattern}</p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">matches "{rule.pattern}"</p>
            </>
          )}
        </div>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", status.cls)}>{status.text}</span>
        {!editing && (
          <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => setEditing(true)} aria-label="Edit pattern">
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        )}
        <Button
          size="icon" variant="ghost" className="h-7 w-7 shrink-0 hover:bg-rose-500/10"
          onClick={async () => {
            try { await remove.mutateAsync(rule.id); toast.success("Rule deleted"); }
            catch { toast.error("Couldn't delete rule"); }
          }}
          aria-label="Delete rule"
        >
          <Trash2 className="h-3.5 w-3.5 text-rose-500" />
        </Button>
      </div>

      {rule.action === "categorize" ? (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <CategorySelector
              value={rule.category}
              onChange={(c) => c && c !== rule.category &&
                save({ category: c, confirm_count: AUTO_CONFIRM_AFTER, auto_confirm: !rule.always_ask },
                  `Now filed as ${getCategoryDisplayLabel(c)}`)}
              customCategories={customCategories}
              allNames={allNames}
              onCategoryCreated={() => {}}
            />
          </div>
          <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
            Always ask
            <Switch
              checked={rule.always_ask}
              onCheckedChange={(v) =>
                save({ always_ask: v, auto_confirm: !v && rule.confirm_count >= AUTO_CONFIRM_AFTER })}
            />
          </label>
        </div>
      ) : (
        <button
          className="text-[11px] text-muted-foreground hover:text-foreground"
          onClick={() => save({ action: "categorize", confirm_count: 0, auto_confirm: false }, "Will ask again")}
        >
          Stop ignoring. Ask me next time.
        </button>
      )}
    </div>
  );
}
