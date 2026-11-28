from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import User
from app.services.security import hash_password, make_token, read_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])

class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_]+$")
    password: str = Field(min_length=8, max_length=72)

class AuthOut(BaseModel):
    token: str; username: str

def _need_secret():
    if not settings.app_secret_key:
        raise HTTPException(503, "Accounts are disabled (APP_SECRET_KEY not set)")

def current_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> User:
    _need_secret()
    uid = read_token(authorization.removeprefix("Bearer ").strip()) if authorization else None
    user = db.get(User, uid) if uid else None
    if not user or not user.is_active:
        raise HTTPException(401, "Please sign in")
    return user

@router.post("/register", response_model=AuthOut, status_code=201)
def register(c: Credentials, db: Session = Depends(get_db)):
    _need_secret()
    if db.scalar(select(User).where(User.username == c.username)):
        raise HTTPException(409, "Username already taken")
    u = User(username=c.username, password_hash=hash_password(c.password), role="user")
    db.add(u); db.commit(); db.refresh(u)
    return AuthOut(token=make_token(u.id), username=u.username)

@router.post("/login", response_model=AuthOut)
def login(c: Credentials, db: Session = Depends(get_db)):
    _need_secret()
    u = db.scalar(select(User).where(User.username == c.username))
    if not u or not u.is_active or not verify_password(c.password, u.password_hash):
        raise HTTPException(401, "Invalid username or password")
    return AuthOut(token=make_token(u.id), username=u.username)

@router.get("/me")
def me(u: User = Depends(current_user)):
    return {"username": u.username, "role": u.role}
