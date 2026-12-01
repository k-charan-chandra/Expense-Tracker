from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from database_models import Transaction, User
from dependencies import get_current_user
from schemas import ReportsOverviewResponse
from services import (
    compute_category_breakdown,
    compute_monthly_trends,
    current_month_str,
    get_recent_months,
    parse_month_bounds,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


def _months_between(start_date: date, end_date: date) -> List[str]:
    """Generate inclusive list of YYYY-MM strings from start_date to end_date (capped at 24)."""
    months: List[str] = []
    year, month = start_date.year, start_date.month
    while (year, month) <= (end_date.year, end_date.month):
        months.append(f"{year:04d}-{month:02d}")
        month += 1
        if month > 12:
            month = 1
            year += 1
        if len(months) >= 24:
            break
    return months


@router.get("/overview", response_model=ReportsOverviewResponse)
def get_reports_overview(
    month: Optional[str] = Query(default=None, description="Month in YYYY-MM format"),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return aggregated income, expenses, savings, category breakdown, and trends."""
    if start_date and end_date:
        if start_date > end_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="start_date cannot be after end_date",
            )
        range_start, range_end = start_date, end_date
        trend_months = _months_between(range_start, range_end)
    elif start_date or end_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both start_date and end_date must be provided together",
        )
    else:
        target_month = month or current_month_str()
        range_start, range_end = parse_month_bounds(target_month)
        trend_months = get_recent_months(target_month, count=6)

    agg_rows = (
        db.query(
            Transaction.type,
            func.coalesce(func.sum(Transaction.amount), 0.0),
            func.count(Transaction.transaction_id),
        )
        .filter(
            Transaction.user_id == current_user.user_id,
            Transaction.date >= range_start,
            Transaction.date <= range_end,
        )
        .group_by(Transaction.type)
        .all()
    )

    total_income = 0.0
    total_expenses = 0.0
    tx_count = 0
    for tx_type, amount_sum, cnt in agg_rows:
        tx_count += int(cnt)
        if tx_type == "income":
            total_income = round(float(amount_sum), 2)
        else:
            total_expenses = round(float(amount_sum), 2)

    expense_by_category = compute_category_breakdown(
        db, current_user.user_id, "expense", range_start, range_end
    )
    income_by_category = compute_category_breakdown(
        db, current_user.user_id, "income", range_start, range_end
    )
    monthly_trends = compute_monthly_trends(db, current_user.user_id, trend_months)

    return ReportsOverviewResponse(
        start_date=range_start,
        end_date=range_end,
        total_income=total_income,
        total_expenses=total_expenses,
        net_savings=round(total_income - total_expenses, 2),
        transaction_count=tx_count,
        expense_by_category=expense_by_category,
        income_by_category=income_by_category,
        monthly_trends=monthly_trends,
    )
