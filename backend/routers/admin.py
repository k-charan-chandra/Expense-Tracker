from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from database_models import Budget, Category, Transaction, User
from dependencies import require_admin
from schemas import (
    AdminStatsResponse,
    AdminUserItem,
    AdminUserStatusUpdate,
    CategoryCreate,
    CategoryResponse,
)

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/stats", response_model=AdminStatsResponse)
def get_system_stats(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Return high-level system usage metrics for the admin dashboard."""
    total_users = db.query(func.count(User.user_id)).scalar() or 0
    active_users = db.query(func.count(User.user_id)).filter(User.status == "active").scalar() or 0
    blocked_users = db.query(func.count(User.user_id)).filter(User.status == "blocked").scalar() or 0
    total_transactions = db.query(func.count(Transaction.transaction_id)).scalar() or 0
    total_budgets = db.query(func.count(Budget.budget_id)).scalar() or 0
    default_categories_count = (
        db.query(func.count(Category.category_id)).filter(Category.is_default.is_(True)).scalar() or 0
    )
    custom_categories_count = (
        db.query(func.count(Category.category_id)).filter(Category.is_default.is_(False)).scalar() or 0
    )
    total_volume = float(db.query(func.coalesce(func.sum(Transaction.amount), 0.0)).scalar() or 0.0)

    return AdminStatsResponse(
        total_users=total_users,
        active_users=active_users,
        blocked_users=blocked_users,
        total_transactions=total_transactions,
        total_budgets=total_budgets,
        default_categories_count=default_categories_count,
        custom_categories_count=custom_categories_count,
        total_transaction_volume=round(total_volume, 2),
    )


@router.get("/users", response_model=List[AdminUserItem])
def list_all_users(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """List all registered users with their transaction and budget counts."""
    tx_counts = dict(
        db.query(Transaction.user_id, func.count(Transaction.transaction_id))
        .group_by(Transaction.user_id)
        .all()
    )
    budget_counts = dict(
        db.query(Budget.user_id, func.count(Budget.budget_id))
        .group_by(Budget.user_id)
        .all()
    )

    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        AdminUserItem(
            user_id=u.user_id,
            name=u.name,
            email=u.email,
            role=u.role,
            status=u.status,
            created_at=u.created_at,
            transaction_count=int(tx_counts.get(u.user_id, 0)),
            budget_count=int(budget_counts.get(u.user_id, 0)),
        )
        for u in users
    ]


@router.patch("/users/{user_id}/status", response_model=AdminUserItem)
def update_user_status(
    user_id: int,
    payload: AdminUserStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Block or unblock a registered user account."""
    if user_id == admin.user_id and payload.status == "blocked":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot block their own account",
        )

    user = db.query(User).filter(User.user_id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user.status = payload.status
    db.commit()
    db.refresh(user)

    tx_count = db.query(func.count(Transaction.transaction_id)).filter(Transaction.user_id == user_id).scalar() or 0
    budget_count = db.query(func.count(Budget.budget_id)).filter(Budget.user_id == user_id).scalar() or 0

    return AdminUserItem(
        user_id=user.user_id,
        name=user.name,
        email=user.email,
        role=user.role,
        status=user.status,
        created_at=user.created_at,
        transaction_count=int(tx_count),
        budget_count=int(budget_count),
    )


@router.get("/categories", response_model=List[CategoryResponse])
def list_default_categories(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """List all system default categories."""
    return (
        db.query(Category)
        .filter(Category.is_default.is_(True))
        .order_by(Category.name.asc())
        .all()
    )


@router.post("/categories", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def add_default_category(
    payload: CategoryCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Add a new system-wide default category."""
    existing = (
        db.query(Category)
        .filter(Category.is_default.is_(True), func.lower(Category.name) == payload.name.lower())
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Default category '{payload.name}' already exists",
        )

    category = Category(name=payload.name, user_id=None, is_default=True)
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.delete("/categories/{category_id}")
def delete_default_category(
    category_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Delete a default category if it is not referenced by existing transactions or budgets."""
    category = (
        db.query(Category)
        .filter(Category.category_id == category_id, Category.is_default.is_(True))
        .first()
    )
    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Default category not found",
        )

    has_tx = db.query(Transaction).filter(Transaction.category_id == category_id).first()
    has_budget = db.query(Budget).filter(Budget.category_id == category_id).first()
    if has_tx or has_budget:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot remove default category while transactions or budgets reference it",
        )

    db.delete(category)
    db.commit()
    return {"message": "Default category removed successfully"}
