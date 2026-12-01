import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import Base, SessionLocal, engine
from routers import admin, auth, budgets, categories, dashboard, reports, transactions
from services import seed_initial_data

load_dotenv()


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

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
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
