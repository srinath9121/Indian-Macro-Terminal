"""Emit the UTC query floor for the evening check on a verified session."""
from datetime import UTC, datetime, time

from scripts.run_ledger import IST, expected_session

CLOSE_GATE = time(16, 0)
CHECK_NOT_BEFORE = time(20, 30)


def query_floor(now):
    local = now.astimezone(IST)
    if local.time() < CHECK_NOT_BEFORE or expected_session(now) != local.date():
        return ""
    return datetime.combine(local.date(), CLOSE_GATE, IST).astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


if __name__ == "__main__":
    print(query_floor(datetime.now(UTC)))
