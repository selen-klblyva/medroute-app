import { Inter } from "next/font/google";

// DESIGN_SYSTEM §1.2: Inter with latin-ext (ə ğ ı ş ç ö ü İ).
const inter = Inter({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], display: "swap" });

/**
 * The whole dashboard scales with the viewport so proportions match docs/design/03 (1280×720):
 * 16px rem at 1280 → 24px at 1920, ≈17px at 1366. Scoped to /dispatcher (style unmounts on leave).
 */
export default function DispatcherLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={inter.className}>
      <style>{"html{font-size:clamp(14px,1.25vw,24px)}"}</style>
      {children}
    </div>
  );
}
