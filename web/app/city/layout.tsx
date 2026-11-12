import { Inter } from "next/font/google";

// Same type + viewport scale as /dispatcher (DESIGN_SYSTEM §1.2): 16px rem at 1280 → 24px at 1920.
const inter = Inter({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], display: "swap" });

export default function CityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={inter.className}>
      <style>{"html{font-size:clamp(14px,1.25vw,24px)}"}</style>
      {children}
    </div>
  );
}
