import { API_URL } from "./config";

const TOKEN_KEY = "medroute.token";
const USER_KEY = "medroute.user";

export type SessionUser = { id: number; email: string; full_name: string; role: string };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function getToken(): string | null {
  return typeof window === "undefined" ? null : sessionStorage.getItem(TOKEN_KEY);
}

export function getUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as SessionUser) : null;
}

export function saveSession(token: string, user: SessionUser) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}

/** `tokenOverride`: an explicit token (e.g. the /demo admin session) instead of this tab's session. */
export async function apiFetch<T>(path: string, init: RequestInit = {}, tokenOverride?: string | null): Promise<T> {
  const token = tokenOverride ?? getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      /* non-JSON error body */
    }
    // Session gone or expired: drop this tab's session (callers redirect to /login).
    if (res.status === 401 && tokenOverride === undefined) clearSession();
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export async function login(email: string, password: string) {
  const data = await requestToken(email, password);
  saveSession(data.access_token, data.user);
  return data.user;
}

/** Log in without touching the shared session (used by /demo to keep its own admin token). */
export function requestToken(email: string, password: string) {
  return apiFetch<{ access_token: string; user: SessionUser }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  }, "");
}
