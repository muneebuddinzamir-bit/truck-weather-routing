from datetime import timedelta

import pytest
from django.utils import timezone

from planner import service, weather
from planner.http import UpstreamError
from planner.tests.test_routing import make_route


@pytest.fixture
def body():
    return {
        "origin": {"lat": 40, "lon": -100},
        "destination": {"lat": 40, "lon": -95.1},
        "departure": (timezone.now() + timedelta(hours=2)).isoformat(),
        "load_lb": 42_000,
        "interval_miles": 50,
    }


@pytest.fixture
def stormy_north(monkeypatch):
    """Three routes; 38 mph wind on the two that run north of latitude 40.5."""
    monkeypatch.setattr(service, "find_routes", lambda *a: [make_route(42, 8), make_route(41, 9), make_route(40, 10)])

    def fake(points, start, end):
        midnight = start.replace(hour=0, minute=0, second=0, microsecond=0)
        return {
            weather.snap(p): weather.Forecast(midnight, [38 if p[0] > 40.5 else 5] * 96, [40] * 96, [0] * 96, [0] * 96)
            for p in points
        }

    monkeypatch.setattr(service, "get_forecasts", fake)


def test_plan_recommends_the_safe_route_even_if_it_is_slower(client, body, stormy_north):
    data = client.post("/api/plan", body, content_type="application/json").json()
    assert data["recommended"] == 2
    north, _, south = data["routes"]
    assert north["miles_by_risk"]["severe"] == pytest.approx(490)  # 38 mph and over 40,000 lb
    assert south["miles_by_risk"]["low"] == pytest.approx(490)
    assert [c["mile"] for c in south["checkpoints"]][-2:] == [450, 490]
    assert north["checkpoints"][0]["cause"] == "wind"
    assert len(data["heatmap"]["times"]) == 49
    assert all(len(cell["risk"]) == 49 for cell in data["heatmap"]["cells"])


def test_lighter_load_lowers_the_wind_risk(client, body, stormy_north):
    body["load_lb"] = 20_000
    north = client.post("/api/plan", body, content_type="application/json").json()["routes"][0]
    assert north["miles_by_risk"]["severe"] == 0
    assert north["miles_by_risk"]["high"] == pytest.approx(490)


@pytest.mark.parametrize(
    "change",
    [
        {"interval_miles": 30},
        {"load_lb": -1},
        {"departure": "2020-01-01T00:00:00Z"},
        {"destination": {"lat": 40, "lon": -100}},
        {"origin": {"lat": 140, "lon": 0}},
    ],
)
def test_bad_input_is_rejected(client, body, change):
    assert client.post("/api/plan", {**body, **change}, content_type="application/json").status_code == 400


def test_service_failure_gives_a_readable_502(client, body, monkeypatch):
    def broken(*args):
        raise UpstreamError("The routing service could not be reached.")

    monkeypatch.setattr(service, "find_routes", broken)
    response = client.post("/api/plan", body, content_type="application/json")
    assert response.status_code == 502
    assert "routing service" in response.json()["detail"]
