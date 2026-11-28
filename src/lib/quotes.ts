// The Expenses page's quote of the day.
//
// *Asterisks* mark the phrase the card paints with its highlighter. They sit
// at word boundaries: one opens a word, one closes a word.

export interface Quote {
  text: string;
  author: string;
}

export const QUOTES: Quote[] = [
  { text: "Do not save what is left after spending, but *spend what is left after saving.*", author: "Warren Buffett" },
  { text: "A budget is telling your money *where to go* instead of wondering where it went.", author: "Dave Ramsey" },
  { text: "bro your bank account doesn't lie. every dumb purchase is still sitting there in the history. *own it and fix it* 💀", author: "Miraz Zim" },
  { text: "*Spend less than you make.* Always be saving something. Put it into a tax-deferred account. Over time it will amount to something.", author: "Charlie Munger" },
  { text: "It's not how much money you make, but *how much money you keep* and how hard it works for you.", author: "Robert Kiyosaki" },
  { text: "Beware of little expenses. *A small leak will sink a great ship.*", author: "Benjamin Franklin" },
  { text: "tracking your expenses isn't boring — it's finding out exactly which subscriptions are *quietly robbing you* every month fr", author: "Miraz Zim" },
  { text: "If you buy things you do not need, soon you will have to *sell things you need.*", author: "Warren Buffett" },
  { text: "A big part of financial freedom is having your heart and mind free from worry — and that starts with *tracking every expense.*", author: "Suze Orman" },
  { text: "You must gain control over your money or the lack of it will *forever control you.*", author: "Dave Ramsey" },
  { text: "no cap, the most glow-up you can have in your 20s is knowing *where every single taka actually went*", author: "Miraz Zim" },
  { text: "An expense is something that takes money out of your pocket. *Know every single one of them.*", author: "Robert Kiyosaki" },
  { text: "If you want to change the fruits, you will first have to *change the roots* — starting with your spending.", author: "T. Harv Eker" },
  { text: "Chains of habit are too light to be felt until they are *too heavy to be broken* — especially spending habits.", author: "Warren Buffett" },
  { text: "that 'small' daily expense you're not tracking? *multiply it by 365.* now you see the villain 📊", author: "Miraz Zim" },
  { text: "We buy things we don't need with money we don't have to *impress people we don't like.*", author: "Dave Ramsey" },
  { text: "Rich people manage their money well. *Poor people mismanage their money well.*", author: "T. Harv Eker" },
  { text: "you're not broke, you just have 6 active subscriptions, daily takeout, and zero budget. that's a you problem with *a spreadsheet solution*", author: "Miraz Zim" },
  { text: "I have nothing to say to people trying to figure out how to spend more. I only talk to people who want to *spend less.*", author: "Charlie Munger" },
  { text: "The only way to permanently take control of your financial life is to fix the root problem — *unconscious spending.*", author: "Suze Orman" },
  { text: "Wealth consists not in having great possessions, but in *having few wants.*", author: "Epictetus" },
  { text: "every time you log an expense you're choosing to be the *main character* of your own financial story. NPC behaviour is just not logging it 💀", author: "Miraz Zim" },
  { text: "The rich focus on their asset columns while everyone else focuses on their income. *Watch your expenses.*", author: "Robert Kiyosaki" },
  { text: "Financial peace isn't the acquisition of stuff. It's learning to *live on less than you make.*", author: "Dave Ramsey" },
  { text: "An investment in knowledge *pays the best interest* — but only if you're not drowning in unnecessary expenses first.", author: "Benjamin Franklin" },
  { text: "the villain era is cutting the stuff you don't need and watching your savings actually move. it's giving *financial plot twist* 📈", author: "Miraz Zim" },
  { text: "It's not about how much money you make, but *how much money you keep.*", author: "Warren Buffett" },
  { text: "lowkey the most powerful thing you can do today is open this app and actually look at what you spent last week. *scary but necessary.*", author: "Miraz Zim" },
  { text: "Spend less than you earn — always. It is *the one rule that never fails.*", author: "Charlie Munger" },
  { text: "A small daily expense, untracked, is *the quiet thief* of every big financial goal.", author: "Dave Ramsey" },
];

/** Today's quote: one per day of the year, round the list. */
export function quoteOfTheDay(now = new Date()): number {
  const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86_400_000);
  return dayOfYear % QUOTES.length;
}

export interface QuoteWord {
  word: string;
  /** Inside the highlighted phrase. */
  mark: boolean;
}

/** The quote as words, each knowing whether the highlighter covers it. */
export function parseQuote(text: string): QuoteWord[] {
  let marking = false;
  return text.trim().split(/\s+/).map((raw) => {
    let word = raw;
    if (word.startsWith("*")) {
      marking = true;
      word = word.slice(1);
    }
    const closes = word.endsWith("*");
    if (closes) word = word.slice(0, -1);
    const out = { word, mark: marking };
    if (closes) marking = false;
    return out;
  });
}

export const plainQuote = (text: string) => text.replace(/\*/g, "");

// Each author has a colour: it tints the card's light, the highlighter and
// the wax seal.
const AUTHOR_HUES: Record<string, string> = {
  "Warren Buffett": "#f5b544",
  "Dave Ramsey": "#34d399",
  "Charlie Munger": "#38bdf8",
  "Robert Kiyosaki": "#a78bfa",
  "Benjamin Franklin": "#fb923c",
  "Suze Orman": "#f472b6",
  "T. Harv Eker": "#2dd4bf",
  Epictetus: "#818cf8",
  "Miraz Zim": "#e879f9",
};

export const authorHue = (author: string) => AUTHOR_HUES[author] ?? "#94a3b8";

/** "Warren Buffett" → "WB", "T. Harv Eker" → "TE", "Epictetus" → "E". */
export function authorSeal(author: string): string {
  const words = author.replace(/\./g, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}
