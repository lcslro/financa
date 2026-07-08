from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Investment, InvestmentHistory
from app.schemas import (
    InvestmentHistoryResponse,
    InvestmentResponse,
    InvestmentSnapshotRequest,
)

router = APIRouter(prefix="/api/v1/investments", tags=["investments"])


@router.get("", response_model=list[InvestmentResponse])
async def list_investments(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Investment).where(Investment.is_active == True))
    return result.scalars().all()


@router.post("/{investment_id}/snapshot", response_model=InvestmentResponse)
async def create_snapshot(
    investment_id: str,
    body: InvestmentSnapshotRequest,
    db: AsyncSession = Depends(get_db),
):
    inv = await db.get(Investment, investment_id)
    if not inv:
        raise HTTPException(404, "Investment not found")

    inv.current_value = body.value
    inv.updated_at = date.today()

    snapshot = InvestmentHistory(
        investment_id=investment_id,
        value=body.value,
        date=date.today(),
    )
    db.add(snapshot)
    await db.commit()
    await db.refresh(inv)
    return inv


@router.get("/history", response_model=list[InvestmentHistoryResponse])
async def get_history(
    months: int = Query(12),
    db: AsyncSession = Depends(get_db),
):
    from datetime import timedelta
    from sqlalchemy import func

    cutoff = date.today() - timedelta(days=months * 30)
    result = await db.execute(
        select(InvestmentHistory)
        .where(InvestmentHistory.date >= cutoff)
        .order_by(InvestmentHistory.date)
    )
    return result.scalars().all()
