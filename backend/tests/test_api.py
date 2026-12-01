import csv
import io
import os
import sys
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# Ensure backend directory is importable
BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import main as app_main  # noqa: E402
from database import Base, get_db  # noqa: E402
from main import app  # noqa: E402
from services import seed_initial_data  # noqa: E402


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_expense.db"
    engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}
    )

    @event.listens_for(engine, "connect")
    def set_pragma(dbapi_connection, _):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    monkeypatch.setattr(app_main, "engine", engine)
    monkeypatch.setattr(app_main, "SessionLocal", TestingSessionLocal)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


def register_and_get_headers(client: TestClient, name: str, email: str, password: str = "Secret123"):
    res = client.post(
        "/auth/register",
        json={"name": name, "email": email, "password": password},
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, res.json()["user"]


def login_and_get_headers(client: TestClient, email: str, password: str):
    res = client.post("/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, res.json()["user"]


def test_swagger_docs_and_health(client: TestClient):
    health = client.get("/")
    assert health.status_code == 200
    docs = client.get("/docs")
    assert docs.status_code == 200
    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    for prefix in ["/auth/register", "/transactions", "/categories", "/budgets", "/dashboard/summary", "/reports/overview", "/admin/users"]:
        assert prefix in paths


def test_registration_login_invalid_and_duplicate(client: TestClient):
    headers, user = register_and_get_headers(client, "Alice", "alice@example.com", "Pass1234")
    assert user["role"] == "user"
    assert user["status"] == "active"

    # Duplicate email registration
    dup = client.post(
        "/auth/register",
        json={"name": "Alice Two", "email": "ALICE@example.com", "password": "Pass1234"},
    )
    assert dup.status_code == 409

    # Valid login
    login_ok = client.post(
        "/auth/login", json={"email": "alice@example.com", "password": "Pass1234"}
    )
    assert login_ok.status_code == 200
    assert "access_token" in login_ok.json()

    # Invalid login
    bad_login = client.post(
        "/auth/login", json={"email": "alice@example.com", "password": "WrongPassword"}
    )
    assert bad_login.status_code == 401

    # Change password + login with new password
    cp = client.put(
        "/auth/change-password",
        json={"current_password": "Pass1234", "new_password": "NewPass567"},
        headers=headers,
    )
    assert cp.status_code == 200
    login_new = client.post(
        "/auth/login", json={"email": "alice@example.com", "password": "NewPass567"}
    )
    assert login_new.status_code == 200

    # Logout revokes token
    logout_res = client.post("/auth/logout", headers=headers)
    assert logout_res.status_code == 200
    after_logout = client.get("/auth/me", headers=headers)
    assert after_logout.status_code == 401


def test_transactions_crud_and_dashboard_calculations(client: TestClient):
    headers, _ = register_and_get_headers(client, "Bob", "bob@example.com")

    cats = client.get("/categories", headers=headers).json()
    cat_map = {c["name"]: c["category_id"] for c in cats}
    assert "Food" in cat_map and "Salary" in cat_map

    # Add income (default date = today)
    inc = client.post(
        "/transactions",
        json={"category_id": cat_map["Salary"], "type": "income", "amount": 5000, "note": "Monthly salary"},
        headers=headers,
    )
    assert inc.status_code == 201
    assert inc.json()["date"] == date.today().isoformat()

    # Add expense
    exp1 = client.post(
        "/transactions",
        json={"category_id": cat_map["Food"], "type": "expense", "amount": 120.50, "note": "Groceries"},
        headers=headers,
    )
    assert exp1.status_code == 201
    exp1_id = exp1.json()["transaction_id"]

    # Edit expense
    upd = client.put(
        f"/transactions/{exp1_id}",
        json={"amount": 200.0, "note": "Groceries & snacks"},
        headers=headers,
    )
    assert upd.status_code == 200
    assert upd.json()["amount"] == 200.0

    # Dashboard calculations
    month = date.today().strftime("%Y-%m")
    dash = client.get(f"/dashboard/summary?month={month}", headers=headers)
    assert dash.status_code == 200
    data = dash.json()
    assert data["total_income"] == 5000.0
    assert data["total_expenses"] == 200.0
    assert data["remaining_balance"] == 4800.0

    # Delete transaction
    del_res = client.delete(f"/transactions/{exp1_id}", headers=headers)
    assert del_res.status_code == 200
    dash2 = client.get(f"/dashboard/summary?month={month}", headers=headers).json()
    assert dash2["total_expenses"] == 0.0
    assert dash2["remaining_balance"] == 5000.0


def test_budget_alerts_80_and_100_percent(client: TestClient):
    headers, _ = register_and_get_headers(client, "Cara", "cara@example.com")
    cats = client.get("/categories", headers=headers).json()
    food_id = next(c["category_id"] for c in cats if c["name"] == "Food")
    month = "2026-11"

    # Create monthly budget of 100
    b_res = client.post(
        "/budgets",
        json={"category_id": food_id, "month": month, "limit_amount": 100},
        headers=headers,
    )
    assert b_res.status_code == 201
    budget_id = b_res.json()["budget_id"]
    assert b_res.json()["alert_status"] == "ok"

    # Duplicate budget must be rejected
    dup_b = client.post(
        "/budgets",
        json={"category_id": food_id, "month": month, "limit_amount": 200},
        headers=headers,
    )
    assert dup_b.status_code == 409

    # Spend 50 -> below 80% (ok)
    client.post(
        "/transactions",
        json={"category_id": food_id, "type": "expense", "amount": 50, "date": "2026-11-05"},
        headers=headers,
    )
    b1 = client.get(f"/budgets?month={month}", headers=headers).json()[0]
    assert b1["usage_percentage"] == 50.0
    assert b1["alert_status"] == "ok"

    # Spend 30 more (total 80) -> 80% warning
    client.post(
        "/transactions",
        json={"category_id": food_id, "type": "expense", "amount": 30, "date": "2026-11-10"},
        headers=headers,
    )
    b2 = client.get(f"/budgets?month={month}", headers=headers).json()[0]
    assert b2["usage_percentage"] == 80.0
    assert b2["alert_status"] == "warning"

    # Spend 25 more (total 105) -> >=100% exceeded
    client.post(
        "/transactions",
        json={"category_id": food_id, "type": "expense", "amount": 25, "date": "2026-11-15"},
        headers=headers,
    )
    b3 = client.get(f"/budgets?month={month}", headers=headers).json()[0]
    assert b3["usage_percentage"] == 105.0
    assert b3["remaining_amount"] == -5.0
    assert b3["alert_status"] == "exceeded"

    # Update limit to 200 -> drops back to 52.5% ok
    upd = client.put(f"/budgets/{budget_id}", json={"limit_amount": 200}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["alert_status"] == "ok"


def test_search_filter_and_csv_export(client: TestClient):
    headers, _ = register_and_get_headers(client, "Dan", "dan@example.com")
    cats = {c["name"]: c["category_id"] for c in client.get("/categories", headers=headers).json()}

    client.post("/transactions", json={"category_id": cats["Food"], "type": "expense", "amount": 25.5, "date": "2026-10-01", "note": "Lunch cafe"}, headers=headers)
    client.post("/transactions", json={"category_id": cats["Travel"], "type": "expense", "amount": 180.0, "date": "2026-10-12", "note": "Train ticket"}, headers=headers)
    client.post("/transactions", json={"category_id": cats["Salary"], "type": "income", "amount": 3000.0, "date": "2026-10-15", "note": "Paycheck"}, headers=headers)

    # Search by query
    q_res = client.get("/transactions?q=cafe", headers=headers).json()
    assert len(q_res) == 1 and q_res[0]["note"] == "Lunch cafe"

    # Filter by type + min_amount
    f_res = client.get("/transactions?type=expense&min_amount=100", headers=headers).json()
    assert len(f_res) == 1 and f_res[0]["category_name"] == "Travel"

    # CSV export
    csv_res = client.get("/transactions/export?type=expense", headers=headers)
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    rows = list(csv.reader(io.StringIO(csv_res.text)))
    assert rows[0] == ["Transaction ID", "Date", "Type", "Category", "Amount", "Note"]
    assert len(rows) == 3  # header + 2 expense rows


def test_user_data_isolation_and_unauthorized_access(client: TestClient):
    # Unauthenticated access blocked
    assert client.get("/transactions").status_code == 401
    assert client.get("/admin/users").status_code == 401

    u1_headers, _ = register_and_get_headers(client, "User One", "u1@example.com")
    u2_headers, _ = register_and_get_headers(client, "User Two", "u2@example.com")

    # Non-admin cannot access admin endpoints
    assert client.get("/admin/users", headers=u1_headers).status_code == 403
    assert client.post("/admin/categories", json={"name": "Hack"}, headers=u1_headers).status_code == 403

    # User 1 creates personal category, transaction, budget
    cat1 = client.post("/categories", json={"name": "Pets"}, headers=u1_headers).json()
    tx1 = client.post(
        "/transactions",
        json={"category_id": cat1["category_id"], "type": "expense", "amount": 45, "date": "2026-11-01"},
        headers=u1_headers,
    ).json()
    b1 = client.post(
        "/budgets",
        json={"category_id": cat1["category_id"], "month": "2026-11", "limit_amount": 150},
        headers=u1_headers,
    ).json()

    # User 2 cannot see or mutate User 1's resources
    u2_cats = [c["name"] for c in client.get("/categories", headers=u2_headers).json()]
    assert "Pets" not in u2_cats
    assert client.put(f"/categories/{cat1['category_id']}", json={"name": "Stolen"}, headers=u2_headers).status_code == 404
    assert client.get(f"/transactions/{tx1['transaction_id']}", headers=u2_headers).status_code == 404
    assert client.delete(f"/transactions/{tx1['transaction_id']}", headers=u2_headers).status_code == 404
    assert client.delete(f"/budgets/{b1['budget_id']}", headers=u2_headers).status_code == 404
    assert client.post(
        "/transactions",
        json={"category_id": cat1["category_id"], "type": "expense", "amount": 10},
        headers=u2_headers,
    ).status_code == 404


def test_admin_block_unblock_and_default_categories(client: TestClient):
    user_headers, user = register_and_get_headers(client, "Eve", "eve@example.com", "EvePass123")
    admin_email = os.getenv("DEFAULT_ADMIN_EMAIL", "admin@expensetracker.com")
    admin_password = os.getenv("DEFAULT_ADMIN_PASSWORD", "Admin@123")
    admin_headers, _ = login_and_get_headers(client, admin_email, admin_password)

    # Admin stats and users list
    stats = client.get("/admin/stats", headers=admin_headers)
    assert stats.status_code == 200
    assert stats.json()["total_users"] >= 2

    # Admin blocks user
    block = client.patch(
        f"/admin/users/{user['user_id']}/status",
        json={"status": "blocked"},
        headers=admin_headers,
    )
    assert block.status_code == 200
    assert block.json()["status"] == "blocked"

    # Blocked user cannot access protected endpoint with existing token or log in
    assert client.get("/transactions", headers=user_headers).status_code == 403
    login_blocked = client.post("/auth/login", json={"email": "eve@example.com", "password": "EvePass123"})
    assert login_blocked.status_code == 403

    # Admin unblocks user
    unblock = client.patch(
        f"/admin/users/{user['user_id']}/status",
        json={"status": "active"},
        headers=admin_headers,
    )
    assert unblock.status_code == 200
    assert unblock.json()["status"] == "active"
    assert client.get("/transactions", headers=user_headers).status_code == 200

    # Admin adds & deletes default category
    new_cat = client.post("/admin/categories", json={"name": "Investments"}, headers=admin_headers)
    assert new_cat.status_code == 201
    cat_id = new_cat.json()["category_id"]
    del_cat = client.delete(f"/admin/categories/{cat_id}", headers=admin_headers)
    assert del_cat.status_code == 200


def test_neon_postgresql_url_normalization():
    from sqlalchemy import create_engine
    from database import normalize_database_url

    neon_url = "postgresql://neondb_owner:pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    normalized = normalize_database_url(neon_url)
    assert normalized.startswith("postgresql+psycopg://")
    assert "sslmode=require" in normalized

    legacy_url = "  'postgres://user:pass@ep-demo.neon.tech/neondb?sslmode=require'  "
    normalized_legacy = normalize_database_url(legacy_url)
    assert normalized_legacy.startswith("postgresql+psycopg://")

    pg_engine = create_engine(normalized, pool_pre_ping=True, pool_recycle=300)
    assert pg_engine.dialect.name == "postgresql"
    pg_engine.dispose()


def test_cors_origin_parsing_and_preflight(client: TestClient):
    from main import _parse_allowed_origins

    parsed = _parse_allowed_origins(' "https://app.example.com/", http://localhost:5173/ ')
    assert parsed == ["https://app.example.com", "http://localhost:5173"]

    preflight = client.options(
        "/auth/login",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == "http://localhost:5173"


