import os

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = os.environ.get("DATABASE_URL", "")

# SQLAlchemy 2.x dropped the bare ``postgres://`` alias; normalize the Heroku/Neon-style
# scheme so either form works regardless of how the platform sets DATABASE_URL.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql://" + DATABASE_URL[len("postgres://"):]

# Build the engine only when a URL is configured so the module stays importable
# (app load, tooling, tests) without a database. Endpoints that need the DB fail
# at request time via get_db(); mirrors the mastery-svc pattern.
engine = create_engine(DATABASE_URL, pool_pre_ping=True, pool_size=5) if DATABASE_URL else None
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
