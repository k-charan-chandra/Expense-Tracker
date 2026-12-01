import importlib.util
import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv(Path(__file__).resolve().parent / ".env")


def normalize_database_url(raw_url: str) -> str:
    """Normalize PostgreSQL URLs (including Neon/Heroku formats) for SQLAlchemy + psycopg."""
    url = (raw_url or "").strip().strip('"').strip("'")
    if not url:
        return "sqlite:///./expense_tracker.db"

    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]

    if url.startswith("postgresql://"):
        if importlib.util.find_spec("psycopg") is not None:
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        elif importlib.util.find_spec("psycopg2") is not None:
            url = "postgresql+psycopg2://" + url[len("postgresql://"):]

    return url


RAW_DATABASE_URL = os.getenv("DATABASE_URL", "")
DATABASE_URL = normalize_database_url(RAW_DATABASE_URL)

is_sqlite = DATABASE_URL.startswith("sqlite")
engine_kwargs = {"pool_pre_ping": True}

if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    # Neon serverless PostgreSQL suspends idle computes; recycle and pre-ping keep connections healthy.
    engine_kwargs.update(
        {
            "pool_recycle": 300,
            "pool_size": 5,
            "max_overflow": 10,
        }
    )

engine = create_engine(DATABASE_URL, **engine_kwargs)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """Provide a transactional SQLAlchemy database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
