import { Inter } from "next/font/google";

// DESIGN_SYSTEM §1.2: Inter with latin-ext (ə ğ ı ş ç ö ü İ).
const inter = Inter({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], display: "swap" });

/** Same viewport scale as /dispatcher: 16px rem at 1280 → 24px at 1920, ≈17px at 1366. */
export default function HospitalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={inter.className}>
      <style>{"html{font-size:clamp(14px,1.25vw,24px)}"}</style>
      {children}
    </div>
  );
}
