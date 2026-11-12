import Constants from "expo-constants";

/**
 * API base URL. EXPO_PUBLIC_API_URL (mobile/.env) wins; otherwise use the IP of the
 * machine running Metro (the laptop) on port 8000 — works on a phone in Expo Go
 * without extra config. Falls back to localhost for web/simulators.
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return host ? `http://${host}:8000` : "http://localhost:8000";
}

export const API_URL = resolveApiUrl();
/** Shared polling interval (SPEC R7: 1.5 s, no WebSocket). */
export const POLL_MS = Number(process.env.EXPO_PUBLIC_POLL_MS) || 1500;

export const CITIZEN_ACCOUNT = {
  email: "citizen@medroute.demo",
  password: process.env.EXPO_PUBLIC_DEMO_PASSWORD_CITIZEN || "",
};
