import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./hooks/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: "#080B12", secondary: "#101621", card: "#141D2B", elevated: "#1A2536" },
        accent: { lime: "#C7F464", cyan: "#38D9F5", wicket: "#FF4D5E", amber: "#F5B83D" },
        ink: { primary: "#F4F7FB", secondary: "#8995A8", muted: "#5C687C" },
        line: { DEFAULT: "#1E293B", strong: "#2C3B52" },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-barlow-condensed)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 0 0 rgba(255,255,255,0.03) inset, 0 8px 24px -12px rgba(0,0,0,0.65)",
        lime: "0 0 0 1px rgba(199,244,100,0.35), 0 8px 24px -8px rgba(199,244,100,0.25)",
      },
      keyframes: {
        shimmer: { "0%": { backgroundPosition: "-200% 0" }, "100%": { backgroundPosition: "200% 0" } },
      },
      animation: { shimmer: "shimmer 1.8s linear infinite" },
    },
  },
  plugins: [],
};

export default config;
