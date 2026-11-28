"""Journey planner: direct routes and one-change trips between two stops.

Rules (kept honest, because the bundled data is one-direction only):
- A leg is "forward" when the board stop comes before the alight stop in the stored stop list.
- If the stored order is the other way round, the leg is a RETURN leg: the route is assumed to run back along the same stops.
  That is an estimate (no return data exists), so such options are flagged `estimated=True`.
- Ride time uses arrival_offset_minutes; fare uses the route's verified fares (distance threshold parsed from the fare type).
- Transfer wait = half the headway of the second route (average wait), 10 min when the headway is unknown.
"""
import re
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models import Fare, Route, RouteStop, Stop
from app.services.arrival_service import arrivals_for_stop, now_khi

DEFAULT_WAIT = 10
MAX_OPTIONS = 5

@dataclass
class _Pos:
    seq: int
    dist: float | None
    offset: int | None

def _fare_for(fares: list[Fare], km: float | None) -> Decimal | None:
    """Pick the fare tier for a ride distance. Tiers come from fare_type text like 'Up to 15 km' / 'Above 15 km'."""
    if not fares or km is None:
        return None
    if len(fares) == 1:
        return Decimal(fares[0].amount)
    low = next((f for f in fares if re.search(r"up to\s*(\d+)", f.fare_type, re.I)), None)
    high = next((f for f in fares if re.search(r"above|over|more than", f.fare_type, re.I)), None)
    if not low or not high:
        return None
    limit = float(re.search(r"(\d+(?:\.\d+)?)", low.fare_type).group(1))
    return Decimal((low if km <= limit else high).amount)

class _Network:
    def __init__(self, db: Session):
        self.routes: dict[int, Route] = {r.id: r for r in db.scalars(
            select(Route).where(Route.data_verified.is_(True), Route.service_status == "active"))}
        self.pos: dict[int, dict[int, _Pos]] = defaultdict(dict)       # route_id -> stop_id -> position
        self.order: dict[int, list[int]] = defaultdict(list)           # route_id -> stop_ids in order
        for rs in db.scalars(select(RouteStop).where(RouteStop.route_id.in_(self.routes)).order_by(RouteStop.route_id, RouteStop.stop_sequence)):
            self.pos[rs.route_id][rs.stop_id] = _Pos(rs.stop_sequence, rs.distance_from_origin_km, rs.arrival_offset_minutes)
            self.order[rs.route_id].append(rs.stop_id)
        self.fares: dict[int, list[Fare]] = defaultdict(list)
        for f in db.scalars(select(Fare).where(Fare.verified.is_(True))):
            self.fares[f.route_id].append(f)
        self.stop_routes: dict[int, set[int]] = defaultdict(set)
        for rid, p in self.pos.items():
            for sid in p:
                self.stop_routes[sid].add(rid)

    def leg(self, rid: int, a: int, b: int) -> dict | None:
        p = self.pos[rid]
        if a not in p or b not in p or a == b:
            return None
        pa, pb = p[a], p[b]
        forward = pa.seq < pb.seq
        km = abs(pb.dist - pa.dist) if pa.dist is not None and pb.dist is not None else None
        mins = abs(pb.offset - pa.offset) if pa.offset is not None and pb.offset is not None else None
        lo, hi = sorted((pa.seq, pb.seq))
        ids = [s for s in self.order[rid] if lo <= p[s].seq <= hi]
        if not forward:
            ids.reverse()
        fare = _fare_for(self.fares[rid], km)
        r = self.routes[rid]
        return {"route_id": rid, "route_code": r.route_code, "route_name": r.route_name, "transport_type": r.transport_type,
                "board_stop_id": a, "alight_stop_id": b, "stop_ids": ids, "stops_count": len(ids) - 1,
                "distance_km": round(km, 1) if km is not None else None, "ride_minutes": mins,
                "fare": fare, "return_direction": not forward, "headway_minutes": r.headway_minutes}

def plan_journey(db: Session, from_id: int, to_id: int, now: datetime | None = None) -> dict:
    now = now or now_khi()
    net = _Network(db)
    options: list[dict] = []

    def option(kind: str, legs: list[dict], wait: int | None = None) -> dict:
        ride = [l["ride_minutes"] for l in legs]
        total = sum(ride) + (wait or 0) if all(m is not None for m in ride) else None
        fares = [l["fare"] for l in legs]
        return {"kind": kind, "legs": legs, "transfers": len(legs) - 1, "transfer_wait_minutes": wait,
                "total_minutes": total, "total_fare": sum(fares) if all(f is not None for f in fares) else None,
                "estimated": any(l["return_direction"] for l in legs)}

    # direct
    for rid in net.stop_routes[from_id] & net.stop_routes[to_id]:
        l = net.leg(rid, from_id, to_id)
        if l:
            options.append(option("direct", [l]))

    def transfers(allow_return: bool) -> list[dict]:
        found: dict[tuple[int, int], dict] = {}
        for ra in net.stop_routes[from_id]:
            for rb in net.stop_routes[to_id]:
                if ra == rb:
                    continue
                for x in set(net.pos[ra]) & set(net.pos[rb]):
                    if x in (from_id, to_id):
                        continue
                    l1, l2 = net.leg(ra, from_id, x), net.leg(rb, x, to_id)
                    if not l1 or not l2 or (not allow_return and (l1["return_direction"] or l2["return_direction"])):
                        continue
                    hw = l2["headway_minutes"]
                    o = option("transfer", [l1, l2], wait=round(hw / 2) if hw else DEFAULT_WAIT)
                    key = (ra, rb)
                    if key not in found or (o["total_minutes"] or 9999) < (found[key]["total_minutes"] or 9999):
                        found[key] = o
        return list(found.values())

    forward_direct = any(not o["estimated"] for o in options)
    tr = [] if forward_direct else transfers(False)
    if not forward_direct and not tr:
        tr = transfers(True)      # nothing works in the stored direction -> fall back to estimated return legs
    best_direct = min((o["total_minutes"] for o in options if o["total_minutes"] is not None), default=None)
    if best_direct is not None:   # a change that is not faster than a direct bus is just noise
        tr = [o for o in tr if o["total_minutes"] is not None and o["total_minutes"] < best_direct]
    options += tr

    def rank(o):
        return (o["estimated"], o["kind"] != "direct", o["total_minutes"] is None, o["total_minutes"] or 0)
    options.sort(key=rank)
    options = options[:MAX_OPTIONS]

    # next bus at the boarding stop (only meaningful for the stored direction)
    stop_cache = {s.id: s for s in db.scalars(select(Stop).where(Stop.id.in_({sid for o in options for l in o["legs"] for sid in l["stop_ids"]} | {from_id, to_id})))}
    nxt: dict[int, int | None] = {}
    for a in arrivals_for_stop(db, stop_cache[from_id], now=now, limit=1):
        if a["minutes_remaining"] is not None and a["route_id"] not in nxt:
            nxt[a["route_id"]] = a["minutes_remaining"]
    for o in options:
        first = o["legs"][0]
        o["next_bus_minutes"] = None if first["return_direction"] else nxt.get(first["route_id"])
        for l in o["legs"]:
            l["stop_names"] = [stop_cache[s].stop_name for s in l.pop("stop_ids")]
            board, alight = stop_cache[l.pop("board_stop_id")], stop_cache[l.pop("alight_stop_id")]
            l["board_stop"], l["alight_stop"] = board.stop_name, alight.stop_name
            l["alight_lat"], l["alight_lng"] = alight.latitude, alight.longitude   # lets the phone alert "get off here"
            l.pop("headway_minutes")
    return {"from_stop": stop_cache[from_id], "to_stop": stop_cache[to_id], "options": options}
