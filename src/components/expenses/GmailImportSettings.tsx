import { useState, type ReactNode } from "react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { Check, Copy, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SettingsGroup } from "@/components/settings/SettingsSection";
import { useCreateIngestKey, useDeleteIngestKey, useIngestKeys, useLastSms } from "@/hooks/useSmsImport";
import {
  ConsentMock, Kbd, LogMock, PasteMock, RunMock, Step, Steps, type Health,
} from "./setup/SetupVisuals";
// The script lives in docs/ (readable on its own, and the manual setup in
// docs/sms-auto-import.md uses it too); here its URL and key are filled in.
import SCRIPT_TEMPLATE from "../../../docs/gmail-import.gs?raw";

const ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ingest-sms`;
const NEW_SCRIPT_URL = "https://script.google.com/create";

const buildScript = (key: string) =>
  SCRIPT_TEMPLATE.split("__NOSKIP_URL__").join(ENDPOINT).split("__NOSKIP_KEY__").join(key);

/**
 * Copies text that is still being made. Safari only allows a clipboard write
 * inside the tap itself, so the write starts now with the text as a promise.
 */
async function copyWhenReady(text: Promise<string>) {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      return;
    } catch {
      // Chrome before 2024 doesn't take a promise here: fall through
    }
  }
  await navigator.clipboard.writeText(await text);
}

/** How the Gmail import is doing, for this card and the overview. */
export function useGmailHealth(): { health: Health; status: string; detail?: string } {
  const { data: keys = [] } = useIngestKeys();
  const { data: last } = useLastSms("email");
  const key = keys.find((k) => k.channel === "gmail");
  if (!key) return { health: "off", status: "Not set up" };
  if (!last) return { health: "wait", status: "Waiting for the first bank email" };
  return {
    health: "ok",
    status: `Last email ${formatDistanceToNow(parseISO(last.created_at), { addSuffix: true })}`,
    detail: [last.merchant, last.amount ? `${last.currency} ${last.amount}` : null].filter(Boolean).join(" · ") || undefined,
  };
}

/** The Gmail setup steps, shown under the row of import sources. */
export function GmailSetup() {
  const { data: keys = [] } = useIngestKeys();
  const { health } = useGmailHealth();
  const createKey = useCreateIngestKey();
  const deleteKey = useDeleteIngestKey();
  const [copied, setCopied] = useState(false);
  const [script, setScript] = useState<string | null>(null);
  const gmailKey = keys.find((k) => k.channel === "gmail") ?? null;

  const copyScript = async () => {
    // A fresh key each time: any older copy of the script stops working
    const made = createKey.mutateAsync("gmail").then(buildScript);
    try {
      await copyWhenReady(made);
      setScript(await made);
      setCopied(true);
      toast.success("Script copied", { description: "Step 2: open Google Apps Script and paste it" });
    } catch {
      try {
        setScript(await made);
        toast.error("Couldn't copy. Tap Copy again.");
      } catch {
        toast.error("Couldn't make the script. Try again.");
      }
    }
  };

  const copyAgain = async () => {
    if (!script) return;
    try { await navigator.clipboard.writeText(script); setCopied(true); toast.success("Script copied"); }
    catch { toast.error("Couldn't copy"); }
  };

  const disconnect = async () => {
    if (!gmailKey) return;
    try {
      await deleteKey.mutateAsync(gmailKey.id);
      setScript(null);
      setCopied(false);
      toast.success("Gmail import turned off", {
        description: "Also delete the project at script.google.com so it stops checking.",
      });
    } catch {
      toast.error("Couldn't turn it off");
    }
  };

  return (
    <SetupPanel
      title="Set up Gmail"
      note="2 minutes, once, on a computer"
      footer={gmailKey && (
        <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground hover:text-rose-500"
          onClick={disconnect} disabled={deleteKey.isPending}>
          Turn off Gmail import
        </Button>
      )}
    >
            <Steps>
              <Step n={1} done={copied} title="Copy your script">
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" className="rounded-xl" onClick={copyScript} disabled={createKey.isPending}>
                    {createKey.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      : copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : gmailKey ? "Copy a new script" : "Copy setup script"}
                  </Button>
                  {script && !copied && (
                    <Button size="sm" variant="outline" className="rounded-xl" onClick={copyAgain}>Copy again</Button>
                  )}
                </div>
                <p>
                  It holds your private import key, so don't share it.
                  {gmailKey && " A new copy replaces the old one, which stops working."}
                </p>
              </Step>

              <Step n={2} title="Paste it into Google Apps Script" visual={<PasteMock />}>
                <Button asChild size="sm" variant="outline" className="rounded-xl">
                  <a href={NEW_SCRIPT_URL} target="_blank" rel="noreferrer">
                    Open Google Apps Script <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </Button>
                <p>
                  Use the Gmail that gets your bank alerts. Replace the sample code: <Kbd>Ctrl A</Kbd>, then{" "}
                  <Kbd>Ctrl V</Kbd>, then <Kbd>Ctrl S</Kbd> to save. On a Mac, use <Kbd>⌘</Kbd> instead of Ctrl.
                </p>
              </Step>

              <Step n={3} title="Press Run and allow access" visual={<div className="space-y-2"><RunMock /><ConsentMock /></div>}>
                <p>
                  With <b className="text-foreground">install</b> picked, press <b className="text-foreground">▶ Run</b>.
                  Google warns that it hasn't checked the app; that's because it's your own script. Choose{" "}
                  <b className="text-foreground">Advanced → Go to Untitled project</b>, then{" "}
                  <b className="text-foreground">Select all → Continue</b>.
                </p>
              </Step>

              <Step n={4} last done={health === "ok"} title="Done" visual={<LogMock />}>
                <p>
                  The log lists each bank email it sent. From now on it checks every minute, and the dot above turns green
                  with the next bank email. It reads only City Bank emails (citybankplc.com, thecitybank.com) and labels
                  them "NoSkip" in Gmail.
                </p>
              </Step>
            </Steps>
    </SetupPanel>
  );
}

/** A full-width panel of setup steps. */
export function SetupPanel({ title, note, footer, children }: {
  title: string; note: string; footer?: ReactNode; children: ReactNode;
}) {
  return (
    <SettingsGroup className="animate-in fade-in slide-in-from-top-1 duration-200">
      <div className="space-y-5 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">{note}</p>
        </div>
        {children}
        {footer && <div className="flex justify-end border-t border-border/50 pt-3">{footer}</div>}
      </div>
    </SettingsGroup>
  );
}
