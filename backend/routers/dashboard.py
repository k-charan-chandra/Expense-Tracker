from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from database import get_db
from database_models import Transaction, User
from dependencies import get_current_user
from schemas import DashboardSummaryResponse
from services import (
    compute_budgets_for_month,
    compute_category_breakdown,
    compute_monthly_trends,
    current_month_str,
    get_recent_months,
    parse_month_bounds,
    serialize_transaction,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary(
    month: Optional[str] = Query(default=None, description="Month in YYYY-MM format"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all DB-backed metrics, charts, recent transactions, and budget alerts for a month."""
    target_month = month or current_month_str()
    start_date, end_date = parse_month_bounds(target_month)

    totals_rows = (
        db.query(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0.0))
        .filter(
            Transaction.user_id == current_user.user_id,
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
        .group_by(Transaction.type)
        .all()
    )
    totals_map = {tx_type: float(val) for tx_type, val in totals_rows}
    total_income = round(totals_map.get("income", 0.0), 2)
    total_expenses = round(totals_map.get("expense", 0.0), 2)
    remaining_balance = round(total_income - total_expenses, 2)

    budgets = compute_budgets_for_month(db, current_user.user_id, target_month)
    total_monthly_budget = round(sum(b.limit_amount for b in budgets), 2)
    budget_alerts = [b for b in budgets if b.alert_status in ("warning", "exceeded")]

    category_expenses = compute_category_breakdown(
        db, current_user.user_id, "expense", start_date, end_date
    )

    trend_months = get_recent_months(target_month, count=6)
    monthly_trends = compute_monthly_trends(db, current_user.user_id, trend_months)

    recent_rows = (
        db.query(Transaction)
        .options(joinedload(Transaction.category))
        .filter(
            Transaction.user_id == current_user.user_id,
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
        .order_by(Transaction.date.desc(), Transaction.transaction_id.desc())
        .limit(8)
        .all()
    )

    return DashboardSummaryResponse(
        month=target_month,
        total_income=total_income,
        total_expenses=total_expenses,
        remaining_balance=remaining_balance,
        total_monthly_budget=total_monthly_budget,
        category_expenses=category_expenses,
        monthly_trends=monthly_trends,
        recent_transactions=[serialize_transaction(tx) for tx in recent_rows],
        budgets=budgets,
        budget_alerts=budget_alerts,
    )
