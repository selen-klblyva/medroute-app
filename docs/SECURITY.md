# MedRoute — Security (hackathon demo)

> **Demo məlumatları — real 103 məlumatı deyil.** All data is simulated. This is a demo, not a production system: the table below says honestly what exists today and what is roadmap only.

## What exists (and is tested)

| Area | What is in place | Test |
|---|---|---|
| Secrets | `JWT_SECRET` and every demo password come from `.env` (gitignored). The backend refuses to start without `JWT_SECRET`, and it has no default. `scripts\demo.ps1` generates random values on first run. | `test_security.py::test_jwt_secret_is_required` |
| Nothing sensitive in git | `.env`, `*.db`, `*.sqlite`, keys and `node_modules` are ignored. A test fails if any of them is tracked. `.env.example` has placeholders only. | `test_no_secrets_or_databases_tracked_in_git` |
| Auth | JWT (HS256) with an expiry (`JWT_EXPIRE_MINUTES`). Passwords are hashed with bcrypt (passlib). There are 5 roles, and every route has a role guard. `/demo/*` is limited to admin/dispatcher (field steps are admin only). | `test_unauthenticated_and_wrong_role_are_rejected`, `test_demo_script.py` |
| Rate limits | Login: 10/min per IP. Incident creation: 5/min per user. Both are configurable in `.env` and return HTTP 429. | `test_api.py` |
| Input validation | Pydantic bounds on every write: Baku lat/lng box, string lengths, 1–10 symptoms, age 0–120, vitals ranges, beds ≥ 0. Overriding a recommendation requires a reason. | `test_incident_input_is_validated`, `test_hospital_capacity_input_validated` |
| R5 PII strip | Hospital users never receive the patient's name, phone or e-mail, and get no medical profile, on **any** endpoint (dashboard, lists, details), including for live cases. | `test_hospital_never_receives_citizen_pii_on_any_endpoint`, `test_privacy.py` |
| R8 privacy | Consent is stored. The medical profile is consent-gated and fetched explicitly. Every read of patient data writes an `access_log`, which the citizen sees in "Məlumat giriş jurnalı". | `test_privacy.py` |
| Audit | Every status change goes through `transition()` and writes an `incident_event` (actor, role, time). Dispatch decisions keep the recommended and chosen options plus the override reason. | `test_transitions.py` |
| HTTP headers | API: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`. Web (Next.js): CSP, `nosniff`, `DENY`, `no-referrer`, `Permissions-Policy`, and no `X-Powered-By`. | `test_security_headers_on_api`, `test_next_security_headers_configured` |
| CORS | Explicit origin allowlist (`CORS_ORIGINS`), no `*`. | — |
| No third parties | No paid or external APIs, no external routing, no analytics. Only OpenStreetMap tiles are loaded (the grid fallback works offline). | — |

## Known limits (accepted for the demo)

- **Demo login buttons:** `NEXT_PUBLIC_DEMO_PASSWORD_*` are inlined in the web bundle so one click logs in on stage. Anyone who loads the web app can read them. Use throw-away values only.
- The web stores the JWT in `localStorage`, so an XSS bug could steal it. The CSP still allows `'unsafe-inline'`, which Next.js and Leaflet need without nonces. Mobile keeps the token in memory only.
- Traffic is plain **HTTP on the LAN**. Nothing is encrypted in transit or at rest (SQLite file).
- The rate limiter is in-memory and per process. It resets on restart and on `/demo/reset`.
- There is no token revocation or refresh, no MFA and no account lockout. Demo accounts share one password by default.
- No penetration test and no dependency/vulnerability scanning in CI.

## Roadmap (not built)

HTTPS everywhere (TLS on the LAN or a reverse proxy) · httpOnly-cookie sessions with CSRF protection · CSP nonces · per-user secrets and SSO/MFA for 103 staff · Redis-backed rate limiting · encrypted database plus backups · retention policy for `access_logs` · signed audit log · SAST/dependency scanning in CI · DPIA and a legal review before handling any real patient data (TƏBİB/103 integration is roadmap only, see SPEC §10).
