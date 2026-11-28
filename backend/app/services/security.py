import base64, hashlib, hmac, json, os, time
from app.config import settings

def hash_password(pw: str) -> str:  # scrypt, per-user random salt; plain passwords are never stored
    salt = os.urandom(16)
    h = hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${h.hex()}"

def verify_password(pw: str, stored: str) -> bool:
    try:
        _, salt, h = stored.split("$")
        return hmac.compare_digest(hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex(), h)
    except ValueError:
        return False

def _sig(payload: str) -> str:
    return hmac.new(settings.app_secret_key.encode(), payload.encode(), hashlib.sha256).hexdigest()

def make_token(user_id: int, days: int = 7) -> str:
    payload = base64.urlsafe_b64encode(json.dumps({"uid": user_id, "exp": int(time.time()) + days * 86400}).encode()).decode()
    return f"{payload}.{_sig(payload)}"

def read_token(token: str) -> int | None:
    try:
        payload, sig = token.split(".")
        if not hmac.compare_digest(sig, _sig(payload)):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload.encode()))
        return data["uid"] if data["exp"] > time.time() else None
    except Exception:
        return None
