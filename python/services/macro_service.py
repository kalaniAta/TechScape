"""Macroeconomic indicator query services."""

from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from python.db.models import MacroIndicator


def list_macro_indicators(
    session: Session,
    indicator_name: Optional[str] = None,
    year_from: Optional[int] = None,
    year_to: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """Returns longitudinal macroeconomic indicators."""
    stmt = select(MacroIndicator)
    if indicator_name:
        stmt = stmt.where(MacroIndicator.indicator_name == indicator_name)
    if year_from is not None:
        stmt = stmt.where(MacroIndicator.year >= year_from)
    if year_to is not None:
        stmt = stmt.where(MacroIndicator.year <= year_to)

    rows = (
        session.execute(stmt.order_by(MacroIndicator.year.asc(), MacroIndicator.indicator_name.asc()))
        .scalars()
        .all()
    )
    return [
        {
            "indicator_id": m.indicator_id,
            "indicator_name": m.indicator_name,
            "year": m.year,
            "quarter": m.quarter,
            "population_group": m.population_group,
            "value": m.value,
            "unit": m.unit,
            "source": m.source,
        }
        for m in rows
    ]
