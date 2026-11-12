import { API_URL, CITIZEN_ACCOUNT } from "./config";

// Session lives in memory for the demo. It is (re)created by loginCitizen() on the
// start screen, and transparently on a 401 (page refresh on a deep route, backend
// restart, re-seed): one shared login at a time, then the request is retried once.
let token: string | null = null;
let loginInFlight: Promise<{ full_name: string }> | null = null;

const LOGIN_PATH = "/auth/login";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function rawFetch<T>(path: string, init: RequestInit, timeoutMs: number, authToken: string | null): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        const body = await res.json();
        if (typeof body.detail === "string") detail = body.detail;
      } catch {
        /* non-JSON body */
      }
      throw new ApiError(res.status, detail || `HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, timeoutMs = 6000): Promise<T> {
  const sentToken = token;
  try {
    return await rawFetch<T>(path, init, timeoutMs, sentToken);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || path === LOGIN_PATH) throw e;
    // Another request may already have refreshed the token; only log in if it is unchanged.
    if (token === sentToken) await loginCitizen();
    return rawFetch<T>(path, init, timeoutMs, token);
  }
}

export function loginCitizen(): Promise<{ full_name: string }> {
  if (!loginInFlight) {
    loginInFlight = doLogin().finally(() => {
      loginInFlight = null;
    });
  }
  return loginInFlight;
}

async function doLogin(): Promise<{ full_name: string }> {
  if (!CITIZEN_ACCOUNT.password) throw new ApiError(0, "EXPO_PUBLIC_DEMO_PASSWORD_CITIZEN missing");
  const data = await rawFetch<{ access_token: string; user: { full_name: string } }>(
    LOGIN_PATH,
    {
      method: "POST",
      body: JSON.stringify({ email: CITIZEN_ACCOUNT.email, password: CITIZEN_ACCOUNT.password }),
    },
    6000,
    null,
  );
  token = data.access_token;
  return data.user;
}
