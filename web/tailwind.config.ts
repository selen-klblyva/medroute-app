import type { Config } from "tailwindcss";

// Design tokens (SPEC §12 + docs/design mockups).
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#D32F2F", dark: "#B71C1C", soft: "#FDECEC", line: "#F5C2C2" },
        success: { DEFAULT: "#1F9D6B", dark: "#177A53", soft: "#E6F6EF", line: "#BFE6D3" },
        warning: { DEFAULT: "#E08A00", soft: "#FFF4DC" },
        info: { DEFAULT: "#2563EB", soft: "#E8F0FE" },
        navy: { DEFAULT: "#0F1F3D", 800: "#16294D", 700: "#1E3560", 600: "#2A4473" },
        ink: { DEFAULT: "#1A2233", muted: "#5B6475", faint: "#8A93A5" },
        line: "#E5E9F0",
        surface: "#F5F7FB",
      },
      borderRadius: { card: "14px", btn: "10px" },
      boxShadow: {
        card: "0 2px 10px rgba(16, 24, 40, 0.06)",
        cta: "0 6px 16px rgba(211, 47, 47, 0.28)",
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
