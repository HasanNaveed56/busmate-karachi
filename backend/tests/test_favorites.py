import pytest
from app.database import get_db
from app.main import app as fastapi_app
from app.models import Route, Stop

@pytest.fixture()
def data(client):
    db = next(fastapi_app.dependency_overrides[get_db]())
    db.add_all([Route(route_code="R1", route_name="One", transport_type="red_bus", origin_name="a", destination_name="b", data_verified=True),
                Stop(stop_code="S1", stop_name="Stop One", latitude=24.9, longitude=67.0)]); db.commit()

def login(client, name="fav_user"):
    c = {"username": name, "password": "Str0ngPass!"}
    tok = client.post("/api/auth/register", json=c).json()["token"]
    return {"Authorization": f"Bearer {tok}"}

def test_requires_sign_in(client, data):
    assert client.get("/api/favorites").status_code == 401
    assert client.post("/api/favorites/routes/1").status_code == 401
    assert client.delete("/api/favorites/stops/1").status_code == 401

def test_add_list_remove_and_idempotent(client, data):
    h = login(client)
    assert client.get("/api/favorites", headers=h).json() == {"routes": [], "stops": []}
    assert client.post("/api/favorites/routes/1", headers=h).status_code == 201
    assert client.post("/api/favorites/routes/1", headers=h).status_code == 201          # twice = still one row
    assert client.post("/api/favorites/stops/1", headers=h).status_code == 201
    f = client.get("/api/favorites", headers=h).json()
    assert [r["route_code"] for r in f["routes"]] == ["R1"] and [s["stop_name"] for s in f["stops"]] == ["Stop One"]
    assert client.delete("/api/favorites/routes/1", headers=h).status_code == 200
    assert client.delete("/api/favorites/routes/1", headers=h).status_code == 200        # removing twice is fine
    assert client.get("/api/favorites", headers=h).json()["routes"] == []

def test_unknown_ids_and_user_isolation(client, data):
    a, b = login(client, "user_a"), login(client, "user_b")
    assert client.post("/api/favorites/routes/999", headers=a).status_code == 404
    assert client.post("/api/favorites/stops/999", headers=a).status_code == 404
    client.post("/api/favorites/stops/1", headers=a)
    assert client.get("/api/favorites", headers=b).json()["stops"] == []                 # B never sees A's favorites

def test_stop_page_endpoints(client, data):          # what the stop page calls
    assert client.get("/api/stops/1").json()["stop_name"] == "Stop One"
    assert client.get("/api/stops/1/routes").json() == []     # no route serves it yet -> empty list, not an error
    assert client.get("/api/stops/999").status_code == 404 and client.get("/api/stops/999/routes").status_code == 404
