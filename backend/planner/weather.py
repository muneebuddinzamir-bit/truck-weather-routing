"""Hourly forecast from Open-Meteo for many points at once."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from math import ceil

from django.conf import settings
from django.core.cache import cache

from .geo import Point
from .http import UpstreamError, request_json

BATCH_SIZE = 100
CACHE_SECONDS = 30 * 60
FIELDS = ("wind_speed_10m", "wind_gusts_10m", "rain", "showers", "snowfall")


@dataclass(frozen=True)
class Conditions:
    wind_mph: float
    gust_mph: float
    rain_in: float
    snow_in: float


@dataclass
class Forecast:
    start: datetime
    wind: list[float]
    gust: list[float]
    rain: list[float]
    snow: list[float]

    def at(self, when: datetime) -> Conditions:
        """Conditions at an exact time, for example an ETA of 14:20."""
        hours = min(max((when - self.start).total_seconds() / 3600, 0), len(self.wind) - 1)
        before, after = int(hours), ceil(hours)
        share = hours - before

        def between(values: list[float]) -> float:
            return values[before] + (values[after] - values[before]) * share

        # Wind is a value at the hour, so 14:20 sits between 14:00 and 15:00.
        # Rain and snow are totals for the hour before, so 14:20 is inside the 15:00 value.
        return Conditions(between(self.wind), between(self.gust), self.rain[after], self.snow[after])


def snap(point: Point) -> Point:
    """Round to 0.1 degree (about 7 miles) so close points share one forecast call."""
    return round(point[0], 1), round(point[1], 1)


def get_forecasts(points: list[Point], start: datetime, end: datetime) -> dict[Point, Forecast]:
    """Forecast for every point, keyed by snap(point)."""
    first_day = start.astimezone(timezone.utc).date()
    last_day = (end.astimezone(timezone.utc) + timedelta(hours=1)).date()
    keys = {p: f"wx:{p[0]}:{p[1]}:{first_day}:{last_day}" for p in dict.fromkeys(map(snap, points))}
    cached = cache.get_many(keys.values())
    found = {p: cached[key] for p, key in keys.items() if key in cached}
    missing = [p for p in keys if p not in found]
    batches = [missing[i : i + BATCH_SIZE] for i in range(0, len(missing), BATCH_SIZE)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = pool.map(lambda batch: _fetch(batch, first_day, last_day), batches)
        for batch, forecasts in zip(batches, results):
            fresh = dict(zip(batch, forecasts, strict=True))
            cache.set_many({keys[p]: f for p, f in fresh.items()}, CACHE_SECONDS)
            found.update(fresh)
    return found


def _fetch(points: list[Point], first_day, last_day) -> list[Forecast]:
    data = request_json(
        "weather",
        "GET",
        f"{settings.OPEN_METEO_URL}/v1/forecast",
        params={
            "latitude": ",".join(str(p[0]) for p in points),
            "longitude": ",".join(str(p[1]) for p in points),
            "hourly": ",".join(FIELDS),
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timeformat": "unixtime",
            "timezone": "GMT",
            "start_date": first_day.isoformat(),
            "end_date": last_day.isoformat(),
        },
    )
    return [_parse(item["hourly"]) for item in (data if isinstance(data, list) else [data])]


def _parse(hourly: dict) -> Forecast:
    # A missing value must not look like calm weather.
    if any(value is None for name in FIELDS for value in hourly[name]):
        raise UpstreamError("The weather service has no complete forecast for this trip. Try an earlier departure.")
    return Forecast(
        start=datetime.fromtimestamp(hourly["time"][0], timezone.utc),
        wind=hourly["wind_speed_10m"],
        gust=hourly["wind_gusts_10m"],
        rain=[a + b for a, b in zip(hourly["rain"], hourly["showers"])],
        snow=hourly["snowfall"],
    )
