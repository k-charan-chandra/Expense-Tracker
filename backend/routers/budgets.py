from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from database_models import Budget, Transaction, User
from dependencies import get_current_user
from schemas import BudgetCreate, BudgetStatusResponse, BudgetUpdate
from services import (
    build_budget_status,
    compute_budgets_for_month,
    current_month_str,
    get_accessible_category,
    parse_month_bounds,
)

router = APIRouter(prefix="/budgets", tags=["Budgets"])


@router.get("", response_model=List[BudgetStatusResponse])
def list_budgets(
    month: Optional[str] = Query(default=None, description="Month in YYYY-MM format"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List user's monthly budgets with live spent amount, remaining balance, and alert status."""
    target_month = month or current_month_str()
    return compute_budgets_for_month(db, current_user.user_id, target_month)


@router.post("", response_model=BudgetStatusResponse, status_code=status.HTTP_201_CREATED)
def create_budget(
    payload: BudgetCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a monthly budget for a specific category, preventing duplicates."""
    category = get_accessible_category(db, payload.category_id, current_user.user_id)

    existing = (
        db.query(Budget)
        .filter(
            Budget.user_id == current_user.user_id,
            Budget.category_id == payload.category_id,
            Budget.month == payload.month,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A budget for {category.name} in {payload.month} already exists",
        )

    budget = Budget(
        user_id=current_user.user_id,
        category_id=payload.category_id,
        month=payload.month,
        limit_amount=payload.limit_amount,
    )
    db.add(budget)
    db.commit()
    db.refresh(budget)
    budget.category = category

    start_date, end_date = parse_month_bounds(payload.month)
    spent = (
        db.query(func.coalesce(func.sum(Transaction.amount), 0.0))
        .filter(
            Transaction.user_id == current_user.user_id,
            Transaction.category_id == payload.category_id,
            Transaction.type == "expense",
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
        .scalar()
    )
    return build_budget_status(budget, float(spent or 0.0))


@router.put("/{budget_id}", response_model=BudgetStatusResponse)
def update_budget(
    budget_id: int,
    payload: BudgetUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update the monthly spending limit of an existing budget owned by the user."""
    budget = (
        db.query(Budget)
        .filter(Budget.budget_id == budget_id, Budget.user_id == current_user.user_id)
        .first()
    )
    if not budget:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget not found")

    budget.limit_amount = payload.limit_amount
    db.commit()
    db.refresh(budget)

    start_date, end_date = parse_month_bounds(budget.month)
    spent = (
        db.query(func.coalesce(func.sum(Transaction.amount), 0.0))
        .filter(
            Transaction.user_id == current_user.user_id,
            Transaction.category_id == budget.category_id,
            Transaction.type == "expense",
            Transaction.date >= start_date,
            Transaction.date <= end_date,
        )
        .scalar()
    )
    return build_budget_status(budget, float(spent or 0.0))


@router.delete("/{budget_id}")
def delete_budget(
    budget_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a budget owned by the authenticated user."""
    budget = (
        db.query(Budget)
        .filter(Budget.budget_id == budget_id, Budget.user_id == current_user.user_id)
        .first()
    )
    if not budget:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget not found")

    db.delete(budget)
    db.commit()
    return {"message": "Budget deleted successfully"}
