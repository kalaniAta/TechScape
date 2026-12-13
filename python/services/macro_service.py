"""Macroeconomic indicator query and sync services."""

import csv
import json
import os
import re
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from python.db.models import MacroIndicator

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_MACRO_CSV = os.path.join(PROJECT_ROOT, "data", "raw", "macro_labour_indicators_dcs_cbsl.csv")

WORLD_BANK_SERIES = [
    ("SL.UEM.TOTL.ZS", "National Unemployment Rate", "National Total", "Percentage (%)", "WB_SL.UEM.TOTL.ZS"),
    ("SL.UEM.1524.ZS", "Youth Unemployment Rate (15-24)", "Youth (15-24)", "Percentage (%)", "WB_SL.UEM.1524.ZS"),
]

ALLOWED_MACRO_INDICATORS = frozenset(
    {
        "National Unemployment Rate",
        "Youth Unemployment Rate (20-29)",
        "Youth Unemployment Rate (15-24)",
        "Female Labour Force Participation Rate",
        "Telecommunications Computer & Info Export Earnings",
    }
)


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


def _clean_opt(val: Optional[str]) -> Optional[str]:
    if val is None:
        return None
    s = val.strip()
    return s if s else None


def fetch_world_bank_indicators(timeout: int = 10) -> List[Dict[str, Any]]:
    """
    Fetches official Sri Lanka (LKA) unemployment series from the World Bank Open Data API.
    Returns empty list gracefully on network/API errors.
    """
    results: List[Dict[str, Any]] = []
    for wb_code, ind_name, pop_group, unit, id_prefix in WORLD_BANK_SERIES:
        url = f"https://api.worldbank.org/v2/country/LKA/indicator/{wb_code}?format=json&per_page=20"
        req = urllib.request.Request(url, headers={"User-Agent": "TechScape-Analytics/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except Exception:
            continue

        if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
            continue

        for entry in payload[1]:
            raw_val = entry.get("value")
            raw_year = entry.get("date")
            if raw_val is None or not raw_year:
                continue
            try:
                year = int(raw_year)
                val = round(float(raw_val), 2)
            except (TypeError, ValueError):
                continue
            results.append(
                {
                    "indicator_id": f"{id_prefix}_{year}",
                    "indicator_name": ind_name,
                    "year": year,
                    "quarter": "Annual",
                    "population_group": pop_group,
                    "value": val,
                    "unit": unit,
                    "source": f"WorldBank_API_{wb_code}_{year}",
                }
            )
    return results


def sync_macro_indicators(
    session: Session,
    csv_path: Optional[str] = None,
    include_world_bank: bool = True,
) -> Dict[str, Any]:
    """
    Synchronizes macro_indicators from:
      1) Local curated CSV (inserts new rows and updates changed values), and
      2) Optional World Bank Open Data API (gap-fills only missing (indicator_name, year) pairs).
    """
    path = csv_path or DEFAULT_MACRO_CSV
    csv_inserted = 0
    csv_updated = 0
    wb_inserted = 0

    existing_by_id: Dict[str, MacroIndicator] = {
        m.indicator_id: m for m in session.scalars(select(MacroIndicator)).all()
    }
    existing_name_year: set[Tuple[str, int]] = {
        (m.indicator_name, m.year) for m in existing_by_id.values()
    }

    if os.path.exists(path):
        with open(path, "r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                mid = row["indicator_id"].strip()
                ind_name = row.get("indicator_name", "").strip()
                year = int(row.get("year", 2026))
                quarter = _clean_opt(row.get("quarter"))
                pop_group = _clean_opt(row.get("population_group"))
                val = float(row.get("value", 0.0))
                unit = _clean_opt(row.get("unit"))
                source = _clean_opt(row.get("source"))

                existing = existing_by_id.get(mid)
                if existing is None:
                    obj = MacroIndicator(
                        indicator_id=mid,
                        indicator_name=ind_name,
                        year=year,
                        quarter=quarter,
                        population_group=pop_group,
                        value=val,
                        unit=unit,
                        source=source,
                    )
                    session.add(obj)
                    existing_by_id[mid] = obj
                    existing_name_year.add((ind_name, year))
                    csv_inserted += 1
                elif (
                    existing.value != val
                    or existing.indicator_name != ind_name
                    or existing.source != source
                    or existing.quarter != quarter
                ):
                    existing.indicator_name = ind_name
                    existing.year = year
                    existing.quarter = quarter
                    existing.population_group = pop_group
                    existing.value = val
                    existing.unit = unit
                    existing.source = source
                    csv_updated += 1

    if include_world_bank:
        for wb_row in fetch_world_bank_indicators():
            key = (wb_row["indicator_name"], wb_row["year"])
            mid = wb_row["indicator_id"]
            if key in existing_name_year or mid in existing_by_id:
                continue
            obj = MacroIndicator(
                indicator_id=mid,
                indicator_name=wb_row["indicator_name"],
                year=wb_row["year"],
                quarter=wb_row["quarter"],
                population_group=wb_row["population_group"],
                value=wb_row["value"],
                unit=wb_row["unit"],
                source=wb_row["source"],
            )
            session.add(obj)
            existing_by_id[mid] = obj
            existing_name_year.add(key)
            wb_inserted += 1

    session.commit()
    return {
        "status": "synced",
        "csv_inserted": csv_inserted,
        "csv_updated": csv_updated,
        "world_bank_inserted": wb_inserted,
        "total_indicators": len(existing_by_id),
    }


def _build_indicator_id(indicator_name: str, year: int, quarter: Optional[str]) -> str:
    slug = re.sub(r"[^A-Z0-9]+", "_", indicator_name.upper()).strip("_")[:18]
    q = (quarter or "Annual").strip()
    q_suffix = "" if q.lower() == "annual" else f"_{re.sub(r'[^A-Z0-9]+', '', q.upper())}"
    return f"IND_{slug}_{year}{q_suffix}"


def add_macro_indicator(
    session: Session,
    data: Dict[str, Any],
    csv_path: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Creates or updates a single MacroIndicator in SQLite and syncs it to the raw CSV.
    """
    ind_name = str(data["indicator_name"]).strip()
    if ind_name not in ALLOWED_MACRO_INDICATORS:
        raise ValueError(
            f"Unsupported indicator_name '{ind_name}'. Allowed: {sorted(ALLOWED_MACRO_INDICATORS)}"
        )
    year = int(data["year"])
    quarter = _clean_opt(data.get("quarter")) or "Annual"
    pop_group = _clean_opt(data.get("population_group"))
    value = float(data["value"])
    unit = _clean_opt(data.get("unit")) or "Percentage (%)"
    source = _clean_opt(data.get("source")) or f"Manual_{year}"
    mid = _clean_opt(data.get("indicator_id")) or _build_indicator_id(ind_name, year, quarter)

    obj = session.get(MacroIndicator, mid)
    if obj is None:
        obj = MacroIndicator(
            indicator_id=mid,
            indicator_name=ind_name,
            year=year,
            quarter=quarter,
            population_group=pop_group,
            value=value,
            unit=unit,
            source=source,
        )
        session.add(obj)
    else:
        obj.indicator_name = ind_name
        obj.year = year
        obj.quarter = quarter
        obj.population_group = pop_group
        obj.value = value
        obj.unit = unit
        obj.source = source
    session.commit()

    path = csv_path or DEFAULT_MACRO_CSV
    fieldnames = [
        "indicator_id",
        "indicator_name",
        "year",
        "quarter",
        "population_group",
        "value",
        "unit",
        "source",
    ]
    rows: List[Dict[str, Any]] = []
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))

    new_row = {
        "indicator_id": mid,
        "indicator_name": ind_name,
        "year": str(year),
        "quarter": quarter,
        "population_group": pop_group or "",
        "value": str(int(value) if value.is_integer() else value),
        "unit": unit,
        "source": source,
    }
    replaced = False
    for idx, r in enumerate(rows):
        if r.get("indicator_id", "").strip() == mid:
            rows[idx] = new_row
            replaced = True
            break
    if not replaced:
        rows.append(new_row)

    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    return {
        "indicator_id": obj.indicator_id,
        "indicator_name": obj.indicator_name,
        "year": obj.year,
        "quarter": obj.quarter,
        "population_group": obj.population_group,
        "value": obj.value,
        "unit": obj.unit,
        "source": obj.source,
    }
