import os
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["ADMIN_API_KEY"] = "test-key"
os.environ["APP_SECRET_KEY"] = "test-secret-key-for-tests"
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
import app.models  # noqa: F401  (register tables; must come BEFORE `app` is rebound below)
from app.database import Base, get_db
from app.main import app

ADMIN = {"X-Admin-Key": "test-key"}

@pytest.fixture()
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    def override():
        db = Session()
        try: yield db
        finally: db.close()
    app.dependency_overrides[get_db] = override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()

def upload(client, path, data, headers=ADMIN, dry=False):
    import json
    return client.post(f"/api/admin/import/{path}?dry_run={str(dry).lower()}", headers=headers,
                       files={"file": ("x.json", json.dumps(data).encode(), "application/json")})
