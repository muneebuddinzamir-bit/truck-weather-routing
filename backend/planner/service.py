"""Builds the full answer for one trip: routes, checkpoints, recommendation, heatmap."""

from datetime import datetime, timedelta

from .corridor import corridor_grid
from .geo import Point, interpolate, simplify
from .recommend import Score, recommend, score_route
from .risk import Risk, overall_risk
from .routing import Route, find_routes
from .weather import get_forecasts, snap

SLIDER_HOURS = 48
CORRIDOR_SAMPLE_MILES = 5
LINE_TOLERANCE_DEG = 0.0005  # about 50 metres


def plan_trip(origin: Point, destination: Point, departure: datetime, load_lb: float, interval: int) -> dict:
    routes = find_routes(origin, destination, load_lb)
    stops = [checkpoint_positions(route, interval) for route in routes]
    # Sampled every few miles, whatever interval the user picked, so the corridor has no gaps.
    samples = [[point for point, _, _ in checkpoint_positions(route, CORRIDOR_SAMPLE_MILES)] for route in routes]
    grid, cell_miles = corridor_grid(samples)

    longest = max(route.total_seconds for route in routes)
    end = departure + max(timedelta(seconds=longest), timedelta(hours=SLIDER_HOURS))
    checkpoints_and_grid = [point for route_stops in stops for point, _, _ in route_stops] + grid
    forecasts = get_forecasts(checkpoints_and_grid, departure, end)

    checkpoints = [[_checkpoint(stop, departure, load_lb, forecasts) for stop in route_stops] for route_stops in stops]
    scores = [
        score_route([c["mile"] for c in items], [Risk(c["risk"]) for c in items], route.total_seconds)
        for route, items in zip(routes, checkpoints)
    ]
    return {
        "recommended": recommend(scores),
        "routes": [_route(*parts, departure) for parts in zip(routes, checkpoints, scores)],
        "heatmap": _heatmap(grid, cell_miles, departure, load_lb, forecasts),
    }


def checkpoint_positions(route: Route, interval: int) -> list[tuple[Point, float, float]]:
    """(point, mile, seconds from start) at the origin, every `interval` miles, and the destination."""
    marks = [float(m) for m in range(0, int(route.total_miles) + 1, interval)]
    if route.total_miles - marks[-1] > 0.01:
        marks.append(route.total_miles)
    lats, lons = [p[0] for p in route.points], [p[1] for p in route.points]
    return [
        (
            (interpolate(route.miles, lats, mark), interpolate(route.miles, lons, mark)),
            mark,
            interpolate(route.miles, route.seconds, mark),
        )
        for mark in marks
    ]


def _checkpoint(stop, departure: datetime, load_lb: float, forecasts) -> dict:
    point, mile, seconds = stop
    eta = departure + timedelta(seconds=seconds)
    now = forecasts[snap(point)].at(eta)
    risk, cause = overall_risk(now.wind_mph, now.rain_in, now.snow_in, load_lb)
    return {
        "lat": round(point[0], 5),
        "lon": round(point[1], 5),
        "mile": round(mile, 1),
        "eta": eta.isoformat(),
        "wind_mph": round(now.wind_mph, 1),
        "gust_mph": round(now.gust_mph, 1),
        "rain_in": round(now.rain_in, 2),
        "snow_in": round(now.snow_in, 2),
        "risk": int(risk),
        "cause": cause,
    }


def _route(route: Route, checkpoints: list[dict], score: Score, departure: datetime) -> dict:
    return {
        "profile": route.profile,
        "distance_miles": round(route.total_miles, 1),
        "duration_seconds": round(route.total_seconds),
        "arrival": (departure + timedelta(seconds=route.total_seconds)).isoformat(),
        "can_travel": score.can_travel,
        "average_risk": round(score.average_risk, 2),
        "miles_by_risk": {level.name.lower(): round(miles, 1) for level, miles in score.miles_by_risk.items()},
        "line": [[round(lon, 5), round(lat, 5)] for lat, lon in simplify(route.points, LINE_TOLERANCE_DEG)],
        "checkpoints": checkpoints,
    }


def _heatmap(grid: list[Point], cell_miles: float, departure: datetime, load_lb: float, forecasts) -> dict:
    """All hours at once, so moving the slider needs no request."""
    times = [departure + timedelta(hours=h) for h in range(SLIDER_HOURS + 1)]
    cells = []
    for point in grid:
        hours = [forecasts[snap(point)].at(t) for t in times]
        cells.append(
            {
                "lat": round(point[0], 4),
                "lon": round(point[1], 4),
                "wind": [round(h.wind_mph, 1) for h in hours],
                "rain": [round(h.rain_in, 2) for h in hours],
                "snow": [round(h.snow_in, 2) for h in hours],
                "risk": [int(overall_risk(h.wind_mph, h.rain_in, h.snow_in, load_lb)[0]) for h in hours],
            }
        )
    return {"cell_miles": round(cell_miles, 1), "times": [t.isoformat() for t in times], "cells": cells}
