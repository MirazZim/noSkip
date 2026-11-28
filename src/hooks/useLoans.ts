import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { format } from "date-fns";

export type LoanDirection = "borrowed" | "lent";

export interface Loan {
  id: string;
  user_id: string;
  person_name: string;
  amount: number;
  direction: LoanDirection;
  loan_date: string;        // when money actually moved
  due_date: string | null;  // when it should be paid back
  note: string | null;
  is_paid: boolean;
  paid_date: string | null; // when it was settled
  created_at: string;
}

const QK = ["loans"] as const;

// ─── People ───────────────────────────────────────────────────────────────────
// Loans are one row per loan, matched to a person only by name. These helpers
// let "ridu bhai" find "Ridu Bhai" so new money lands on the same person.

/** Case, spacing and punctuation don't make a different person. */
export function normalizePersonName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export interface LoanPerson {
  /** As first written on their most recent loan. */
  name: string;
  /** Open (unpaid) money owed in this direction, across all their loans. */
  open: number;
  /** How many unpaid loans that total is spread over. */
  openCount: number;
  /** Their most recent unpaid loan in this direction: new money is added to it. */
  openLoan: Loan | null;
}

/** Everyone you've had a loan with in this direction; people with money still open come first. */
export function loanPeople(loans: Loan[], direction: LoanDirection): LoanPerson[] {
  const byKey = new Map<string, LoanPerson & { last: string }>();
  for (const l of loans) {
    if (l.direction !== direction) continue;
    const key = normalizePersonName(l.person_name);
    if (!key) continue;
    const p = byKey.get(key) ?? { name: l.person_name.trim(), open: 0, openCount: 0, openLoan: null, last: "" };
    if (l.loan_date > p.last) { p.last = l.loan_date; p.name = l.person_name.trim(); }
    if (!l.is_paid) {
      p.open += Number(l.amount);
      p.openCount += 1;
      if (!p.openLoan || l.loan_date > p.openLoan.loan_date) p.openLoan = l;
    }
    byKey.set(key, p);
  }
  return [...byKey.values()]
    .sort((a, b) => Number(b.open > 0) - Number(a.open > 0) || b.last.localeCompare(a.last))
    .map(({ last: _last, ...p }) => p);
}

/** The person this typed name refers to, if you've lent to them before. */
export function findLoanPerson(people: LoanPerson[], typed: string): LoanPerson | null {
  const key = normalizePersonName(typed);
  return key ? people.find((p) => normalizePersonName(p.name) === key) ?? null : null;
}

// ─── Fetch ────────────────────────────────────────────────────────────────────

export function useLoans() {
  const { user } = useAuth();
  return useQuery({
    queryKey: QK,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loans")
        .select("*")
        .order("loan_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Loan[];
    },
    enabled: !!user,
  });
}

// ─── Add ──────────────────────────────────────────────────────────────────────
// CORRECT FINANCIAL LOGIC:
// Loans are asset/liability transfers, NOT income or expenses.
// They only affect cash balance through the net balance formula.
// We NEVER write to income or expense tables.

export function useAddLoan() {
  const qc = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (loan: {
      person_name: string;
      amount: number;
      direction: LoanDirection;
      loan_date: string;
      due_date?: string | null;
      note?: string | null;
    }) => {
      if (!user) throw new Error("Not authenticated");

      // Save the loan record — that's it!
      const { error } = await supabase.from("loans").insert({
        ...loan,
        user_id: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK });
    },
  });
}

// ─── Mark Paid ────────────────────────────────────────────────────────────────
// CORRECT FINANCIAL LOGIC:
// When a loan is marked paid, we simply update is_paid and paid_date.
// The net balance formula automatically adjusts because unpaid loans are filtered out.
// No income/expense entries needed.

export function useMarkLoanPaid() {
  const qc = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({ id, is_paid }: {
      id: string;
      is_paid: boolean;
    }) => {
      if (!user) throw new Error("Not authenticated");

      const today = format(new Date(), "yyyy-MM-dd");

      // Update the loan record — that's it!
      const { error } = await supabase
        .from("loans")
        .update({
          is_paid,
          paid_date: is_paid ? today : null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK });
    },
  });
}

/** Marks several loans paid (or open again) in one go: "Settle all" for a person, and its Undo. */
export function useSetLoansPaid() {
  const qc = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({ ids, is_paid }: { ids: string[]; is_paid: boolean }) => {
      if (!user) throw new Error("Not authenticated");
      if (!ids.length) return;
      const { error } = await supabase
        .from("loans")
        .update({ is_paid, paid_date: is_paid ? format(new Date(), "yyyy-MM-dd") : null })
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK });
    },
  });
}

// ─── Update ───────────────────────────────────────────────────────────────────
// CORRECT FINANCIAL LOGIC:
// Update the loan record directly. No income/expense manipulation needed.

export function useUpdateLoan() {
  const qc = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({
      id,
      updates,
    }: {
      id: string;
      updates: {
        person_name?: string;
        amount?: number;
        direction?: LoanDirection;
        loan_date?: string;
        due_date?: string | null;
        note?: string | null;
        is_paid?: boolean;
        paid_date?: string | null;
      };
    }) => {
      if (!user) throw new Error("Not authenticated");

      // Update the loan record — that's it!
      const { error } = await supabase
        .from("loans")
        .update(updates)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK });
    },
  });
}

// ─── Delete ───────────────────────────────────────────────────────────────────
// CORRECT FINANCIAL LOGIC:
// Delete from loans table only. No cleanup of income/expense entries needed.

export function useDeleteLoan() {
  const qc = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (loanId: string) => {
      if (!user) throw new Error("Not authenticated");

      // Delete the loan record — that's it!
      const { error } = await supabase.from("loans").delete().eq("id", loanId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QK });
    },
  });
}