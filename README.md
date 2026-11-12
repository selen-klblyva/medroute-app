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

## Run on Windows (PowerShell)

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

Demo accounts (one per role: citizen, dispatcher, hospital, crew, admin) are created by the seed script and listed here once implemented.
