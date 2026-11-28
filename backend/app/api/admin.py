from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.api.deps import require_admin
from app.database import get_db
from app.schemas.transit import ImportReport
from app.services import import_service as imp

router = APIRouter(prefix="/api/admin/import", tags=["admin"], dependencies=[Depends(require_admin)])

async def _run(kind: str, key: str, fn, file: UploadFile, dry_run: bool, db: Session) -> ImportReport:
    try:
        rows = imp.parse_file(file.filename or "", await file.read(), key)
    except (ValueError, UnicodeDecodeError) as e:
        raise HTTPException(422, f"Could not read {kind} file: {e}")
    return fn(db, rows, dry_run)

@router.post("/routes", response_model=ImportReport)
async def import_routes(file: UploadFile = File(...), dry_run: bool = False, db: Session = Depends(get_db)):
    return await _run("routes", "routes", imp.import_routes, file, dry_run, db)

@router.post("/stops", response_model=ImportReport)
async def import_stops(file: UploadFile = File(...), dry_run: bool = False, db: Session = Depends(get_db)):
    return await _run("stops", "stops", imp.import_stops, file, dry_run, db)

@router.post("/route-stops", response_model=ImportReport)
async def import_route_stops(file: UploadFile = File(...), dry_run: bool = False, db: Session = Depends(get_db)):
    return await _run("route-stops", "route_stops", imp.import_route_stops, file, dry_run, db)
