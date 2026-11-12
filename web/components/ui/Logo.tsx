/* eslint-disable @next/next/no-img-element */
/** Official logo files from docs/design (copied to /public) — never redrawn. */
export function Logo({ className = "h-9" }: { className?: string }) {
  return <img src="/logo.png" alt="MedRoute" className={`w-auto ${className}`} />;
}

export function LogoIcon({ className = "h-8" }: { className?: string }) {
  return <img src="/logo-icon.png" alt="MedRoute" className={`w-auto ${className}`} />;
}
