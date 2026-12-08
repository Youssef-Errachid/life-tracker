from datetime import date, timedelta


def streaks(done_dates: set[str], today: str, missed_dates: set[str] = frozenset()) -> tuple[int, int]:
    """(current, best) run of consecutive days a habit was marked done.

    The current streak is still alive if today is not done yet but yesterday was,
    so the day is not "lost" before it is over. If today is explicitly marked
    missed, the streak ends immediately.
    """
    days = {date.fromisoformat(d) for d in done_dates}
    best = run = 0
    prev = None
    for d in sorted(days):
        run = run + 1 if prev is not None and (d - prev).days == 1 else 1
        best = max(best, run)
        prev = d
    day = date.fromisoformat(today)
    if today in missed_dates:
        return 0, best
    if day not in days:
        day -= timedelta(days=1)
    current = 0
    while day in days:
        current += 1
        day -= timedelta(days=1)
    return current, best
