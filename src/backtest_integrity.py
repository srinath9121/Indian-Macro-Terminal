"""Validation of historical replay inputs; never substitutes missing observations."""
from datetime import date
import math


def completed_history(frame, today: date):
    """Use only dated, previous-session provider rows with valid closes and volume."""
    if frame.empty:
        return frame
    if not frame.index.is_unique:
        raise ValueError("Duplicate historical sessions")
    frame = frame.sort_index()
    prior = frame[frame.index.date < today]
    if not prior.index.normalize().is_unique:
        raise ValueError("Duplicate historical session dates")
    for column in ("Close", "Volume"):
        values = prior[column]
        if not all(math.isfinite(float(x)) for x in values):
            raise ValueError(f"Missing or invalid historical {column}")
        if any((x <= 0 if column == "Close" else x < 0) for x in values):
            raise ValueError(f"Invalid historical {column}")
    return prior


def session_return(prices, start, horizon):
    """Exact close-to-close return over observed sessions, not maximum drawdown."""
    end = start + horizon
    if start < 0 or horizon <= 0 or end >= len(prices):
        return None
    base, future = float(prices.iloc[start]), float(prices.iloc[end])
    if not (math.isfinite(base) and base > 0 and math.isfinite(future) and future > 0):
        return None
    return (future / base - 1) * 100
