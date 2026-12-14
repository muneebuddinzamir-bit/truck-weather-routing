"""Risk rules from the brief. Pure functions: no network, no Django."""

from enum import IntEnum


class Risk(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


def wind_risk(mph: float, load_lb: float) -> Risk:
    """The table has whole numbers (25-34, 35-44), so 34.5 mph still counts as 25-34."""
    if mph >= 55:
        return Risk.NO_TRAVEL
    if mph >= 45:
        return Risk.NO_TRAVEL if load_lb > 30_000 else Risk.SEVERE
    if mph >= 35:
        return Risk.SEVERE if load_lb > 40_000 else Risk.HIGH
    if mph >= 25:
        return Risk.MODERATE
    return Risk.LOW


def rain_risk(inches_per_hour: float) -> Risk:
    return _precipitation_risk(inches_per_hour, moderate=0.10, high=0.25, severe=0.50, no_travel=1.00)


def snow_risk(inches_per_hour: float) -> Risk:
    return _precipitation_risk(inches_per_hour, moderate=0.5, high=1.0, severe=2.0, no_travel=3.0)


def _precipitation_risk(value: float, *, moderate: float, high: float, severe: float, no_travel: float) -> Risk:
    # A shared edge (0.25 is in two columns) goes to the higher risk.
    # "No Travel" is written as "greater than", so exactly 1.00 in/hr of rain is still Severe.
    if value > no_travel:
        return Risk.NO_TRAVEL
    if value >= severe:
        return Risk.SEVERE
    if value >= high:
        return Risk.HIGH
    if value >= moderate:
        return Risk.MODERATE
    return Risk.LOW


def overall_risk(wind_mph: float, rain_in: float, snow_in: float, load_lb: float) -> tuple[Risk, str | None]:
    """The worst condition decides. Also returns which one it was (None when all are low)."""
    risks = {"wind": wind_risk(wind_mph, load_lb), "rain": rain_risk(rain_in), "snow": snow_risk(snow_in)}
    cause = max(risks, key=risks.__getitem__)
    return risks[cause], cause if risks[cause] > Risk.LOW else None
