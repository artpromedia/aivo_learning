import os

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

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


# J4.2 — RLS tenant context. ``bind_tenant`` stamps the session with the
# learner's tenant and sets ``app.tenant_id`` transaction-locally; the
# listener re-applies it at the start of every later transaction on the same
# session, so a route that commits mid-request stays scoped (and a pooled
# connection never carries a tenant past its transaction).
_TENANT_KEY = "aivo_tenant_id"
_SET_TENANT = text("SELECT set_config('app.tenant_id', :t, true)")


def bind_tenant(db: Session, tenant_id: str | None) -> None:
    if not tenant_id or not isinstance(db, Session):
        return
    db.info[_TENANT_KEY] = str(tenant_id)
    db.execute(_SET_TENANT, {"t": str(tenant_id)})


@event.listens_for(Session, "after_begin")
def _reapply_tenant(session: Session, _transaction, connection) -> None:
    tenant = session.info.get(_TENANT_KEY)
    if tenant:
        connection.execute(_SET_TENANT, {"t": tenant})
