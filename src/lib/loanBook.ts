import { differenceInCalendarDays, parseISO } from "date-fns";
import type { Loan, LoanDirection } from "@/hooks/useLoans";
import { normalizePersonName } from "@/hooks/useLoans";
import { providerLabel } from "@/hooks/useSmsImport";

// The Loans tab thinks in people, not rows: every loan to "Ridu bhai",
// "ridu bhai" or "Ridu Bhai" lands on one card with one balance. Pure
// functions, so the grouping, ageing and note parsing are unit-tested.

// ─── Notes ────────────────────────────────────────────────────────────────────

export interface TopUp {
  amount: number;
  date: string;          // yyyy-MM-dd
  source: string | null; // "City Bank"
}

export interface ParsedNote {
  /** What the person wrote, minus the machine lines. */
  text: string | null;
  /** "+150 on 2026-11-27 (city_bank)" lines, added when an SMS was moved onto this loan. */
  topUps: TopUp[];
  /** Created from an SMS ("… · from SMS"). */
  fromSms: boolean;
  /** Where the money went out from, for SMS loans ("City Bank"). */
  via: string | null;
  /** The SMS marker line exactly as stored, so saving an edit keeps it. */
  smsLine: string | null;
}

const TOP_UP = /^\+(\d+(?:\.\d+)?) on (\d{4}-\d{2}-\d{2})(?: \((.+)\))?$/;
const SMS_LINE = /(?:^| · )from SMS$/;
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** "CITY BANK · city_bank" → "City Bank": provider names made readable, repeats dropped. */
function viaOf(smsLine: string): string | null {
  const parts = smsLine.replace(SMS_LINE, "").split(" · ").map((p) => p.trim()).filter(Boolean);
  const seen = new Map<string, string>();
  for (const p of parts) {
    const label = providerLabel(p);
    const k = key(label);
    const prev = seen.get(k);
    // Prefer the nicely cased spelling over SHOUTING or snake_case
    if (!prev || prev === prev.toUpperCase()) seen.set(k, label);
  }
  return [...seen.values()].join(" · ") || null;
}

export function parseLoanNote(note: string | null | undefined): ParsedNote {
  const topUps: TopUp[] = [];
  const rest: string[] = [];
  let smsLine: string | null = null;
  for (const raw of (note ?? "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(TOP_UP);
    if (m) topUps.push({ amount: Number(m[1]), date: m[2], source: m[3] ? providerLabel(m[3]) : null });
    else if (!smsLine && SMS_LINE.test(line)) smsLine = line;
    else rest.push(line);
  }
  return {
    text: rest.join("\n") || null,
    topUps,
    fromSms: !!smsLine,
    via: smsLine ? viaOf(smsLine) : null,
    smsLine,
  };
}

/** The reverse of parseLoanNote: what's stored in loans.note. */
export function buildLoanNote({ text, topUps, smsLine }: Pick<ParsedNote, "text" | "topUps" | "smsLine">): string | null {
  const lines = [
    smsLine,
    text?.trim() || null,
    ...topUps.map((t) => `+${t.amount} on ${t.date}${t.source ? ` (${t.source})` : ""}`),
  ].filter((l): l is string => !!l);
  return lines.length ? lines.join("\n") : null;
}

// ─── People ───────────────────────────────────────────────────────────────────

export interface LoanEntry {
  loan: Loan;
  note: ParsedNote;
  /** The amount first lent, before any top-ups were added onto this loan. */
  base: number;
}

export interface PersonGroup {
  key: string;
  name: string;
  direction: LoanDirection;
  entries: LoanEntry[]; // newest first
  total: number;
  /** Oldest loan_date in the group: how long this has been going on. */
  since: string;
  /** Days since `since`. */
  ageDays: number;
  /** Earliest due date among the loans, if any. */
  nextDue: string | null;
  /** Negative = overdue by that many days. null = no due date. */
  dueInDays: number | null;
  /** Latest paid_date (settled groups). */
  lastPaid: string | null;
  /** Number of individual movements: loans plus top-ups. */
  movements: number;
}

export interface LoanBook {
  owedToMe: PersonGroup[];
  iOwe: PersonGroup[];
  settled: PersonGroup[];
  owedToMeTotal: number;
  iOweTotal: number;
  overdue: number;
}

function toEntry(loan: Loan): LoanEntry {
  const note = parseLoanNote(loan.note);
  const added = note.topUps.reduce((s, t) => s + t.amount, 0);
  const amount = Number(loan.amount);
  return { loan, note, base: added > 0 && added < amount ? amount - added : amount };
}

function group(loans: Loan[], today: Date, settled: boolean): PersonGroup[] {
  const map = new Map<string, Loan[]>();
  for (const l of loans) {
    const k = `${l.direction}:${normalizePersonName(l.person_name) || l.id}`;
    map.set(k, [...(map.get(k) ?? []), l]);
  }
  return [...map].map(([k, ls]) => {
    const sorted = [...ls].sort((a, b) => b.loan_date.localeCompare(a.loan_date) || (b.created_at ?? "").localeCompare(a.created_at ?? ""));
    const since = sorted.reduce((min, l) => (l.loan_date < min ? l.loan_date : min), sorted[0].loan_date);
    const dues = sorted.map((l) => l.due_date).filter((d): d is string => !!d).sort();
    const paid = sorted.map((l) => l.paid_date).filter((d): d is string => !!d).sort();
    const entries = sorted.map(toEntry);
    return {
      key: k,
      name: sorted[0].person_name.trim(),
      direction: sorted[0].direction,
      entries,
      total: sorted.reduce((s, l) => s + Number(l.amount), 0),
      since,
      ageDays: Math.max(0, differenceInCalendarDays(today, parseISO(since))),
      nextDue: settled ? null : dues[0] ?? null,
      dueInDays: settled || !dues[0] ? null : differenceInCalendarDays(parseISO(dues[0]), today),
      lastPaid: paid[paid.length - 1] ?? null,
      movements: entries.reduce((n, e) => n + 1 + e.note.topUps.length, 0),
    };
  });
}

/** Open groups: overdue first (most overdue on top), then the biggest balances. */
const byUrgency = (a: PersonGroup, b: PersonGroup) => {
  const ao = a.dueInDays !== null && a.dueInDays < 0 ? a.dueInDays : 1;
  const bo = b.dueInDays !== null && b.dueInDays < 0 ? b.dueInDays : 1;
  return ao - bo || b.total - a.total;
};

export function buildLoanBook(loans: Loan[], today = new Date()): LoanBook {
  const open = loans.filter((l) => !l.is_paid);
  const owedToMe = group(open.filter((l) => l.direction === "lent"), today, false).sort(byUrgency);
  const iOwe = group(open.filter((l) => l.direction === "borrowed"), today, false).sort(byUrgency);
  const settled = group(loans.filter((l) => l.is_paid), today, true)
    .sort((a, b) => (b.lastPaid ?? "").localeCompare(a.lastPaid ?? ""));
  return {
    owedToMe,
    iOwe,
    settled,
    owedToMeTotal: owedToMe.reduce((s, g) => s + g.total, 0),
    iOweTotal: iOwe.reduce((s, g) => s + g.total, 0),
    overdue: [...owedToMe, ...iOwe].filter((g) => g.dueInDays !== null && g.dueInDays < 0).length,
  };
}

/** A steady colour per person, so Ridu is always the same hue. */
export function personHue(name: string): number {
  let h = 0;
  for (const ch of normalizePersonName(name)) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}

/** Two letters for the avatar: "Ridu bhai" → "RB", "Ammmu" → "AM". */
export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean);
  if (!words.length) return "•";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
