import pytest
from django.core.cache import caches

from planner import routing
from planner.geo import decode_polyline, distance_miles, interpolate, simplify
from planner.http import UpstreamError
from planner.routing import Route

CHICAGO, DENVER = (41.88, -87.63), (39.74, -104.99)


def make_route(lat, hours=10.0):
    points = [(lat, -100 + i * 0.1) for i in range(50)]
    return Route(points, [i * 10.0 for i in range(50)], [i * hours * 3600 / 49 for i in range(50)], "truck")


def test_distance_chicago_to_denver():
    assert distance_miles(CHICAGO, DENVER) == pytest.approx(920, abs=10)


def test_interpolate_between_and_outside():
    assert interpolate([0, 10, 20], [0, 100, 300], 15) == 200
    assert interpolate([0, 10], [0, 100], 99) == 100


def test_simplify_keeps_corners_and_drops_straight_points():
    assert simplify([(0, 0), (0, 1), (0, 2), (1, 2)], 0.01) == [(0, 0), (0, 2), (1, 2)]


def test_decode_polyline_google_example():
    points = decode_polyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@", precision=5)
    assert points == [(38.5, -120.2), (40.7, -120.95), (43.252, -126.453)]


def test_time_follows_the_speed_of_each_manoeuvre():
    points, miles, seconds = [(40.0, -100.0)], [0.0], [0.0]
    routing._extend(points, miles, seconds, [(40.0, -100.0), (40.0, -99.9)], 0, 0, 1, 600)  # city
    routing._extend(points, miles, seconds, [(40.0, -99.9), (40.0, -99.0)], 1, 600, 60, 3600)  # interstate
    assert (miles, seconds) == ([0, 1, 61], [0, 600, 4200])


def test_side_points_fill_up_to_three_routes_and_skip_copies():
    answers = [[make_route(40)], [make_route(40)], [make_route(41)], [make_route(42)], [make_route(43)]]
    calls = []

    def fetch(stops, alternates):
        calls.append(len(stops))
        return answers[len(calls) - 1]

    routes = routing._find_with(fetch, CHICAGO, DENVER)
    assert [r.points[0][0] for r in routes] == [40, 41, 42]
    assert calls == [2, 3, 3, 3]


def test_very_slow_detour_is_skipped():
    routes = [make_route(40, hours=10)]
    routing._add_distinct(routes, [make_route(41, hours=17)])
    assert len(routes) == 1


def test_falls_back_to_osrm(monkeypatch):
    def broken(*args):
        raise UpstreamError("down")

    monkeypatch.setattr(routing, "_valhalla", broken)
    monkeypatch.setattr(routing, "_osrm", lambda stops, n: [make_route(40), make_route(41), make_route(42)])
    assert len(routing.find_routes(CHICAGO, DENVER, 30_000)) == 3


def test_join_adds_up_miles_and_time():
    joined = routing._join(make_route(40), make_route(41))
    assert joined.total_miles == 980
    assert joined.total_seconds == pytest.approx(20 * 3600)
    assert len(joined.points) == len(joined.miles) == len(joined.seconds) == 99


def test_repeated_miles_finds_a_there_and_back_trip():
    there = [(40, -100 + i * 0.001) for i in range(100)]
    route = Route(there + there[::-1], [i * 0.1 for i in range(200)], [0.0] * 200, "truck")
    assert routing.repeated_miles(route) == pytest.approx(9, abs=1.5)
    assert routing.repeated_miles(make_route(40)) == 0


def test_truck_routes_are_cached_but_a_fallback_is_not(monkeypatch):
    caches["routes"].clear()
    trip = ((41.0, -100.0), (41.0, -95.0), 40_000)
    three = [make_route(40), make_route(41), make_route(42)]
    monkeypatch.setattr(routing, "_osrm", lambda stops, n: three)

    def broken(*args):
        raise UpstreamError("down")

    monkeypatch.setattr(routing, "_valhalla", broken)
    assert routing.find_routes(*trip) == three

    calls = []
    monkeypatch.setattr(routing, "_valhalla", lambda *args: calls.append(args) or three)
    routing.find_routes(*trip)
    routing.find_routes(*trip)
    assert len(calls) == 1
