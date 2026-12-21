"""Checkpoint sampling and arrival-time estimation for GeoJSON routes."""

from datetime import timedelta
from math import asin, cos, radians, sin, sqrt

EARTH_RADIUS_MI = 3958.7613
END_MERGE_MI = 0.5


def haversine_miles(a, b):
    """Great-circle distance between two [longitude, latitude] positions."""
    lon1, lat1, lon2, lat2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_MI * asin(sqrt(min(1.0, max(0.0, h))))


def make_checkpoints(coords, interval_mi, departure, duration_s):
    """Sample start, interval points, and destination; interpolate ETA linearly by miles."""
    if interval_mi <= 0 or duration_s <= 0:
        raise ValueError("Interval and duration must be positive.")
    cumulative = [0.0]
    for a, b in zip(coords, coords[1:]):
        cumulative.append(cumulative[-1] + haversine_miles(a, b))
    total = cumulative[-1]
    if total <= 0:
        raise ValueError("Route geometry has zero length.")

    targets, n = [0.0], 1
    while n * interval_mi < total - END_MERGE_MI:
        targets.append(float(n * interval_mi))
        n += 1
    targets.append(total)

    checkpoints, i = [], 0
    for index, mile in enumerate(targets):
        while i < len(coords) - 2 and cumulative[i + 1] < mile:
            i += 1
        length = cumulative[i + 1] - cumulative[i]
        fraction = (mile - cumulative[i]) / length if length else 0.0
        a, b = coords[i], coords[i + 1]
        checkpoints.append({
            "index": index,
            "mile": mile,
            "coordinates": [
                round(a[0] + (b[0] - a[0]) * fraction, 6),
                round(a[1] + (b[1] - a[1]) * fraction, 6),
            ],
            "eta": departure + timedelta(seconds=duration_s * mile / total),
        })
    return checkpoints
