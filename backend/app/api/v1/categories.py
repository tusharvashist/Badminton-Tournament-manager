import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.models.tournament import Category, Tournament
from app.schemas.tournament import CategoryResponse
from app.services.age_validator import (
    calculate_age_on_cutoff,
    validate_category_eligibility,
    EligibilityCheckRequest,
    EligibilityCheckResponse
)

router = APIRouter(tags=["Categories & Eligibility"])


@router.post("/categories/check-eligibility", response_model=EligibilityCheckResponse)
async def check_player_eligibility(payload: EligibilityCheckRequest):
    """
    Live Age Category Eligibility Validator:
    - Calculates exact completed ages on tournament cutoff date.
    - Validates individual minimum age requirements (e.g. 35+).
    - Validates combined doubles age sum (e.g. MD80+).
    """
    is_eligible, message = validate_category_eligibility(
        cutoff=payload.cutoff_date,
        event_type=payload.event_type,
        min_individual_age=payload.min_individual_age,
        max_individual_age=payload.max_individual_age,
        min_combined_age=payload.min_combined_age,
        p1_dob=payload.player1_dob,
        p2_dob=payload.player2_dob
    )

    p1_age = calculate_age_on_cutoff(payload.player1_dob, payload.cutoff_date)
    p2_age = calculate_age_on_cutoff(payload.player2_dob, payload.cutoff_date) if payload.player2_dob else None
    combined = (p1_age + p2_age) if p2_age is not None else None

    return EligibilityCheckResponse(
        is_eligible=is_eligible,
        message=message,
        player1_age=p1_age,
        player2_age=p2_age,
        combined_age=combined
    )


@router.get("/tournaments/{tournament_id}/categories", response_model=List[CategoryResponse])
async def list_tournament_categories(
    tournament_id: uuid.UUID,
    db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(Category)
        .where(Category.tournament_id == tournament_id)
        .order_by(Category.code.asc())
    )
    result = await db.execute(stmt)
    return result.scalars().all()
