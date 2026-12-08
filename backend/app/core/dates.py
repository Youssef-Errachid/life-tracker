"""Single date convention: ISO YYYY-MM-DD strings everywhere (DB, API, UI)."""
import calendar
import re
from datetime import date

from fastapi import HTTPException

DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MONTH_PREFIX_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def days_in_month(year: int, month: int) -> int:
    return calendar.monthrange(year, month)[1]  # handles 28/29/30/31 + leap years


def month_range(year: int, month: int) -> tuple[str, str]:
    """Inclusive (first, last) ISO dates of the month, for range queries."""
    return f"{year:04d}-{month:02d}-01", f"{year:04d}-{month:02d}-{days_in_month(year, month):02d}"


def validate_month(year: int, month: int) -> None:
    if not (1900 <= year <= 2200 and 1 <= month <= 12):
        raise HTTPException(422, "Invalid year or month")


def validate_date(value: str) -> str:
    """Accept only real calendar dates written as YYYY-MM-DD."""
    if not DATE_RE.match(value):
        raise HTTPException(422, "Date must be formatted as YYYY-MM-DD")
    try:
        date.fromisoformat(value)
    except ValueError:
        raise HTTPException(422, "Invalid calendar date")
    return value

