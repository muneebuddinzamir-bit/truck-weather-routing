"""Small geometry helpers. Points are (lat, lon) in degrees, distances are miles."""

from bisect import bisect_left
from math import asin, cos, hypot, radians, sin, sqrt

Point = tuple[float, float]
EARTH_RADIUS_MI = 3958.8
MILES_PER_DEGREE = 69.0


def distance_miles(a: Point, b: Point) -> float:
    lat1, lon1, lat2, lon2 = map(radians, (*a, *b))
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_MI * asin(sqrt(h))


def interpolate(xs: list[float], ys: list[float], x: float) -> float:
    """Straight-line interpolation. xs must be sorted."""
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    i = bisect_left(xs, x)
    span = xs[i] - xs[i - 1]
    return ys[i] if span == 0 else ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / span


def offset_point(a: Point, b: Point, fraction: float) -> Point:
    """A point beside the middle of a-b, moved sideways by `fraction` of the a-b length."""
    mid_lat, mid_lon = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    scale = cos(radians(mid_lat))
    dy, dx = b[0] - a[0], (b[1] - a[1]) * scale
    return mid_lat + dx * fraction, mid_lon - dy * fraction / scale


def simplify(points: list[Point], tolerance_deg: float) -> list[Point]:
    """Douglas-Peucker: drop points that barely change the line, so the browser gets less data."""
    if len(points) < 3:
        return points
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        start, end = stack.pop()
        (y1, x1), (y2, x2) = points[start], points[end]
        dx, dy = x2 - x1, y2 - y1
        length = hypot(dx, dy)
        worst, index = 0.0, None
        for i in range(start + 1, end):
            y, x = points[i]
            gap = abs(dy * (x - x1) - dx * (y - y1)) / length if length else hypot(x - x1, y - y1)
            if gap > worst:
                worst, index = gap, i
        if index is not None and worst > tolerance_deg:
            keep.add(index)
            stack += [(start, index), (index, end)]
    return [points[i] for i in sorted(keep)]


def decode_polyline(text: str, precision: int = 6) -> list[Point]:
    """Decode the encoded polyline format that Valhalla returns."""
    points, index, lat, lon = [], 0, 0, 0
    while index < len(text):
        deltas = []
        for _ in range(2):
            shift = result = 0
            while True:
                byte = ord(text[index]) - 63
                index += 1
                result |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20:
                    break
            deltas.append(~(result >> 1) if result & 1 else result >> 1)
        lat, lon = lat + deltas[0], lon + deltas[1]
        points.append((lat / 10**precision, lon / 10**precision))
    return points
