import calendar
import os
from datetime import date, datetime
from typing import List, Tuple

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from database_models import Budget, Category, Transaction, User
from schemas import (
    BudgetStatusResponse,
    CategoryBreakdownItem,
    MonthlyTrendItem,
    TransactionResponse,
)
from security import hash_password

DEFAULT_CATEGORY_NAMES = [
    "Food",
    "Travel",
    "Rent",
    "Shopping",
    "Bills",
    "Entertainment",
    "Healthcare",
    "Education",
    "Salary",
    "Other",
]


def seed_initial_data(db: Session) -> None:
    """Seed default categories and a default admin account if none exists."""
    existing_defaults = {
        c.name.lower()
        for c in db.query(Category).filter(Category.is_default.is_(True)).all()
    }
    for name in DEFAULT_CATEGORY_NAMES:
        if name.lower() not in existing_defaults:
            db.add(Category(name=name, user_id=None, is_default=True))

    admin_exists = db.query(User).filter(User.role == "admin").first()
    if not admin_exists:
        admin_name = os.getenv("DEFAULT_ADMIN_NAME", "System Admin")
        admin_email = os.getenv("DEFAULT_ADMIN_EMAIL", "admin@expensetracker.com").lower()
        admin_password = os.getenv("DEFAULT_ADMIN_PASSWORD", "Admin@123")
        existing_by_email = db.query(User).filter(User.email == admin_email).first()
        if not existing_by_email:
            db.add(
                User(
                    name=admin_name,
                    email=admin_email,
                    password_hash=hash_password(admin_password),
                    role="admin",
                    status="active",
                )
            )
    db.commit()


def current_month_str() -> str:
    """Return current UTC/local month as YYYY-MM."""
    return date.today().strftime("%Y-%m")


def parse_month_bounds(month: str) -> Tuple[date, date]:
    """Validate YYYY-MM string and return (first_day, last_day)."""
    try:
        parsed = datetime.strptime(month, "%Y-%m")
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Month must be formatted as YYYY-MM",
        )
    last_day = calendar.monthrange(parsed.year, parsed.month)[1]
    return date(parsed.year, parsed.month, 1), date(parsed.year, parsed.month, last_day)


def get_recent_months(end_month: str, count: int = 6) -> List[str]:
    """Return `count` consecutive YYYY-MM strings ending at `end_month`."""
    start_bound, _ = parse_month_bounds(end_month)
    year = start_bound.year
    month = start_bound.month
    months: List[str] = []
    for _ in range(count):
        months.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    months.reverse()
    return months


def get_accessible_category(db: Session, category_id: int, user_id: int) -> Category:
    """Fetch a category that is either a system default or owned by `user_id`."""
    category = (
        db.query(Category)
        .filter(
            Category.category_id == category_id,
            (Category.is_default.is_(True)) | (Category.user_id == user_id),
        )
        .first()
    )
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found or not accessible",
        )
    return category


def serialize_transaction(tx: Transaction) -> TransactionResponse:
    """Convert ORM Transaction (with loaded category) to response schema."""
    return TransactionResponse(
        transaction_id=tx.transaction_id,
        user_id=tx.user_id,
        category_id=tx.category_id,
        category_name=tx.category.name if tx.category else "Unknown",
        type=tx.type,
        amount=round(float(tx.amount), 2),
        date=tx.date,
        note=tx.note,
        created_at=tx.created_at,
    )


def build_budget_status(budget: Budget, spent_amount: float) -> BudgetStatusResponse:
    """Compute budget usage, remaining amount, and alert state per SRS rules."""
    limit_val = round(float(budget.limit_amount), 2)
    spent_val = round(float(spent_amount), 2)
    remaining_val = round(limit_val - spent_val, 2)
    usage_pct = round((spent_val / limit_val) * 100, 2) if limit_val > 0 else 0.0
    cat_name = budget.category.name if budget.category else "Unknown"

    if usage_pct >= 100.0:
        alert_status = "exceeded"
        alert_message = f"Budget exceeded for {cat_name} ({usage_pct:.1f}% used)."
    elif usage_pct >= 80.0:
        alert_status = "warning"
        alert_message = f"Warning: {cat_name} budget is at {usage_pct:.1f}% usage."
    else:
        alert_status = "ok"
        alert_message = None

    return BudgetStatusResponse(
        budget_id=budget.budget_id,
        user_id=budget.user_id,
        category_id=budget.category_id,
        category_name=cat_name,
        month=budget.month,
        limit_amount=limit_val,
        spent_amount=spent_val,
        remaining_amount=remaining_val,
        usage_percentage=usage_pct,
        alert_status=alert_status,
        alert_message=alert_message,
    )


def compute_budgets_for_month(
    db: Session, user_id: int, month: str
) -> List[BudgetStatusResponse]:
    """Return all monthly budgets for a user enriched with actual expense usage."""
    start_date, end_date = parse_month_bounds(month)

    spent_rows = (
        db.query(Transaction.category_id, func.coalesce(func.sum(Transaction.amount), 0.0))
        .filter(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
        .group_by(Transaction.category_id)
        .all()
    )
    spent_map = {cat_id: float(total) for cat_id, total in spent_rows}

    budgets = (
        db.query(Budget)
        .filter(Budget.user_id == user_id, Budget.month == month)
        .order_by(Budget.budget_id.asc())
        .all()
    )

    return [build_budget_status(b, spent_map.get(b.category_id, 0.0)) for b in budgets]


def compute_category_breakdown(
    db: Session,
    user_id: int,
    tx_type: str,
    start_date: date,
    end_date: date,
) -> List[CategoryBreakdownItem]:
    """Aggregate income or expenses by category over a date range."""
    rows = (
        db.query(
            Category.category_id,
            Category.name,
            func.coalesce(func.sum(Transaction.amount), 0.0).label("total"),
        )
        .join(Transaction, Transaction.category_id == Category.category_id)
        .filter(
            Transaction.user_id == user_id,
            Transaction.type == tx_type,
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
        .group_by(Category.category_id, Category.name)
        .order_by(func.sum(Transaction.amount).desc())
        .all()
    )

    grand_total = sum(float(row.total) for row in rows)
    items: List[CategoryBreakdownItem] = []
    for row in rows:
        amt = round(float(row.total), 2)
        pct = round((amt / grand_total) * 100, 2) if grand_total > 0 else 0.0
        items.append(
            CategoryBreakdownItem(
                category_id=row.category_id,
                category_name=row.name,
                total_amount=amt,
                percentage=pct,
            )
        )
    return items


def compute_monthly_trends(
    db: Session, user_id: int, months: List[str]
) -> List[MonthlyTrendItem]:
    """Compute income, expense, and balance per month across the provided month list."""
    if not months:
        return []
    start_date, _ = parse_month_bounds(months[0])
    _, end_date = parse_month_bounds(months[-1])

    txs = (
        db.query(Transaction.date, Transaction.type, Transaction.amount)
        .filter(
            Transaction.user_id == user_id,
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
        .all()
    )

    buckets = {m: {"income": 0.0, "expenses": 0.0} for m in months}
    for tx_date, tx_type, amount in txs:
        key = tx_date.strftime("%Y-%m")
        if key in buckets:
            if tx_type == "income":
                buckets[key]["income"] += float(amount)
            else:
                buckets[key]["expenses"] += float(amount)

    results: List[MonthlyTrendItem] = []
    for m in months:
        inc = round(buckets[m]["income"], 2)
        exp = round(buckets[m]["expenses"], 2)
        results.append(
            MonthlyTrendItem(
                month=m,
                income=inc,
                expenses=exp,
                balance=round(inc - exp, 2),
            )
        )
    return results
