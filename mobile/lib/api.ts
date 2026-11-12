import { API_URL, CITIZEN_ACCOUNT } from "./config";

// Session lives in memory for the demo (re-login happens on the start screen).
let token: string | null = null;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, timeoutMs = 6000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

export async function loginCitizen(): Promise<{ full_name: string }> {
  if (!CITIZEN_ACCOUNT.password) throw new ApiError(0, "EXPO_PUBLIC_DEMO_PASSWORD_CITIZEN missing");
  const data = await apiFetch<{ access_token: string; user: { full_name: string } }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: CITIZEN_ACCOUNT.email, password: CITIZEN_ACCOUNT.password }),
  });
  token = data.access_token;
  return data.user;
}
