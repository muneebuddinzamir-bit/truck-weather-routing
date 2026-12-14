import pytest

from planner.recommend import recommend, score_route
from planner.risk import Risk

LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = Risk


def score(risks, hours):
    return score_route([i * 50.0 for i in range(len(risks))], risks, hours * 3600)


def test_miles_are_split_halfway_between_checkpoints():
    result = score([LOW, SEVERE, LOW], 2)
    assert result.miles_by_risk[SEVERE] == 50
    assert result.miles_by_risk[LOW] == 50
    assert result.average_risk == pytest.approx(1.5)


def test_short_last_segment_keeps_the_full_distance():
    result = score_route([0, 25, 50, 58], [LOW, LOW, HIGH, HIGH], 3600)
    assert sum(result.miles_by_risk.values()) == pytest.approx(58)
    assert result.miles_by_risk[HIGH] == pytest.approx(58 - 37.5)


@pytest.mark.parametrize(
    "winner, loser",
    [
        (score([HIGH, HIGH, HIGH], 9), score([LOW, SEVERE, LOW], 2)),  # 1. fewest Severe miles
        (score([MODERATE, MODERATE, MODERATE], 9), score([LOW, HIGH, LOW], 2)),  # 2. fewest High miles
        (score([LOW, LOW, LOW], 9), score([LOW, MODERATE, LOW], 2)),  # 3. lowest average risk
        (score([LOW, LOW, LOW], 2), score([LOW, LOW, LOW], 9)),  # 4. shortest time
        (score([SEVERE, SEVERE, SEVERE], 9), score([LOW, NO_TRAVEL, LOW], 2)),  # never prefer No Travel
    ],
)
def test_order_of_preference(winner, loser):
    assert recommend([loser, winner]) == 1
    assert recommend([winner, loser]) == 0


def test_nothing_is_recommended_when_every_route_is_closed():
    assert recommend([score([LOW, NO_TRAVEL], 1), score([NO_TRAVEL, NO_TRAVEL], 1)]) is None
