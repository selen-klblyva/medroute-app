"""P9 security audit: PII strip for hospitals (R5), input validation, headers, secrets hygiene."""
import subprocess
from pathlib import Path

import pytest
from sqlmodel import select

from app.config import Settings
from app.models import Ambulance, Hospital, User

ROOT = Path(__file__).resolve().parents[2]
PII_KEYS = {"patient_name", "patient_phone", "citizen_id", "phone", "full_name", "email",
            "medical_profile_data", "emergency_contact"}


def _walk_keys(obj, found: set) -> set:
    if isinstance(obj, dict):
        for k, v in obj.items():
            found.add(k)
            _walk_keys(v, found)
    elif isinstance(obj, list):
        for v in obj:
            _walk_keys(v, found)
    return found


def test_hospital_never_receives_citizen_pii_on_any_endpoint(client, auth, session):
    """Live canonical case proposed to the hospital + seeded history: no name/phone anywhere."""
    ids = {a.code: a.id for a in session.exec(select(Ambulance)).all()}
    d, adm, h = auth("dispatcher"), auth("admin"), auth("hospital")
    iid = client.post("/demo/new-incident", headers=adm).json()["id"]
    client.post(f"/incidents/{iid}/dispatch", json={"ambulance_id": ids["A-127"], "quick": True}, headers=d)
    client.post("/demo/step", headers=adm)
    assert client.post("/demo/step", headers=adm).json()["status"] == "HOSPITAL_PROPOSED"

    citizens = session.exec(select(User).where(User.role == "citizen")).all()
    secrets = [s for u in citizens for s in (u.full_name, u.phone, u.email) if s]
    assert secrets
    dash = client.get("/hospitals/me/dashboard", headers=h)
    listing = client.get("/incidents", params={"include_seeded": True}, headers=h)
    bodies = [dash, listing, client.get("/hospitals", headers=h)]
    case_ids = {c["id"] for c in dash.json()["cases"]} | {i["id"] for i in listing.json()}
    assert iid in case_ids
    bodies += [client.get(f"/incidents/{cid}", headers=h) for cid in case_ids]
    for r in bodies:
        assert r.status_code == 200, r.url
        for s in secrets:
            assert s not in r.text, (r.url, "PII leaked")
        leaked = _walk_keys(r.json(), set()) & PII_KEYS
        assert not leaked, (r.url, leaked)
    # The medical profile endpoint is closed to hospitals altogether.
    assert client.get(f"/incidents/{iid}/medical-profile", headers=h).status_code in (403, 404)


@pytest.mark.parametrize("patch", [
    {"lat": 55.75, "lng": 37.61},          # outside Baku
    {"address": "x" * 301},
    {"symptoms": []},
    {"symptoms": ["a"] * 11},
    {"patient_age": 500},
])
def test_incident_input_is_validated(client, auth, patch):
    body = {"symptoms": ["sinə ağrısı"], "address": "Bakı ş., Nəsimi r.", "lat": 40.41, "lng": 49.87}
    r = client.post("/incidents", json={**body, **patch}, headers=auth("citizen"))
    assert r.status_code == 422


def test_unauthenticated_and_wrong_role_are_rejected(client, auth):
    assert client.get("/incidents").status_code == 401
    assert client.get("/incidents", headers={"Authorization": "Bearer forged.token.x"}).status_code == 401
    assert client.get("/hospitals/me/dashboard", headers=auth("citizen")).status_code == 403
    assert client.post("/demo/reset", headers=auth("citizen")).status_code == 403


def test_security_headers_on_api(client):
    r = client.get("/")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "no-referrer"


def test_jwt_secret_is_required(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "")
    with pytest.raises(RuntimeError):
        Settings()


def test_no_secrets_or_databases_tracked_in_git():
    files = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True,
                           check=True).stdout.splitlines()
    bad = [f for f in files if Path(f).name == ".env" or Path(f).name.startswith(".env.")
           and f != ".env.example" or f.endswith((".db", ".sqlite", ".pem", ".key"))
           or "node_modules/" in f]
    assert not bad, bad
    example = (ROOT / ".env.example").read_text(encoding="utf-8")
    assert "change-me" in example  # placeholders only


def test_next_security_headers_configured():
    cfg = (ROOT / "web/next.config.ts").read_text(encoding="utf-8")
    for h in ("X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy",
              "Content-Security-Policy"):
        assert h in cfg, h
    assert "poweredByHeader: false" in cfg


def test_hospital_capacity_input_validated(client, auth, session):
    hid = session.exec(select(Hospital)).first().id
    r = client.patch(f"/hospitals/{hid}/capacity", json={"beds_available": -1}, headers=auth("hospital"))
    assert r.status_code == 422
