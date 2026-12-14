"""Get three different truck routes.

1. Ask Valhalla (truck profile) for a route plus alternates. It often returns only one or two.
2. Fill the gap by routing through a point to the side of the direct line.
3. The public Valhalla server accepts stops up to 1500 km apart in a straight line. A side route that
   is over the limit is sent as two requests. Trips over the limit use OSRM, which has a car profile.
"""

import threading
import time
from dataclasses import dataclass

from django.conf import settings
from django.core.cache import caches

from .geo import Point, decode_polyline, distance_miles, offset_point
from .http import UpstreamError, request_json

ROUTES_WANTED = 3
METRES_PER_MILE = 1609.344
LB_PER_TONNE = 2204.62
EMPTY_TRUCK_LB = 35_000  # tractor and empty trailer; the user gives only the load
VALHALLA_MAX_MILES = 925  # 1500 km is 932 miles; a little room for rounding
SIDE_OFFSETS = (0.15, -0.15, 0.1, -0.1, 0.22, -0.22, 0.3, -0.3)
MAX_EXTRA_TIME = 1.6  # ignore detours that take over 1.6x the fastest route
MAX_REPEATED_MILES = 2  # a side point can cause a dead-end trip there and back
CACHE_SECONDS = 60 * 60  # roads do not change when the user tries another departure time
MAX_OVERLAP = 0.8  # two routes that share over 80% of the road are the same choice


@dataclass
class Route:
    points: list[Point]
    miles: list[float]  # distance from the start at every point
    seconds: list[float]  # time from the start at every point
    profile: str  # "truck" or "car"

    @property
    def total_miles(self) -> float:
        return self.miles[-1]

    @property
    def total_seconds(self) -> float:
        return self.seconds[-1]


def find_routes(origin: Point, destination: Point, load_lb: float) -> list[Route]:
    key = f"{origin[0]:.4f},{origin[1]:.4f}:{destination[0]:.4f},{destination[1]:.4f}:{load_lb:.0f}"
    routes = caches["routes"].get(key)
    if routes:
        return routes
    if distance_miles(origin, destination) <= VALHALLA_MAX_MILES:
        try:
            routes = _find_with(lambda stops, n: _valhalla(stops, load_lb, n), origin, destination)
        except UpstreamError:
            # Not cached, so the next try gets truck routes again once Valhalla is back.
            return _find_with(_osrm, origin, destination)
    else:
        routes = _find_with(_osrm, origin, destination)
    caches["routes"].set(key, routes, CACHE_SECONDS)
    return routes


def _find_with(fetch, origin: Point, destination: Point) -> list[Route]:
    routes: list[Route] = []
    _add_distinct(routes, fetch([origin, destination], ROUTES_WANTED - 1))
    for fraction in SIDE_OFFSETS:
        if len(routes) >= ROUTES_WANTED:
            break
        try:
            candidates = fetch([origin, offset_point(origin, destination, fraction), destination], 0)
        except UpstreamError:
            continue  # the side point may be in water or far from any road
        _add_distinct(routes, [c for c in candidates if repeated_miles(c) <= MAX_REPEATED_MILES])
    return routes


def _add_distinct(routes: list[Route], candidates: list[Route]) -> None:
    for candidate in candidates:
        too_slow = routes and candidate.total_seconds > MAX_EXTRA_TIME * min(r.total_seconds for r in routes)
        if len(routes) < ROUTES_WANTED and not too_slow and all(overlap(candidate, r) < MAX_OVERLAP for r in routes):
            routes.append(candidate)


def overlap(a: Route, b: Route) -> float:
    """Share of route a that runs on the same roads as route b, compared on cells of about 1 km."""
    cells_a, cells_b = ({(round(lat, 2), round(lon, 2)) for lat, lon in r.points} for r in (a, b))
    return len(cells_a & cells_b) / len(cells_a)


def repeated_miles(route: Route) -> float:
    """Miles driven on a road the route already used, compared on cells of about 100 metres."""
    first_seen: dict[Point, float] = {}
    repeated = previous = 0.0
    for (lat, lon), mile in zip(route.points, route.miles):
        seen_at = first_seen.setdefault((round(lat, 3), round(lon, 3)), mile)
        if mile - seen_at > 1:
            repeated += mile - previous
        previous = mile
    return repeated


class _OnePerSecond:
    """The public routing servers allow one request per second."""

    def __init__(self):
        self._lock, self._last = threading.Lock(), 0.0

    def wait(self):
        with self._lock:
            time.sleep(max(0.0, self._last + 1.05 - time.monotonic()))
            self._last = time.monotonic()


_limit = _OnePerSecond()


def _valhalla(stops: list[Point], load_lb: float, alternates: int) -> list[Route]:
    if len(stops) == 3 and distance_miles(*stops[:2]) + distance_miles(*stops[1:]) > VALHALLA_MAX_MILES:
        first, second = (_valhalla(half, load_lb, 0)[0] for half in (stops[:2], stops[1:]))
        return [_join(first, second)]
    locations = [{"lat": lat, "lon": lon, "type": "break"} for lat, lon in stops]
    for middle in locations[1:-1]:
        middle.update(type="through", radius=5000)  # pass near the point, no U-turn there
    body = {
        "locations": locations,
        "costing": "truck",
        "costing_options": {"truck": {"weight": round((load_lb + EMPTY_TRUCK_LB) / LB_PER_TONNE, 1)}},
        "alternates": alternates,
        "units": "miles",
    }
    _limit.wait()
    data = request_json("routing", "POST", f"{settings.VALHALLA_URL}/route", json=body)
    trips = [data["trip"]] + [item["trip"] for item in data.get("alternates", [])]
    return [_route_from_valhalla(trip) for trip in trips]


def _join(a: Route, b: Route) -> Route:
    return Route(
        a.points + b.points[1:],
        a.miles + [a.total_miles + m for m in b.miles[1:]],
        a.seconds + [a.total_seconds + s for s in b.seconds[1:]],
        a.profile,
    )


def _route_from_valhalla(trip: dict) -> Route:
    points: list[Point] = []
    miles: list[float] = []
    seconds: list[float] = []
    for leg in trip["legs"]:
        shape = decode_polyline(leg["shape"])
        base_miles, base_seconds = (miles[-1], seconds[-1]) if miles else (0.0, 0.0)
        if not points:
            points, miles, seconds = [shape[0]], [0.0], [0.0]
        # Each manoeuvre has its own length and time, so a slow city street does not
        # get the same speed as the interstate after it.
        for step in leg["maneuvers"]:
            part = shape[step["begin_shape_index"] : step["end_shape_index"] + 1]
            _extend(points, miles, seconds, part, base_miles, base_seconds, step["length"], step["time"])
            base_miles += step["length"]
            base_seconds += step["time"]
    return Route(points, miles, seconds, "truck")


def _extend(points, miles, seconds, part, base_miles, base_seconds, length, duration) -> None:
    gaps = [distance_miles(a, b) for a, b in zip(part, part[1:])]
    total, done = sum(gaps), 0.0
    for point, gap in zip(part[1:], gaps):
        done += gap
        share = done / total if total else 1.0
        points.append(point)
        miles.append(base_miles + length * share)
        seconds.append(base_seconds + duration * share)


def _osrm(stops: list[Point], alternates: int) -> list[Route]:
    path = ";".join(f"{lon:.5f},{lat:.5f}" for lat, lon in stops)
    params = {"overview": "full", "geometries": "polyline6", "annotations": "distance,duration"}
    if alternates:
        params["alternatives"] = alternates + 1
    _limit.wait()
    data = request_json("routing", "GET", f"{settings.OSRM_URL}/route/v1/driving/{path}", params=params)
    return [_route_from_osrm(item) for item in data["routes"]]


def _route_from_osrm(item: dict) -> Route:
    points = decode_polyline(item["geometry"])
    miles, seconds = [0.0], [0.0]
    for leg in item["legs"]:
        for metres, duration in zip(leg["annotation"]["distance"], leg["annotation"]["duration"]):
            miles.append(miles[-1] + metres / METRES_PER_MILE)
            seconds.append(seconds[-1] + duration)
    size = min(len(points), len(miles))
    return Route(points[:size], miles[:size], seconds[:size], "car")
