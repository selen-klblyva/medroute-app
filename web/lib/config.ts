export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
/** Shared polling interval (SPEC R7: 1.5 s, no WebSocket). */
export const POLL_MS = Number(process.env.NEXT_PUBLIC_POLL_MS) || 1500;
/** All clocks show Baku time (UTC+4) whatever the laptop timezone: canonical 09:41 stays 09:41. */
export const BAKU_TZ = "Asia/Baku";

export type DemoRole = "dispatcher" | "hospital" | "crew" | "admin";

// Demo accounts created by backend/app/seed.py. Passwords come from the repo-root .env.
export const DEMO_ACCOUNTS: Record<DemoRole, { email: string; password: string; home: string }> = {
  dispatcher: {
    email: "dispatcher@medroute.demo",
    password: process.env.NEXT_PUBLIC_DEMO_PASSWORD_DISPATCHER || "",
    home: "/dispatcher",
  },
  hospital: {
    email: "hospital@medroute.demo",
    password: process.env.NEXT_PUBLIC_DEMO_PASSWORD_HOSPITAL || "",
    home: "/hospital",
  },
  crew: {
    email: "crew@medroute.demo",
    password: process.env.NEXT_PUBLIC_DEMO_PASSWORD_CREW || "",
    home: "/crew",
  },
  // Admin: incident audit + the hidden /demo panel (no sidebar link to /demo).
  admin: {
    email: "admin@medroute.demo",
    password: process.env.NEXT_PUBLIC_DEMO_PASSWORD_ADMIN || "",
    home: "/history",
  },
};
