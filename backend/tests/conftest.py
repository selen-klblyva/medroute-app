import os
import tempfile
from pathlib import Path

_tmp = Path(tempfile.mkdtemp(prefix="medroute-test-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_tmp / 'test.db').as_posix()}"
os.environ["JWT_SECRET"] = "test-secret"
PASSWORDS = {r: f"pw-{r}" for r in ("citizen", "dispatcher", "hospital", "crew", "admin")}
for _r, _p in PASSWORDS.items():
    os.environ[f"DEMO_PASSWORD_{_r.upper()}"] = _p

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlmodel import Session  # noqa: E402

from app.auth import pwd_context, rate_limiter  # noqa: E402
from app.db import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import reset_and_seed  # noqa: E402

pwd_context.update(bcrypt__rounds=4)  # fast hashing in tests only


@pytest.fixture()
def client():
    reset_and_seed()
    rate_limiter.reset()
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def session(client):
    with Session(engine) as s:
        yield s


def login(client: TestClient, role: str) -> dict:
    r = client.post("/auth/login", json={"email": f"{role}@medroute.demo", "password": PASSWORDS[role]})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def auth(client):
    cache: dict[str, dict] = {}

    def get(role: str) -> dict:
        if role not in cache:
            cache[role] = login(client, role)
        return cache[role]

    return get
