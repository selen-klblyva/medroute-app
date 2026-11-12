import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], display: "swap" });

/** Crew panel is mobile-first: 16px rem on phones, viewport-scaled like the other portals on desktop. */
export default function CrewLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={inter.className}>
      <style>{"html{font-size:16px}@media (min-width:1024px){html{font-size:clamp(14px,1.25vw,24px)}}"}</style>
      {children}
    </div>
  );
}
