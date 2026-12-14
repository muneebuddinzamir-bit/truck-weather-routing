"""Score each route and pick the best one, in the order the brief gives."""

from dataclasses import dataclass

from .risk import Risk


@dataclass(frozen=True)
class Score:
    miles_by_risk: dict[Risk, float]
    average_risk: float  # 0 (Low) to 4 (No Travel), weighted by miles
    seconds: float

    @property
    def can_travel(self) -> bool:
        return self.miles_by_risk[Risk.NO_TRAVEL] == 0

    @property
    def sort_key(self) -> tuple:
        # The brief starts at Severe. No Travel is worse, so it is compared first.
        return (
            self.miles_by_risk[Risk.NO_TRAVEL],
            self.miles_by_risk[Risk.SEVERE],
            self.miles_by_risk[Risk.HIGH],
            self.average_risk,
            self.seconds,
        )


def score_route(checkpoint_miles: list[float], risks: list[Risk], seconds: float) -> Score:
    """Each checkpoint stands for the road halfway to its neighbours."""
    miles_by_risk = {level: 0.0 for level in Risk}
    last = len(checkpoint_miles) - 1
    for i, risk in enumerate(risks):
        start = 0.0 if i == 0 else (checkpoint_miles[i - 1] + checkpoint_miles[i]) / 2
        end = checkpoint_miles[i] if i == last else (checkpoint_miles[i] + checkpoint_miles[i + 1]) / 2
        miles_by_risk[risk] += end - start
    total = sum(miles_by_risk.values())
    average = sum(level * miles for level, miles in miles_by_risk.items()) / total if total else float(max(risks))
    return Score(miles_by_risk, average, seconds)


def recommend(scores: list[Score]) -> int | None:
    """Index of the best route, or None when every route has a No Travel stretch."""
    best = min(range(len(scores)), key=lambda i: scores[i].sort_key)
    return best if scores[best].can_travel else None
