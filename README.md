# MedRoute

A hackathon demo of emergency coordination for Baku (103). Citizens request help, dispatchers confirm the Smart Recommendation ambulance and hospital, hospitals prepare, and crews report vitals.

> **Demo məlumatları — real 103 məlumatı deyil.** All data is simulated, and hospital names are fictional.

Spec: [`docs/SPEC.md`](docs/SPEC.md) · Working rules: [`CLAUDE.md`](CLAUDE.md)

## Structure
| Folder | Stack |
|---|---|
| `backend/` | FastAPI + SQLModel + SQLite (port 8000) |
| `web/` | Next.js App Router + TypeScript + Tailwind + Leaflet (port 3000): dispatcher, crew, hospital, /city, /demo |
| `mobile/` | Expo + expo-router + TypeScript: citizen app |

## Demo day (one command)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1            # reset DB + seed + start backend :8000 and web :3000
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -AutoPlay  # ... and play MR-2026-0148 hands-free
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Lan       # web calls the API via the laptop IP (open the web from another device)
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Mobile    # ... and open Expo in a new window
powershell -ExecutionPolicy Bypass -File scripts\demo.ps1 -Stop      # stop everything
```
On a clean clone, the first run creates `.env` (random JWT secret + one demo password), `mobile\.env` and `backend\.venv` (py -3.12), and installs web dependencies (a few minutes). It prints every URL, including the **laptop IP** for the phone. Logs: `.tools\logs\`.

Checklist for the day:
1. Run the Windows Firewall rule (step 6 below) once, and connect the laptop and phone to the same network (phone hotspot is the safest).
2. Run `scripts\demo.ps1 -Mobile`, then open `http://<laptop-IP>:8000/` in the phone browser: it should return the MedRoute JSON.
3. Open `/dispatcher` on the laptop and `/demo` in a second tab (Reset · Auto-play · Traffic jam · Stale hospital · Hospital decline).
4. If the venue network drops, everything still runs on localhost. Map tiles fall back to a grid, and the pages show "Yenidən qoşulur…" and retry on their own.

Accounts: `citizen@medroute.demo`, `dispatcher@medroute.demo`, `hospital@medroute.demo`, `crew@medroute.demo`, `admin@medroute.demo`. Passwords are in `.env` (`DEMO_PASSWORD_*`). Security notes: [`docs/SECURITY.md`](docs/SECURITY.md).

## Final checklist (P9)
| | |
|---|---|
| **Works** | Citizen report → dispatcher confirms the Smart Recommendation ambulance (A-127, one-click "Sürətli təsdiq") → crew statuses + vitals → hospital ranking 12/14/17 min → hospital accept, checklist, hand-over. Also: audit trail and access log, /city, the impact card, /demo (reset, auto-play, jam, stale, decline), az/en, 1.5 s polling with an auto-retry badge, and the map grid fallback. |
| **Simulated** | All data: patients, hospitals (DEMO badge), beds, traffic and ambulance positions (time along precomputed polylines, `DEMO_SPEED`), the 30 city incidents, and the impact numbers ("simulyasiya nəticəsidir"). No real 103/TƏBİB data or integration. |
| **Known issues** | Demo login passwords are inlined in the web bundle (demo only). Plain HTTP on the LAN. Proper names, addresses and the mandatory bilingual footer stay Azerbaijani in English mode, and a crew's free-text note is shown as typed. If the laptop IP changes mid-demo, rerun the script. Running `demo.ps1` with its output piped (not in a console) keeps the pipe open because the servers inherit it. |

## Manual setup (PowerShell)

### 1. Configure
```powershell
Copy-Item .env.example .env        # then set JWT_SECRET and the DEMO_PASSWORD_* values
```
- `NEXT_PUBLIC_DEMO_PASSWORD_*` must equal the matching `DEMO_PASSWORD_*` (they power the web demo login buttons).
- Expo only reads `mobile\.env`. Create it with the citizen password:
  ```powershell
  Set-Content mobile\.env "EXPO_PUBLIC_DEMO_PASSWORD_CITIZEN=<same as DEMO_PASSWORD_CITIZEN>" -Encoding ascii
  ```
  Leave `EXPO_PUBLIC_API_URL` unset: the app then uses the laptop IP that Expo Go connected to, plus `:8000`. Set it (for example `EXPO_PUBLIC_API_URL=http://192.168.1.23:8000`) only if auto-detection picks the wrong network adapter.

### 2. Find the laptop IP
```powershell
ipconfig        # use the "IPv4 Address" of the Wi-Fi adapter (e.g. 192.168.1.23), not vEthernet/WSL ones
```

### 3. Backend (port 8000, listening on all interfaces so the phone can reach it)
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.seed                       # reset + seed the canonical scenario
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Check from the phone's browser: `http://<laptop-IP>:8000/` should return the MedRoute JSON.

### 4. Web (port 3000)
```powershell
cd web; npm install; npm run dev       # http://localhost:3000 → /login → Dispetçer
```

### 5. Mobile (Expo Go)
```powershell
cd mobile; npm install; npx expo start
```
Scan the QR code with **Expo Go** (Android: in the Expo Go app; iPhone: Camera app). The start screen shows the API URL and **Bağlıdır** / **Qoşulma yoxdur**.
The app uses the latest Expo SDK (58). Update Expo Go from the store if it reports an SDK mismatch.

### 6. Windows Firewall (run PowerShell **as Administrator**, once)
```powershell
New-NetFirewallRule -DisplayName "MedRoute dev 8000/8081" -Direction Inbound -Protocol TCP -LocalPort 8000,8081 -Action Allow -Profile Private,Domain
```
The Wi-Fi network profile must be **Private** (Settings → Network & Internet → Wi-Fi → Network profile type), or add `Public` to `-Profile`.

### Network tips
- The phone and laptop must be on the **same network**. Venue/guest Wi-Fi often blocks device-to-device traffic (client isolation).
- Most reliable option: turn on the **phone's hotspot** and connect the laptop to it, then rerun `ipconfig`, because the IP changes.
- If the QR code still can't connect, use `npx expo start --tunnel`. The tunnel only covers Metro, so the API at `:8000` must still be reachable over the LAN or hotspot.

### Demo loop
1. Phone: start screen → **Davam et** → **Təcili yardım çağır** → the status screen polls every 1.5 s.
2. Web `/dispatcher`: the new incident appears in the list within about 1.5 s. **Demo çağırış yarat** (re)creates the canonical MR-2026-0148.

### Tests
```powershell
cd backend; .\.venv\Scripts\python.exe -m pytest -q
cd web; npx tsc --noEmit
cd mobile; npx tsc --noEmit
```

Demo accounts: see **Demo day** above (created by `python -m app.seed`).
