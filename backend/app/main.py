"""FastAPI app: CORS, router registration, DB init (auto-seed when empty)."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session, select

from app.canonical import DEMO_DISCLAIMER
from app.config import get_settings
from app.db import create_db, engine
from app.models import User
from app.routers import (
    auth, citizen, city, crew, demo, dispatch, dispatcher, hospital_portal, hospitals, incidents,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    create_db()
    with Session(engine) as session:
        empty = session.exec(select(User)).first() is None
    if empty:
        from app.seed import reset_and_seed

        reset_and_seed()
    yield


app = FastAPI(title="MedRoute API", version="0.1.0", lifespan=lifespan,
              description=f"{DEMO_DISCLAIMER}. Smart Recommendation is rule-based.")
app.add_middleware(
    CORSMiddleware, allow_origins=get_settings().cors_origins, allow_credentials=True,
    allow_methods=["*"], allow_headers=["*"],
)
for r in (auth, incidents, crew, dispatch, citizen, hospital_portal, hospitals, dispatcher, city,
          demo):
    app.include_router(r.router)


@app.get("/", tags=["meta"])
def root() -> dict:
    return {"name": "MedRoute API", "demo": True, "disclaimer": DEMO_DISCLAIMER}
