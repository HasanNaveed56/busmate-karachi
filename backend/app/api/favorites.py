from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from app.api.auth import current_user
from app.database import get_db
from app.models import FavoriteRoute, FavoriteStop, Route, Stop, User
from app.schemas.transit import RouteOut, StopOut

router = APIRouter(prefix="/api/favorites", tags=["favorites"])

class FavoritesOut(BaseModel):
    routes: list[RouteOut]
    stops: list[StopOut]

@router.get("", response_model=FavoritesOut)
def list_favorites(u: User = Depends(current_user), db: Session = Depends(get_db)):
    routes = db.scalars(select(Route).join(FavoriteRoute, FavoriteRoute.route_id == Route.id)
                        .where(FavoriteRoute.user_id == u.id).order_by(FavoriteRoute.id.desc())).all()
    stops = db.scalars(select(Stop).join(FavoriteStop, FavoriteStop.stop_id == Stop.id)
                       .where(FavoriteStop.user_id == u.id).order_by(FavoriteStop.id.desc())).all()
    return FavoritesOut(routes=routes, stops=stops)

def _add(db: Session, model, col: str, u: User, target_model, target_id: int, label: str):
    if not db.get(target_model, target_id):
        raise HTTPException(404, f"{label} not found")
    if not db.scalar(select(model).where(model.user_id == u.id, getattr(model, col) == target_id)):   # adding twice is fine
        db.add(model(user_id=u.id, **{col: target_id})); db.commit()
    return {"ok": True}

def _remove(db: Session, model, col: str, u: User, target_id: int):
    db.execute(delete(model).where(model.user_id == u.id, getattr(model, col) == target_id)); db.commit()
    return {"ok": True}

@router.post("/routes/{route_id}", status_code=201)
def add_route(route_id: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    return _add(db, FavoriteRoute, "route_id", u, Route, route_id, "Route")

@router.delete("/routes/{route_id}")
def remove_route(route_id: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    return _remove(db, FavoriteRoute, "route_id", u, route_id)

@router.post("/stops/{stop_id}", status_code=201)
def add_stop(stop_id: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    return _add(db, FavoriteStop, "stop_id", u, Stop, stop_id, "Stop")

@router.delete("/stops/{stop_id}")
def remove_stop(stop_id: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    return _remove(db, FavoriteStop, "stop_id", u, stop_id)
