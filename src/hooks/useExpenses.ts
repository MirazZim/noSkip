import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { startOfMonth, endOfMonth, format, subDays, subMonths } from "date-fns";
import { CustomCategory } from "./useCustomCategories";

export interface SubCategory {
  id: string;
  label: string;
  emoji: string;
}

export interface ParentCategory {
  id: string;
  label: string;
  color: string;
  emoji: string;
  subcategories: SubCategory[];
}

export const EXPENSE_CATEGORIES: ParentCategory[] = [
  {
    id: "food-drinks",
    label: "Food & Drinks",
    color: "hsl(25, 85%, 55%)",
    emoji: "🍽️",
    subcategories: [
      { id: "groceries",      label: "Groceries",             emoji: "🛒" },
      { id: "dining-out",     label: "Dining Out",            emoji: "🍜" },
      { id: "street-food",    label: "Street Food / Snacks",  emoji: "🍿" },
      { id: "coffee-tea",     label: "Coffee / Tea",          emoji: "☕" },
      { id: "meal-delivery",  label: "Food Delivery",         emoji: "🛵" },
      { id: "drinks",         label: "Drinks",                emoji: "🥤" },
      { id: "breakfast",      label: "Breakfast",             emoji: "🍳" },
      { id: "lunch",          label: "Lunch",                 emoji: "🍱" },
      { id: "dinner",         label: "Dinner",                emoji: "🍛" },
      { id: "iftar-sehri",    label: "Iftar / Sehri",         emoji: "🌙" },
      { id: "fruits",         label: "Fruits",                emoji: "🍎" },
    ],
  },
  {
    id: "transport",
    label: "Transport",
    color: "hsl(210, 75%, 50%)",
    emoji: "🚗",
    subcategories: [
      { id: "rickshaw-cng",   label: "Rickshaw / CNG",        emoji: "🛺" },
      { id: "ride-share",     label: "Ride-share",            emoji: "🚖" },
      { id: "public-transit", label: "Bus / Public Transport", emoji: "🚌" },
      { id: "fuel",           label: "Fuel / Petrol",         emoji: "⛽" },
      { id: "vehicle-maint",  label: "Vehicle Maintenance",   emoji: "🔧" },
      { id: "parking",        label: "Parking",               emoji: "🅿️" },
      { id: "toll-fees",      label: "Toll / Highway Fees",   emoji: "🛣️" },
      { id: "driver-fees",    label: "Driver Salary / Fees",  emoji: "🧑‍✈️" },
      { id: "car-rental",     label: "Car Rental / Hire",     emoji: "🚙" },
      { id: "vehicle-tax",    label: "Vehicle Registration / Tax", emoji: "🪪" },
      { id: "car-wash",       label: "Car Wash",              emoji: "🧽" },
    ],
  },
  {
    id: "housing",
    label: "Housing",
    color: "hsl(160, 60%, 40%)",
    emoji: "🏠",
    subcategories: [
      { id: "rent",           label: "Rent",                  emoji: "🏘️" },
      { id: "electricity",    label: "Electricity / Gas / Water", emoji: "⚡" },
      { id: "internet",       label: "Internet / WiFi",       emoji: "📶" },
      { id: "home-maint",     label: "Home Maintenance",      emoji: "🪛" },
      { id: "household-sup",  label: "Household Supplies",    emoji: "🧹" },
      { id: "home-improvement", label: "Home Improvement",    emoji: "🔨" },
      { id: "furniture",      label: "Furniture",             emoji: "🛋️" },
      { id: "domestic-help",  label: "Domestic Help",         emoji: "🧑‍🍳" },
      { id: "laundry",        label: "Laundry / Dry Cleaning", emoji: "🧺" },
      { id: "gas-cylinder",   label: "Gas Cylinder (LPG)",    emoji: "🔥" },
      { id: "service-charge", label: "Building Service Charge", emoji: "🏢" },
      { id: "security-guard", label: "Security / Guard",      emoji: "💂" },
    ],
  },
  {
    id: "health",
    label: "Health & Fitness",
    color: "hsl(340, 70%, 55%)",
    emoji: "💊",
    subcategories: [
      { id: "doctor",         label: "Doctor / Consultation", emoji: "🩺" },
      { id: "medicine",       label: "Medicine / Pharmacy",   emoji: "💊" },
      { id: "lab-tests",      label: "Lab Tests",             emoji: "🧪" },
      { id: "gym",            label: "Gym / Fitness Center",  emoji: "🏋️" },
      { id: "mental-health",  label: "Mental Health",         emoji: "🧠" },
      { id: "hospital",       label: "Hospital / Surgery",    emoji: "🏥" },
      { id: "dental",         label: "Dental",                emoji: "🦷" },
      { id: "eye-care",       label: "Eye Care / Glasses",    emoji: "👓" },
    ],
  },
  {
    id: "shopping",
    label: "Shopping",
    color: "hsl(280, 65%, 55%)",
    emoji: "🛍️",
    subcategories: [
      { id: "clothing",       label: "Clothing / Apparel",    emoji: "👕" },
      { id: "gadgets",        label: "Electronics / Gadgets", emoji: "💻" },
      { id: "personal-care",  label: "Personal Care / Grooming", emoji: "🪥" },
      { id: "books-stat",     label: "Books / Stationery",    emoji: "📖" },
      { id: "household-item", label: "Household Items",       emoji: "🪴" },
      { id: "tailor",         label: "Tailor",                emoji: "🧵" },
      { id: "shoes",          label: "Shoes",                 emoji: "👟" },
      { id: "jewelry",        label: "Jewelry / Accessories", emoji: "💍" },
    ],
  },
  {
    id: "grooming",
    label: "Grooming",
    color: "hsl(320, 70%, 60%)",
    emoji: "💇",
    subcategories: [
      { id: "spa",            label: "Spa",                   emoji: "🧖" },
      { id: "salon",          label: "Salon",                 emoji: "💇" },
      { id: "manicure",       label: "Manicure",              emoji: "💅" },
      { id: "pedicure",       label: "Pedicure",              emoji: "🦶" },
      { id: "hair-treatment", label: "Hair Treatment",        emoji: "💆" },
      { id: "general-grooming", label: "General Grooming",    emoji: "✨" },
    ],
  },
  {
    id: "entertainment",
    label: "Entertainment",
    color: "hsl(45, 90%, 50%)",
    emoji: "🎮",
    subcategories: [
      { id: "streaming",      label: "Streaming Services",    emoji: "📺" },
      { id: "subscriptions",  label: "Subscriptions",         emoji: "🔔" },
      { id: "games",          label: "Games",                 emoji: "🕹️" },
      { id: "events",         label: "Events / Outings",      emoji: "🎟️" },
      { id: "hobbies",        label: "Hobbies",               emoji: "🎨" },
      { id: "turf-booking",   label: "Turf / Court Fees",   emoji: "⚽" },
      { id: "sports-activities", label: "Sports Activities",  emoji: "🎾" },
      { id: "sports-equipment", label: "Sports Equipment",    emoji: "🏀" },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    color: "hsl(140, 60%, 40%)",
    emoji: "💰",
    subcategories: [
      { id: "savings",        label: "Savings / Investment",  emoji: "🏦" },
      { id: "loan-repay",     label: "Loan Repayment",        emoji: "💳" },
      { id: "insurance",      label: "Insurance",             emoji: "🛡️" },
      { id: "tax-fees",       label: "Tax / Govt Fees",       emoji: "🏛️" },
      { id: "bank-charges",   label: "Bank Charges",          emoji: "🏧" },
      { id: "cash-withdrawal", label: "Cash Withdrawal",      emoji: "💵" },
      { id: "emergency-fund", label: "Emergency Fund",        emoji: "🚨" },
      { id: "credit-card-bill", label: "Credit Card Bill",    emoji: "💳" },
      { id: "wallet-fees",    label: "Mobile Wallet Fees",    emoji: "📲" },
      { id: "fines",          label: "Fines / Penalties",     emoji: "🧾" },
    ],
  },
  {
    id: "education",
    label: "Education",
    color: "hsl(195, 70%, 45%)",
    emoji: "📚",
    subcategories: [
      { id: "tuition",        label: "Tuition / Courses",     emoji: "🎓" },
      { id: "edu-books",      label: "Books / Materials",     emoji: "📕" },
      { id: "exam-fees",      label: "Exam Fees",             emoji: "📝" },
      { id: "private-tutor",  label: "Private Tutor / Coaching", emoji: "🧑‍🏫" },
    ],
  },
  {
    id: "social",
    label: "Social",
    color: "hsl(15, 80%, 55%)",
    emoji: "🤝",
    subcategories: [
      { id: "treat",          label: "Treat",                 emoji: "🍔" },
      { id: "party",          label: "Party",                 emoji: "🎉" },
      { id: "gifts",          label: "Gifts",                 emoji: "🎁" },
      { id: "charity",        label: "Charity / Donations",   emoji: "❤️" },
      { id: "social-outing",  label: "Social Outings",        emoji: "🥂" },
      { id: "religious-giving", label: "Religious / Festival Giving", emoji: "🕌" },
      { id: "zakat",          label: "Zakat",                 emoji: "🌙" },
      { id: "wedding-gifts",  label: "Wedding / Event Gifts", emoji: "💐" },
    ],
  },
  {
    id: "family",
    label: "Family Support",
    color: "hsl(355, 65%, 60%)",
    emoji: "👨‍👩‍👧",
    subcategories: [
      { id: "parents",        label: "Parents",               emoji: "👵" },
      { id: "siblings-relatives", label: "Siblings / Relatives", emoji: "👫" },
      { id: "family-emergency", label: "Family Emergencies",  emoji: "🆘" },
    ],
  },
  {
    id: "business",
    label: "Business",
    color: "hsl(220, 60%, 50%)",
    emoji: "💼",
    subcategories: [
      { id: "raw-materials",  label: "Raw Materials",         emoji: "📦" },
      { id: "delivery",       label: "Delivery / Shipping",   emoji: "🚚" },
      { id: "marketing",      label: "Marketing",             emoji: "📣" },
      { id: "tools-software", label: "Tools / Software",      emoji: "🖥️" },
      { id: "professional-services", label: "Professional Services", emoji: "👔" },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    color: "hsl(185, 65%, 45%)",
    emoji: "📱",
    subcategories: [
      { id: "mobile-data",    label: "Mobile Recharge / Data", emoji: "📱" },
      { id: "broadband",      label: "Broadband",             emoji: "🌐" },
      { id: "cable-tv",       label: "Cable TV / Dish",       emoji: "📡" },
    ],
  },
  {
    id: "personal-habits",
    label: "Personal Habits",
    color: "hsl(0, 60%, 50%)",
    emoji: "🚬",
    subcategories: [
      { id: "smoking",        label: "Smoking",               emoji: "🚬" },
      { id: "alcohol",        label: "Alcohol / Drinking",    emoji: "🍺" },
      { id: "weed",           label: "Weed",                  emoji: "🌿" },
      { id: "other-drugs",    label: "Other Substances",      emoji: "🌀" },
      { id: "gambling",       label: "Gambling / Betting",    emoji: "🎰" },
      { id: "other-habits",   label: "Other Habits",          emoji: "🔄" },
    ],
  },
  {
    id: "pets",
    label: "Pets",
    color: "hsl(35, 75%, 55%)",
    emoji: "🐾",
    subcategories: [
      { id: "pet-food",       label: "Pet Food",              emoji: "🍖" },
      { id: "veterinary",     label: "Veterinary",            emoji: "🏥" },
      { id: "pet-grooming",   label: "Pet Grooming",          emoji: "🛁" },
      { id: "pet-supplies",   label: "Pet Supplies",          emoji: "🦴" },
      { id: "pet-training",   label: "Pet Training",          emoji: "🎓" },
    ],
  },
  {
    id: "children",
    label: "Children",
    color: "hsl(170, 60%, 50%)",
    emoji: "👶",
    subcategories: [
      { id: "childcare",      label: "Childcare",             emoji: "🍼" },
      { id: "child-education", label: "Education",            emoji: "📚" },
      { id: "child-activities", label: "Activities",          emoji: "🎈" },
      { id: "child-supplies", label: "Supplies",              emoji: "🧸" },
      { id: "child-medical",  label: "Medical",               emoji: "💊" },
    ],
  },
  {
    id: "travel",
    label: "Travel",
    color: "hsl(200, 70%, 50%)",
    emoji: "✈️",
    subcategories: [
      { id: "accommodation",  label: "Accommodation",         emoji: "🏨" },
      { id: "travel-transport", label: "Transportation",      emoji: "🚆" },
      { id: "travel-activities", label: "Activities",         emoji: "🗺️" },
      { id: "travel-meals",   label: "Meals",                 emoji: "🍴" },
      { id: "visa-fees",      label: "Visa / Fees",           emoji: "📋" },
    ],
  },
  {
    id: "other",
    label: "Other",
    color: "hsl(220, 15%, 55%)",
    emoji: "❓",
    subcategories: [
      { id: "uncategorized",  label: "Uncategorized",         emoji: "❔" },
    ],
  },
];

export function parseCategoryValue(compound: string): {
  parentId: string;
  subId?: string;
} {
  const [parentId, subId] = compound.split(":");
  return { parentId, subId };
}

export function buildCategoryValue(parentId: string, subId?: string): string {
  return subId ? `${parentId}:${subId}` : parentId;
}

export function getParentCategory(parentId: string): ParentCategory | undefined {
  return EXPENSE_CATEGORIES.find((c) => c.id === parentId);
}

export function getCategoryColor(compound: string, customCategories?: CustomCategory[]): string {
  const { parentId } = parseCategoryValue(compound);
  const builtIn = getParentCategory(parentId)?.color;
  if (builtIn) return builtIn;
  if (customCategories) {
    const custom = customCategories.find((c) => c.name === compound);
    if (custom) return custom.color;
  }
  return "#64748b";
}

export function getParentLabel(compound: string): string {
  const { parentId } = parseCategoryValue(compound);
  return getParentCategory(parentId)?.label ?? compound;
}

export function getSubCategoryLabel(compound: string): string | undefined {
  const { parentId, subId } = parseCategoryValue(compound);
  if (!subId) return undefined;
  const parent = getParentCategory(parentId);
  return parent?.subcategories.find((s) => s.id === subId)?.label;
}

export function getSubCategoryEmoji(compound: string): string | undefined {
  const { parentId, subId } = parseCategoryValue(compound);
  const parent = getParentCategory(parentId);
  if (!parent) return undefined;
  if (subId) return parent.subcategories.find((s) => s.id === subId)?.emoji;
  return parent.emoji;
}

export function getCategoryDisplayLabel(compound: string): string {
  const parentLabel = getParentLabel(compound);
  const subLabel = getSubCategoryLabel(compound);
  return subLabel ? `${parentLabel} · ${subLabel}` : parentLabel;
}

export function isValidCategory(compound: string): boolean {
  const { parentId, subId } = parseCategoryValue(compound);
  const parent = getParentCategory(parentId);
  if (!parent) return false;
  if (!subId) return true;
  return parent.subcategories.some((s) => s.id === subId);
}

export interface Expense {
  id: string;
  amount: number;
  category: string;
  date: string;
  note: string | null;
  user_id: string;
  created_at: string;
  /** 'sms' rows come from the ingest-sms edge function (see useSmsImport). */
  origin?: "manual" | "sms";
  /** 'pending' = SMS-filed, category not yet confirmed. Still counts in totals. */
  review_status?: "pending" | "confirmed";
  sms_message_id?: string | null;
}

export interface Budget {
  id: string;
  amount: number;
  category: string;
  month: string;
  user_id: string;
  created_at: string;
}

export function useExpenses(month: Date) {
  const { user } = useAuth();
  const start = format(startOfMonth(month), "yyyy-MM-dd");
  const end = format(endOfMonth(month), "yyyy-MM-dd");

  return useQuery({
    queryKey: ["expenses", user?.id, start],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .gte("date", start)
        .lte("date", end)
        .order("date", { ascending: false });
      if (error) throw error;
      return data as Expense[];
    },
    enabled: !!user,
  });
}

/** Days of history the "most used" categories are counted over. */
export const TOP_CATEGORIES_DAYS = 90;

/** Your categories, most used first, counted over the last TOP_CATEGORIES_DAYS days. Feeds the quick-pick chips. */
export function useTopCategories() {
  const { user } = useAuth();
  const since = format(subDays(new Date(), TOP_CATEGORIES_DAYS), "yyyy-MM-dd");
  return useQuery({
    queryKey: ["expenses", user?.id, "top-categories", since],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("category")
        .gte("date", since)
        .limit(2000);
      if (error) throw error;
      return rankCategories((data ?? []).map((r) => r.category as string));
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
}

/** Most frequent first; ties keep the order first seen. Uncategorized never counts as a suggestion. */
export function rankCategories(categories: string[]): string[] {
  const counts = new Map<string, number>();
  for (const c of categories) {
    if (!c || c === "other:uncategorized") continue;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

export function usePrevMonthExpenses(month: Date) {
  const { user } = useAuth();
  const prev = subMonths(month, 1);
  const start = format(startOfMonth(prev), "yyyy-MM-dd");
  const end = format(endOfMonth(prev), "yyyy-MM-dd");

  return useQuery({
    queryKey: ["expenses", user?.id, start],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .gte("date", start)
        .lte("date", end);
      if (error) throw error;
      return data as Expense[];
    },
    enabled: !!user,
  });
}

export function useBudgets(month: Date) {
  const { user } = useAuth();
  const monthStr = format(startOfMonth(month), "yyyy-MM-dd");

  return useQuery({
    queryKey: ["budgets", user?.id, monthStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("budgets")
        .select("*")
        .eq("month", monthStr);
      if (error) throw error;
      return data as Budget[];
    },
    enabled: !!user,
  });
}

export function useAddExpense() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (expense: { amount: number; category: string; date: string; note?: string }) => {
      const { error } = await supabase.from("expenses").insert({
        ...expense,
        user_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
    },
  });
}

export function useDeleteExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
    },
  });
}

export function useUpdateExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (expense: { id: string; amount: number; category: string; date: string; note: string | null }) => {
      const { error } = await supabase
        .from("expenses")
        .update({
          amount: expense.amount,
          category: expense.category,
          date: expense.date,
          note: expense.note,
        })
        .eq("id", expense.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
    },
  });
}

export function useDeleteBudget() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("budgets").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
    },
  });
}

export function useUpsertBudget() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (budget: { amount: number; category: string; month: Date }) => {
      const monthStr = format(startOfMonth(budget.month), "yyyy-MM-dd");

      // Check if budget exists
      const { data: existing } = await supabase
        .from("budgets")
        .select("id")
        .eq("month", monthStr)
        .eq("category", budget.category)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from("budgets")
          .update({ amount: budget.amount })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("budgets").insert({
          amount: budget.amount,
          category: budget.category,
          month: monthStr,
          user_id: user!.id,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
    },
  });
}
