"""Smoke tests for the remaining endpoints, auth, validation and rate limits."""
from tests.conftest import PASSWORDS


def test_docs_and_root(client):
    assert client.get("/docs").status_code == 200
    assert "Demo məlumatları" in client.get("/").json()["disclaimer"]


def test_login_errors_and_rate_limit(client):
    assert client.post("/auth/login", json={"email": "citizen@medroute.demo",
                                            "password": "wrong"}).status_code == 401
    assert client.get("/hospitals").status_code == 401
    codes = [client.post("/auth/login", json={"email": "x@y.z", "password": "n"}).status_code
             for _ in range(12)]
    assert 429 in codes
    assert PASSWORDS  # passwords come from env, not code


def test_create_incident_validation_and_rate_limit(client, auth):
    c = auth("citizen")
    body = {"patient_sex": "male", "patient_age": 40, "symptoms": ["sinə ağrısı"],
            "red_flags": ["sinə ağrısı"], "address": "Bakı ş., Yasamal r., Test küç. 1",
            "address_details": {"bina": "1", "giriş": "1", "mərtəbə": "2", "mənzil": "3",
                                "domofon": "3", "orientir": "market"},
            "lat": 40.39, "lng": 49.82}
    r = client.post("/incidents", json=body, headers=c)
    assert r.status_code == 201, r.text
    j = r.json()
    assert j["status"] == "CREATED" and j["priority"] == "HIGH" and j["code"] == "MR-2026-0149"
    assert j["address_details"]["mərtəbə"] == "2" and j["timeline"][0]["status"] == "CREATED"
    assert client.post("/incidents", json={**body, "lat": 10}, headers=c).status_code == 422
    assert client.post("/incidents", json={**body, "symptoms": []}, headers=c).status_code == 422
    assert client.post("/incidents", json=body, headers=auth("dispatcher")).status_code == 403
    codes = [client.post("/incidents", json=body, headers=c).status_code for _ in range(6)]
    assert 429 in codes


def test_hospitals_capacity_and_freshness(client, auth):
    hs = client.get("/hospitals", headers=auth("dispatcher")).json()
    assert len(hs) == 3 and all(h["is_demo"] and h["freshness"]["level"] == "green" for h in hs)
    assert all(len(h["route_from_scene"]["points"]) >= 15 for h in hs)
    own = next(h for h in hs if h["name"] == "Bakı Klinik Tibbi Mərkəz")
    other = next(h for h in hs if h["name"] != own["name"])
    hh = auth("hospital")
    r = client.patch(f"/hospitals/{own['id']}/capacity", json={"beds_available": 3, "status": "LIMITED"},
                     headers=hh)
    assert r.status_code == 200 and r.json()["beds_available"] == 3
    assert r.json()["freshness"]["minutes_ago"] < 1
    assert client.patch(f"/hospitals/{other['id']}/capacity", json={"beds_available": 1},
                        headers=hh).status_code == 403
    assert client.patch(f"/hospitals/{own['id']}/capacity", json={"beds_available": -1},
                        headers=hh).status_code == 422


def test_ambulances_positions(client, auth):
    ambs = client.get("/ambulances", headers=auth("dispatcher")).json()
    a127 = next(a for a in ambs if a["code"] == "A-127")
    assert a127["route"]["eta_min"] == 7 and a127["position"]["lat"] == a127["base"]["lat"]


def test_city_and_impact(client, auth):
    d = auth("dispatcher")
    ov = client.get("/city/overview", headers=d).json()
    assert ov["simulated"] and ov["incident_count"] == 30 and sum(ov["by_hour"]) == 30
    assert len(ov["deployment_recommendations"]) == 3
    imp = client.get("/city/impact", params={"classic_hospital_search_min": 12}, headers=d).json()
    assert imp["label_az"] == "simulyasiya nəticəsidir"
    assert imp["assumptions"]["classic_hospital_search_min"] == 12
    assert imp["sample_size"] == 28
    assert client.get("/city/overview", headers=auth("citizen")).status_code == 403


def test_audit_admin_only(client, auth):
    assert client.get("/audit", headers=auth("dispatcher")).status_code == 403
    a = client.get("/audit", headers=auth("admin")).json()
    assert a["events"] and "access_logs" in a and a["dispatch_decisions"]


def test_demo_reset(client, auth):
    d = auth("dispatcher")
    client.post("/demo/new-incident", headers=d)
    assert client.post("/demo/reset", headers=d).json()["ok"]
    assert client.get("/incidents", headers=d).json() == []
