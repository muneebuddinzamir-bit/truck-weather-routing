from datetime import datetime, timedelta, timezone

import pytest
from django.core.cache import cache

from planner import weather
from planner.http import UpstreamError

START = datetime(2026, 1, 10, tzinfo=timezone.utc)


def make_forecast():
    return weather.Forecast(START, wind=[10, 20, 40], gust=[20, 30, 50], rain=[0, 0.1, 0.6], snow=[0, 0, 1])


def test_wind_is_between_hours_and_rain_uses_the_hour_that_contains_the_eta():
    now = make_forecast().at(START + timedelta(minutes=90))
    assert now.wind_mph == 30
    assert now.rain_in == 0.6
    assert now.snow_in == 1


def test_exact_hour():
    now = make_forecast().at(START + timedelta(hours=1))
    assert (now.wind_mph, now.rain_in) == (20, 0.1)


def hourly(wind):
    return {
        "time": [int(START.timestamp())],
        "wind_speed_10m": [wind],
        "wind_gusts_10m": [5],
        "rain": [0.1],
        "showers": [0.2],
        "snowfall": [0],
    }


def test_missing_value_is_an_error_not_calm_weather():
    with pytest.raises(UpstreamError):
        weather._parse(hourly(None))


def test_rain_and_showers_are_added():
    assert weather._parse(hourly(5)).rain == [pytest.approx(0.3)]


def test_close_points_share_one_call(monkeypatch):
    cache.clear()
    calls = []

    def fake_fetch(points, first, last):
        calls.append(points)
        return [make_forecast() for _ in points]

    monkeypatch.setattr(weather, "_fetch", fake_fetch)
    for _ in range(2):  # the second round comes from the cache
        found = weather.get_forecasts([(41.01, -87.02), (41.03, -87.04), (42, -88)], START, START)
    assert calls == [[(41.0, -87.0), (42, -88)]]
    assert len(found) == 2
