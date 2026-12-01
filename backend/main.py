import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import Base, SessionLocal, engine
from routers import admin, auth, budgets, categories, dashboard, reports, transactions
from services import seed_initial_data

load_dotenv(Path(__file__).resolve().parent / ".env")


def _parse_allowed_origins(raw: str) -> list[str]:
    """Normalize comma-separated CORS origins, stripping quotes and trailing slashes."""
    origins: list[str] = []
    for item in raw.split(","):
        cleaned = item.strip().strip('"').strip("'").rstrip("/")
        if cleaned:
            origins.append(cleaned)
    return origins


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create database tables and seed default categories/admin on startup."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Personal Expense Tracker API",
    description="Full-stack Personal Expense Tracker REST API with JWT authentication, budgeting, reporting, and role-based access control.",
    version="1.0.0",
    lifespan=lifespan,
)

allowed_origins = _parse_allowed_origins(
    os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
)
allowed_origin_regex = os.getenv("ALLOWED_ORIGIN_REGEX", "").strip() or None
allow_all = "*" in allowed_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_all else allowed_origins,
    allow_origin_regex=None if allow_all else allowed_origin_regex,
    allow_credentials=not allow_all,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(transactions.router)
app.include_router(categories.router)
app.include_router(budgets.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(admin.router)


@app.get("/", tags=["Health"])
def health_check():
    """Verify API service availability."""
    return {"status": "ok", "service": "Personal Expense Tracker API", "docs": "/docs"}
