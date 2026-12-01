import csv
import io
from datetime import date
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload

from database import get_db
from database_models import Category, Transaction, User
from dependencies import get_current_user
from schemas import TransactionCreate, TransactionResponse, TransactionUpdate
from services import get_accessible_category, parse_month_bounds, serialize_transaction

router = APIRouter(prefix="/transactions", tags=["Transactions"])


def _query_filtered_transactions(
    db: Session,
    user_id: int,
    q: Optional[str] = None,
    tx_type: Optional[Literal["income", "expense"]] = None,
    category_id: Optional[int] = None,
    month: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    min_amount: Optional[float] = None,
    max_amount: Optional[float] = None,
) -> List[Transaction]:
    """Build and execute a filtered transaction query scoped strictly to `user_id`."""
    query = (
        db.query(Transaction)
        .options(joinedload(Transaction.category))
        .join(Category, Transaction.category_id == Category.category_id)
        .filter(Transaction.user_id == user_id)
    )

    if tx_type:
        query = query.filter(Transaction.type == tx_type)
    if category_id is not None:
        query = query.filter(Transaction.category_id == category_id)
    if month:
        m_start, m_end = parse_month_bounds(month)
        query = query.filter(Transaction.date >= m_start, Transaction.date <= m_end)
    if start_date:
        query = query.filter(Transaction.date >= start_date)
    if end_date:
        query = query.filter(Transaction.date <= end_date)
    if min_amount is not None:
        query = query.filter(Transaction.amount >= min_amount)
    if max_amount is not None:
        query = query.filter(Transaction.amount <= max_amount)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            (Transaction.note.ilike(pattern)) | (Category.name.ilike(pattern))
        )

    return query.order_by(Transaction.date.desc(), Transaction.transaction_id.desc()).all()


@router.get("", response_model=List[TransactionResponse])
def list_transactions(
    q: Optional[str] = Query(default=None, description="Search note or category name"),
    type: Optional[Literal["income", "expense"]] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    month: Optional[str] = Query(default=None, description="Filter by YYYY-MM"),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    min_amount: Optional[float] = Query(default=None, ge=0),
    max_amount: Optional[float] = Query(default=None, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List and filter transactions belonging to the authenticated user."""
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="start_date cannot be after end_date",
        )
    if min_amount is not None and max_amount is not None and min_amount > max_amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="min_amount cannot exceed max_amount",
        )

    rows = _query_filtered_transactions(
        db=db,
        user_id=current_user.user_id,
        q=q,
        tx_type=type,
        category_id=category_id,
        month=month,
        start_date=start_date,
        end_date=end_date,
        min_amount=min_amount,
        max_amount=max_amount,
    )
    return [serialize_transaction(tx) for tx in rows]


@router.get("/export")
def export_transactions_csv(
    q: Optional[str] = Query(default=None),
    type: Optional[Literal["income", "expense"]] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    month: Optional[str] = Query(default=None),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    min_amount: Optional[float] = Query(default=None, ge=0),
    max_amount: Optional[float] = Query(default=None, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Export filtered user transactions as a downloadable CSV file."""
    rows = _query_filtered_transactions(
        db=db,
        user_id=current_user.user_id,
        q=q,
        tx_type=type,
        category_id=category_id,
        month=month,
        start_date=start_date,
        end_date=end_date,
        min_amount=min_amount,
        max_amount=max_amount,
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["Transaction ID", "Date", "Type", "Category", "Amount", "Note"])
    for tx in rows:
        writer.writerow([
            tx.transaction_id,
            tx.date.isoformat(),
            tx.type,
            tx.category.name if tx.category else "Unknown",
            f"{tx.amount:.2f}",
            tx.note or "",
        ])

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="transactions.csv"'},
    )


@router.post("", response_model=TransactionResponse, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new income or expense transaction for the authenticated user."""
    category = get_accessible_category(db, payload.category_id, current_user.user_id)

    tx = Transaction(
        user_id=current_user.user_id,
        category_id=category.category_id,
        type=payload.type,
        amount=payload.amount,
        date=payload.date,
        note=payload.note,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    tx.category = category
    return serialize_transaction(tx)


@router.get("/{transaction_id}", response_model=TransactionResponse)
def get_transaction(
    transaction_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get a single transaction owned by the authenticated user."""
    tx = (
        db.query(Transaction)
        .options(joinedload(Transaction.category))
        .filter(
            Transaction.transaction_id == transaction_id,
            Transaction.user_id == current_user.user_id,
        )
        .first()
    )
    if not tx:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found",
        )
    return serialize_transaction(tx)


@router.put("/{transaction_id}", response_model=TransactionResponse)
def update_transaction(
    transaction_id: int,
    payload: TransactionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update an existing transaction owned by the authenticated user."""
    tx = (
        db.query(Transaction)
        .options(joinedload(Transaction.category))
        .filter(
            Transaction.transaction_id == transaction_id,
            Transaction.user_id == current_user.user_id,
        )
        .first()
    )
    if not tx:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found",
        )

    if payload.category_id is not None:
        category = get_accessible_category(db, payload.category_id, current_user.user_id)
        tx.category_id = category.category_id
        tx.category = category
    if payload.type is not None:
        tx.type = payload.type
    if payload.amount is not None:
        tx.amount = payload.amount
    if payload.date is not None:
        tx.date = payload.date
    if payload.note is not None:
        cleaned = payload.note.strip()
        tx.note = cleaned if cleaned else None

    db.commit()
    db.refresh(tx)
    return serialize_transaction(tx)


@router.delete("/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a transaction owned by the authenticated user."""
    tx = (
        db.query(Transaction)
        .filter(
            Transaction.transaction_id == transaction_id,
            Transaction.user_id == current_user.user_id,
        )
        .first()
    )
    if not tx:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found",
        )

    db.delete(tx)
    db.commit()
    return {"message": "Transaction deleted successfully"}
