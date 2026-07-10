import type { Config } from "tailwindcss";

// Token warna & tipografi ngikut DESIGN_BRIEF.md (light theme, nuansa TikTok).
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        pink: { 500: "#FF0050", 400: "#FF2D78" },
        magenta: "#EC1E63",
        cyan: "#25F4EE",
        purple: "#7B2FF7",
        ink: "#14101F",
        slate: "#5B5670",
        "bg-soft": "#FDF3F8",
        line: "#F0E9F2",
        success: "#22C55E",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-sora)", "var(--font-inter)", "sans-serif"],
      },
      boxShadow: {
        pink: "0 10px 40px -10px rgba(255,0,80,0.35)",
        "pink-lg": "0 18px 60px -12px rgba(255,0,80,0.45)",
        cyan: "0 10px 40px -10px rgba(37,244,238,0.35)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-18px)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        float: "float 8s ease-in-out infinite",
        "float-slow": "float 11s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
