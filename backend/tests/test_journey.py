"""Journey planner on a tiny made-up network:   A -R1-> B -R1-> C      and      C -R2-> D      (R2 stored C then D)."""
from decimal import Decimal
from fastapi import FastAPI
import pytest
from app.database import get_db
from app.models import Fare, Route, RouteStop, ServiceCalendar, Stop
from app.main import app as fastapi_app

def _db(client):
    return next(fastapi_app.dependency_overrides[get_db]())

@pytest.fixture()
def net(client):
    db = _db(client)
    cal = ServiceCalendar(service_name="Daily", monday=True, tuesday=True, wednesday=True, thursday=True, friday=True, saturday=True, sunday=True)
    db.add(cal); db.flush()
    st = {c: Stop(stop_code=c, stop_name=c, latitude=24.9, longitude=67.0 + i / 100) for i, c in enumerate("ABCDE")}
    db.add_all(st.values()); db.flush()
    def route(code, stops):   # stops: [(code, km, minutes)]
        r = Route(route_code=code, route_name=f"Route {code}", transport_type="red_bus", origin_name=stops[0][0], destination_name=stops[-1][0],
                  data_verified=True, headway_minutes=20, frequency_calendar_id=cal.id)
        db.add(r); db.flush()
        for i, (c, km, m) in enumerate(stops, 1):
            db.add(RouteStop(route_id=r.id, stop_id=st[c].id, stop_sequence=i, distance_from_origin_km=km, arrival_offset_minutes=m))
        db.add_all([Fare(route_id=r.id, fare_type="Up to 15 km", amount=Decimal("80"), verified=True),
                    Fare(route_id=r.id, fare_type="Above 15 km", amount=Decimal("120"), verified=True)])
    route("R1", [("A", 0, 0), ("B", 10, 20), ("C", 20, 40)])
    route("R2", [("C", 0, 0), ("D", 8, 15)])
    db.commit()
    return {c: s.id for c, s in st.items()}

def plan(client, a, b):
    return client.get(f"/api/journey?from_stop={a}&to_stop={b}")

def test_direct_route_with_fare_tiers(client, net):
    o = plan(client, net["A"], net["B"]).json()["options"]
    assert o[0]["kind"] == "direct" and o[0]["legs"][0]["route_code"] == "R1"
    assert o[0]["total_minutes"] == 20 and Decimal(o[0]["total_fare"]) == 80          # 10 km -> up-to-15 tier
    o = plan(client, net["A"], net["C"]).json()["options"][0]
    assert Decimal(o["total_fare"]) == 120 and o["legs"][0]["stop_names"] == ["A", "B", "C"]   # 20 km -> above-15 tier

def test_one_change(client, net):
    o = plan(client, net["A"], net["D"]).json()["options"][0]
    assert o["kind"] == "transfer" and [l["route_code"] for l in o["legs"]] == ["R1", "R2"]
    assert o["legs"][0]["alight_stop"] == "C" and o["transfer_wait_minutes"] == 10     # half of R2's 20 min headway
    assert o["total_minutes"] == 40 + 10 + 15 and Decimal(o["total_fare"]) == 120 + 80

def test_return_direction_is_flagged_estimated(client, net):
    o = plan(client, net["B"], net["A"]).json()["options"][0]
    assert o["legs"][0]["return_direction"] is True and o["estimated"] is True and o["next_bus_minutes"] is None

def test_no_route_gives_empty_options_not_fake(client, net):
    assert plan(client, net["A"], net["E"]).json()["options"] == []       # E is on no route

def test_bad_input(client, net):
    assert plan(client, net["A"], net["A"]).status_code == 400
    assert plan(client, net["A"], 9999).status_code == 404
    assert client.get("/api/journey?from_stop=1").status_code == 422

def test_leg_has_alight_coordinates_for_phone_alerts(client, net):
    leg = plan(client, net["A"], net["B"]).json()["options"][0]["legs"][0]
    assert leg["alight_stop"] == "B" and 24 < leg["alight_lat"] < 26 and 66 < leg["alight_lng"] < 68

def test_static_data_is_cacheable_but_live_data_is_not(client, net):
    assert "max-age" in client.get("/api/stops").headers.get("cache-control", "")
    assert "max-age" not in client.get(f"/api/stops/{net['A']}/arrivals").headers.get("cache-control", "")
    assert "max-age" not in plan(client, net["A"], net["B"]).headers.get("cache-control", "")
