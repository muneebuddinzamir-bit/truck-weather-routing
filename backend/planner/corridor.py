"""Grid of points around the routes, used for the weather heatmap."""

from math import cos, floor, radians

from .geo import MILES_PER_DEGREE, Point

MAX_CELLS = 120  # keeps the weather calls and the response small
START_CELL_MILES = 12


def corridor_grid(lines: list[list[Point]]) -> tuple[list[Point], float]:
    """Cell centres on and next to the routes, plus the cell size in miles.

    The cell grows until the whole trip fits in MAX_CELLS.
    """
    all_points = [p for line in lines for p in line]
    middle_lat = sum(p[0] for p in all_points) / len(all_points)
    size = START_CELL_MILES
    while True:
        lat_step = size / MILES_PER_DEGREE
        lon_step = lat_step / cos(radians(middle_lat))
        on_route = {(floor(lat / lat_step), floor(lon / lon_step)) for lat, lon in all_points}
        cells = {(y + dy, x + dx) for y, x in on_route for dy in (-1, 0, 1) for dx in (-1, 0, 1)}
        if len(cells) <= MAX_CELLS:
            return [((y + 0.5) * lat_step, (x + 0.5) * lon_step) for y, x in sorted(cells)], size
        size *= 1.2
