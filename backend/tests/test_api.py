from tests.conftest import upload

def test_root(client):
    assert client.get("/").json() == {"name": "BusMate Karachi API", "status": "running", "version": "2.0"}

def test_empty_routes(client):
    r = client.get("/api/routes").json()
    assert r["total"] == 0 and r["items"] == []

def test_admin_requires_key(client):
    assert upload(client, "stops", [], headers={}).status_code == 401
    assert upload(client, "stops", [], headers={"X-Admin-Key": "wrong"}).status_code == 401

def test_invalid_coordinates_rejected(client):
    r = upload(client, "stops", [{"stop_code": "S1", "stop_name": "X", "latitude": 95, "longitude": 67}]).json()
    assert r["committed"] is False and r["errors"]

def test_duplicate_route_codes_rejected(client):
    row = {"route_code": "R1", "route_name": "A", "transport_type": "red_bus", "origin_name": "a", "destination_name": "b"}
    assert upload(client, "routes", [row, row]).json()["errors"]

def test_route_stop_ordering_and_missing_data(client):
    stops = [{"stop_code": f"S{i}", "stop_name": f"Stop {i}", "latitude": 24.86 + i / 100, "longitude": 67.0} for i in (1, 2, 3)]
    assert upload(client, "stops", stops).json()["committed"]
    route = {"route_code": "T1", "route_name": "Test", "transport_type": "red_bus", "origin_name": "a", "destination_name": "b", "data_verified": True}
    assert upload(client, "routes", [route]).json()["committed"]
    rs = [{"route_code": "T1", "stop_code": f"S{n}", "stop_sequence": seq} for n, seq in ((3, 3), (1, 1), (2, 2))]
    assert upload(client, "route-stops", rs).json()["committed"]
    rid = client.get("/api/routes").json()["items"][0]["id"]
    seqs = [x["stop_sequence"] for x in client.get(f"/api/routes/{rid}/stops").json()]
    assert seqs == [1, 2, 3]
    arr = client.get("/api/stops/1/arrivals").json()
    assert arr[0]["estimate_type"] == "unavailable"            # no timetable -> never invented
    assert client.get(f"/api/routes/{rid}/fare").json()["status"] == "unavailable"
    assert len(client.get("/api/stops/nearby?lat=24.86&lng=67.0&radius_km=5").json()) >= 1

def test_dry_run_does_not_commit(client):
    s = [{"stop_code": "D1", "stop_name": "Dry", "latitude": 24.9, "longitude": 67.1}]
    assert upload(client, "stops", s, dry=True).json()["committed"] is False
    assert client.get("/api/stops").json()["total"] == 0

def test_invalid_stop_id(client):
    assert client.get("/api/stops/9999/arrivals").status_code == 404
    assert client.get("/api/stops/nearby?lat=999&lng=0").status_code == 422

def test_map_and_live_are_empty_not_fake(client):
    assert client.get("/api/map/routes").json() == []
    assert client.get("/api/buses/live").json() == []

def test_auth_flow(client):
    c = {"username": "ali_khan", "password": "Str0ngPass!"}
    r = client.post("/api/auth/register", json=c); assert r.status_code == 201
    assert client.post("/api/auth/register", json=c).status_code == 409
    tok = client.post("/api/auth/login", json=c).json()["token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()["username"] == "ali_khan"
    assert client.post("/api/auth/login", json={**c, "password": "wrongpass1"}).status_code == 401
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/register", json={"username": "ab", "password": "short"}).status_code == 422

def test_bundled_karachi_seed(client):
    from app.seed import seed
    import app.seed as s
    from app.database import Base
    # seed() uses SessionLocal; point it at the test DB through the same override
    from app.main import app as fa
    from app.database import get_db
    db = next(fa.dependency_overrides[get_db]())
    import json
    d = json.loads(s.DATA.read_text(encoding="utf-8"))
    assert len(d["routes"]) == 15 and len(d["stops"]) > 100
    rows = [r for r in d["routes"]]
    assert all(r["data_verified"] for r in rows)
    assert {r["route_code"] for r in d["route_stops"]} == {r["route_code"] for r in rows}
    db.close()
