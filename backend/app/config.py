"""Settings loaded from environment (.env)."""
import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

_BACKEND_DIR = Path(__file__).resolve().parents[1]
# Repo-root .env first, then backend/.env (neither overrides real env vars).
load_dotenv(_BACKEND_DIR.parent / ".env")
load_dotenv(_BACKEND_DIR / ".env")

ROLES = ("citizen", "dispatcher", "hospital", "crew", "admin")


class Settings:
    def __init__(self) -> None:
        self.database_url = os.getenv("DATABASE_URL", "sqlite:///./medroute.db")
        self.jwt_secret = os.getenv("JWT_SECRET", "")
        self.jwt_algorithm = "HS256"
        self.jwt_expire_minutes = int(os.getenv("JWT_EXPIRE_MINUTES", "720"))
        self.cors_origins = [
            o.strip()
            for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
            if o.strip()
        ]
        self.login_rate_limit = int(os.getenv("LOGIN_RATE_LIMIT_PER_MIN", "10"))
        self.incident_rate_limit = int(os.getenv("INCIDENT_RATE_LIMIT_PER_MIN", "5"))
        if not self.jwt_secret:
            raise RuntimeError("JWT_SECRET is not set (copy .env.example to .env)")

    def demo_password(self, role: str) -> str:
        pw = os.getenv(f"DEMO_PASSWORD_{role.upper()}") or os.getenv("DEMO_PASSWORD")
        if not pw:
            raise RuntimeError(f"Set DEMO_PASSWORD_{role.upper()} (or DEMO_PASSWORD) in .env")
        return pw


@lru_cache
def get_settings() -> Settings:
    return Settings()


def demo_speed() -> float:
    """DEMO_SPEED: simulated minutes per real minute (default 6 -> 7 min ≈ 70 s).

    Read on every call so tests/demo can change it at runtime.
    """
    try:
        return max(0.01, float(os.getenv("DEMO_SPEED", "6")))
    except ValueError:
        return 6.0
