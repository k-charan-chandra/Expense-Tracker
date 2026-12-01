from datetime import date as date_type, datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


# --- Auth & User Schemas ---

class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Name must be at least 2 characters")
        return cleaned


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class PasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, max_length=128)


class UserResponse(BaseModel):
    user_id: int
    name: str
    email: EmailStr
    role: Literal["user", "admin"]
    status: Literal["active", "blocked"]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AdminUserStatusUpdate(BaseModel):
    status: Literal["active", "blocked"]


class AdminUserItem(UserResponse):
    transaction_count: int = 0
    budget_count: int = 0


# --- Category Schemas ---

class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def clean_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Category name cannot be empty")
        return cleaned


class CategoryUpdate(CategoryCreate):
    pass


class CategoryResponse(BaseModel):
    category_id: int
    name: str
    user_id: Optional[int] = None
    is_default: bool

    model_config = ConfigDict(from_attributes=True)


# --- Transaction Schemas ---

class TransactionCreate(BaseModel):
    category_id: int = Field(..., gt=0)
    type: Literal["income", "expense"]
    amount: float = Field(..., gt=0)
    date: date_type = Field(default_factory=date_type.today)
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("amount")
    @classmethod
    def round_amount(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Amount must be greater than zero")
        return round(float(v), 2)

    @field_validator("note")
    @classmethod
    def clean_note(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned if cleaned else None


class TransactionUpdate(BaseModel):
    category_id: Optional[int] = Field(default=None, gt=0)
    type: Optional[Literal["income", "expense"]] = None
    amount: Optional[float] = Field(default=None, gt=0)
    date: Optional[date_type] = None
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("amount")
    @classmethod
    def round_amount(cls, v: Optional[float]) -> Optional[float]:
        if v is not None:
            if v <= 0:
                raise ValueError("Amount must be greater than zero")
            return round(float(v), 2)
        return v


class TransactionResponse(BaseModel):
    transaction_id: int
    user_id: int
    category_id: int
    category_name: str
    type: Literal["income", "expense"]
    amount: float
    date: date_type
    note: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Budget Schemas ---

class BudgetCreate(BaseModel):
    category_id: int = Field(..., gt=0)
    month: str = Field(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    limit_amount: float = Field(..., gt=0)

    @field_validator("limit_amount")
    @classmethod
    def round_limit(cls, v: float) -> float:
        return round(float(v), 2)


class BudgetUpdate(BaseModel):
    limit_amount: float = Field(..., gt=0)

    @field_validator("limit_amount")
    @classmethod
    def round_limit(cls, v: float) -> float:
        return round(float(v), 2)


class BudgetStatusResponse(BaseModel):
    budget_id: int
    user_id: int
    category_id: int
    category_name: str
    month: str
    limit_amount: float
    spent_amount: float
    remaining_amount: float
    usage_percentage: float
    alert_status: Literal["ok", "warning", "exceeded"]
    alert_message: Optional[str] = None


# --- Dashboard & Reports Schemas ---

class CategoryBreakdownItem(BaseModel):
    category_id: int
    category_name: str
    total_amount: float
    percentage: float


class MonthlyTrendItem(BaseModel):
    month: str
    income: float
    expenses: float
    balance: float


class DashboardSummaryResponse(BaseModel):
    month: str
    total_income: float
    total_expenses: float
    remaining_balance: float
    total_monthly_budget: float
    category_expenses: List[CategoryBreakdownItem]
    monthly_trends: List[MonthlyTrendItem]
    recent_transactions: List[TransactionResponse]
    budgets: List[BudgetStatusResponse]
    budget_alerts: List[BudgetStatusResponse]


class ReportsOverviewResponse(BaseModel):
    start_date: date_type
    end_date: date_type
    total_income: float
    total_expenses: float
    net_savings: float
    transaction_count: int
    expense_by_category: List[CategoryBreakdownItem]
    income_by_category: List[CategoryBreakdownItem]
    monthly_trends: List[MonthlyTrendItem]


class AdminStatsResponse(BaseModel):
    total_users: int
    active_users: int
    blocked_users: int
    total_transactions: int
    total_budgets: int
    default_categories_count: int
    custom_categories_count: int
    total_transaction_volume: float
