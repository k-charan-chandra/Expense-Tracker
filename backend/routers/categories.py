from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from database_models import Budget, Category, Transaction, User
from dependencies import get_current_user
from schemas import CategoryCreate, CategoryResponse, CategoryUpdate

router = APIRouter(prefix="/categories", tags=["Categories"])


def _check_duplicate_category_name(
    db: Session, user_id: int, name: str, exclude_category_id: int | None = None
) -> None:
    """Prevent duplicate category names against defaults and user's own categories."""
    query = db.query(Category).filter(
        func.lower(Category.name) == name.lower(),
        (Category.is_default.is_(True)) | (Category.user_id == user_id),
    )
    if exclude_category_id is not None:
        query = query.filter(Category.category_id != exclude_category_id)
    if query.first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Category '{name}' already exists",
        )


@router.get("", response_model=List[CategoryResponse])
def list_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return system default categories plus the authenticated user's personal categories."""
    return (
        db.query(Category)
        .filter(
            (Category.is_default.is_(True)) | (Category.user_id == current_user.user_id)
        )
        .order_by(Category.is_default.desc(), Category.name.asc())
        .all()
    )


@router.post("", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a personal category owned by the authenticated user."""
    _check_duplicate_category_name(db, current_user.user_id, payload.name)

    category = Category(
        name=payload.name,
        user_id=current_user.user_id,
        is_default=False,
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.put("/{category_id}", response_model=CategoryResponse)
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Rename a personal category owned by the authenticated user."""
    category = db.query(Category).filter(Category.category_id == category_id).first()
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    if category.is_default:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Default categories cannot be modified by users",
        )
    if category.user_id != current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found",
        )

    _check_duplicate_category_name(
        db, current_user.user_id, payload.name, exclude_category_id=category_id
    )
    category.name = payload.name
    db.commit()
    db.refresh(category)
    return category


@router.delete("/{category_id}")
def delete_category(
    category_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a personal category if it is not referenced by transactions or budgets."""
    category = db.query(Category).filter(Category.category_id == category_id).first()
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")

    if category.is_default:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Default categories cannot be deleted by users",
        )
    if category.user_id != current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found",
        )

    has_tx = (
        db.query(Transaction)
        .filter(Transaction.category_id == category_id, Transaction.user_id == current_user.user_id)
        .first()
    )
    has_budget = (
        db.query(Budget)
        .filter(Budget.category_id == category_id, Budget.user_id == current_user.user_id)
        .first()
    )
    if has_tx or has_budget:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete category because it is used by existing transactions or budgets",
        )

    db.delete(category)
    db.commit()
    return {"message": "Category deleted successfully"}
