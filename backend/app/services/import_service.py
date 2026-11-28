"""JSON/CSV import. All-or-nothing, never overwrites existing records, supports dry-run."""
import csv, io, json
from pydantic import BaseModel, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models import Route, RouteStop, Stop
from app.schemas.transit import ImportReport, RouteIn, RouteStopIn, StopIn

def parse_file(filename: str, raw: bytes, key: str) -> list[dict]:
    text = raw.decode("utf-8-sig")
    if filename.lower().endswith(".csv"):
        return [{k: (v.strip() if v and v.strip() != "" else None) for k, v in row.items()}
                for row in csv.DictReader(io.StringIO(text))]
    data = json.loads(text)
    rows = data.get(key) if isinstance(data, dict) else data
    if not isinstance(rows, list):
        raise ValueError(f"JSON must be a list or an object with a '{key}' list")
    return rows

def _validate(model: type[BaseModel], rows: list[dict], errors: list[dict]) -> list[tuple[int, BaseModel]]:
    ok = []
    for i, row in enumerate(rows, start=1):
        try:
            ok.append((i, model.model_validate(row)))
        except ValidationError as e:
            errors.append({"row": i, "message": "; ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors())})
    return ok

def _finish(db: Session, total: int, created: int, errors: list[dict], dry_run: bool) -> ImportReport:
    commit = not errors and not dry_run
    db.commit() if commit else db.rollback()
    return ImportReport(dry_run=dry_run, total=total, created=created if not errors else 0, committed=commit, errors=errors)

def import_routes(db: Session, rows: list[dict], dry_run: bool) -> ImportReport:
    errors: list[dict] = []
    seen: set = set()
    existing = {(c, d) for c, d in db.execute(select(Route.route_code, Route.direction))}
    for i, r in _validate(RouteIn, rows, errors):
        key = (r.route_code, r.direction)
        if key in seen or key in existing:
            errors.append({"row": i, "message": f"duplicate route code {r.route_code} ({r.direction}); existing records are never overwritten"})
            continue
        seen.add(key)
        db.add(Route(**r.model_dump()))
    return _finish(db, len(rows), len(seen), errors, dry_run)

def import_stops(db: Session, rows: list[dict], dry_run: bool) -> ImportReport:
    errors: list[dict] = []
    seen: set = set()
    existing = set(db.scalars(select(Stop.stop_code)))
    for i, s in _validate(StopIn, rows, errors):
        if s.stop_code in seen or s.stop_code in existing:
            errors.append({"row": i, "message": f"duplicate stop code {s.stop_code}"})
            continue
        seen.add(s.stop_code)
        db.add(Stop(**s.model_dump()))
    return _finish(db, len(rows), len(seen), errors, dry_run)

def import_route_stops(db: Session, rows: list[dict], dry_run: bool) -> ImportReport:
    errors: list[dict] = []
    routes = {(r.route_code, r.direction): r.id for r in db.scalars(select(Route))}
    stops = {s.stop_code: s.id for s in db.scalars(select(Stop))}
    taken = {(rid, seq) for rid, seq in db.execute(select(RouteStop.route_id, RouteStop.stop_sequence))}
    created = 0
    for i, r in _validate(RouteStopIn, rows, errors):
        rid, sid = routes.get((r.route_code, r.direction)), stops.get(r.stop_code)
        if rid is None: errors.append({"row": i, "message": f"unknown route {r.route_code} ({r.direction})"}); continue
        if sid is None: errors.append({"row": i, "message": f"unknown stop {r.stop_code}"}); continue
        if (rid, r.stop_sequence) in taken:
            errors.append({"row": i, "message": f"duplicate stop_sequence {r.stop_sequence} on route {r.route_code}"}); continue
        taken.add((rid, r.stop_sequence))
        db.add(RouteStop(route_id=rid, stop_id=sid, **r.model_dump(exclude={"route_code", "direction", "stop_code"})))
        created += 1
    return _finish(db, len(rows), created, errors, dry_run)
