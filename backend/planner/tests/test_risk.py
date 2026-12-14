import pytest

from planner.risk import Risk, overall_risk, rain_risk, snow_risk, wind_risk

LIGHT, MEDIUM, HEAVY = 20_000, 35_000, 45_000


@pytest.mark.parametrize(
    "mph, load, expected",
    [
        (0, HEAVY, Risk.LOW),
        (24.9, HEAVY, Risk.LOW),
        (25, HEAVY, Risk.MODERATE),
        (34.9, HEAVY, Risk.MODERATE),
        (35, LIGHT, Risk.HIGH),
        (44.9, MEDIUM, Risk.HIGH),
        (35, 40_000, Risk.HIGH),  # the rule says more than 40,000
        (35, 40_001, Risk.SEVERE),
        (44.9, HEAVY, Risk.SEVERE),
        (45, 30_000, Risk.SEVERE),  # the rule says more than 30,000
        (45, 30_001, Risk.NO_TRAVEL),
        (54.9, LIGHT, Risk.SEVERE),
        (55, 0, Risk.NO_TRAVEL),
    ],
)
def test_wind(mph, load, expected):
    assert wind_risk(mph, load) == expected


@pytest.mark.parametrize(
    "value, expected",
    [(0.09, 0), (0.10, 1), (0.24, 1), (0.25, 2), (0.49, 2), (0.50, 3), (1.00, 3), (1.01, 4)],
)
def test_rain(value, expected):
    assert rain_risk(value) == expected


@pytest.mark.parametrize(
    "value, expected",
    [(0.4, 0), (0.5, 1), (0.9, 1), (1.0, 2), (1.9, 2), (2.0, 3), (3.0, 3), (3.1, 4)],
)
def test_snow(value, expected):
    assert snow_risk(value) == expected


def test_worst_condition_decides():
    assert overall_risk(30, 0.6, 0, LIGHT) == (Risk.SEVERE, "rain")
    assert overall_risk(10, 0, 0, HEAVY) == (Risk.LOW, None)
