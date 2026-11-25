import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "system-ui", "sans-serif"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      transitionTimingFunction: {
        // Slight overshoot, for sliding tab highlights
        spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
        // Quick settle, no overshoot, for swipe snap-back
        swift: "cubic-bezier(0.25, 1, 0.5, 1)",
      },
      // Named, not arbitrary: tailwindcss-animate also defines duration-*/ease-*,
      // so `duration-[280ms]` is ambiguous and Tailwind warns on every build
      transitionDuration: {
        280: "280ms",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "pill-morph": {
          "0%":   { transform: "scaleX(0.88)", opacity: "0.6" },
          "100%": { transform: "scaleX(1)",    opacity: "1"   },
        },
        "pill-shine": {
          "from": { transform: "translateX(-100%)" },
          "to":   { transform: "translateX(300%)"  },
        },
        // Pomodoro: the glow behind a running timer, and a ringing kitchen timer's rattle
        breathe: {
          "0%, 100%": { opacity: "0.55", transform: "scale(0.94)" },
          "50%":      { opacity: "1",    transform: "scale(1.06)" },
        },
        "timer-ring": {
          "0%, 60%, 100%": { transform: "rotate(0deg)" },
          "8%":  { transform: "rotate(-8deg)" },
          "16%": { transform: "rotate(7deg)"  },
          "24%": { transform: "rotate(-6deg)" },
          "32%": { transform: "rotate(5deg)"  },
          "40%": { transform: "rotate(-3deg)" },
          "48%": { transform: "rotate(2deg)"  },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up":   "accordion-up 0.2s ease-out",
        "pill-morph":     "pill-morph 0.35s cubic-bezier(0.34,1.56,0.64,1) forwards",
        "pill-shine":     "pill-shine 0.7s ease 0.05s forwards",
        breathe:          "breathe 4.5s ease-in-out infinite",
        "timer-ring":     "timer-ring 1.1s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
