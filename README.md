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

## Planned run steps
```bash
cp .env.example .env

# Backend
cd backend
python -m venv .venv && . .venv/Scripts/activate   # Windows Git Bash; use .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
python -m app.seed                                  # reset + seed canonical scenario
uvicorn app.main:app --reload --port 8000
pytest -q

# Web
cd web && npm install && npm run dev                # http://localhost:3000

# Mobile
cd mobile && npm install && npx expo install --fix && npx expo start
```

Demo accounts (one per role: citizen, dispatcher, hospital, crew, admin) are created by the seed script and listed here once implemented.
