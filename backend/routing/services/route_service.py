"""OpenRouteService integration for truck route generation."""

import os
from typing import Any

import requests
from django.core.exceptions import ImproperlyConfigured

ORS_BASE_URL = os.getenv(
    "OPENROUTESERVICE_BASE_URL", "https://api.heigit.org/openrouteservice"
).rstrip("/")
ORS_DIRECTIONS_URL = f"{ORS_BASE_URL}/v2/directions/driving-hgv/geojson"
REQUEST_TIMEOUT_SECONDS = 15
MAX_ALTERNATIVE_ROUTE_DISTANCE_METERS = 100_000


class RouteServiceError(Exception):
    """Base class for safe, API-facing route service errors."""


class RouteProviderUnavailable(RouteServiceError):
    """The provider could not be reached or credentials are missing."""


class RouteProviderResponseError(RouteServiceError):
    """The provider returned an invalid or unusable response."""


def generate_routes(origin: list[float], destination: list[float]) -> list[dict[str, Any]]:
    """Return up to three real ORS routes for [longitude, latitude] points."""
    api_key = os.getenv("OPENROUTESERVICE_API_KEY", "").strip()
    if not api_key:
        raise ImproperlyConfigured("OPENROUTESERVICE_API_KEY is not configured")

    payload = {"coordinates": [origin, destination]}
    try:
        primary_body = _request_directions(payload, api_key)
    except requests.Timeout as exc:
        raise RouteProviderUnavailable("Route provider timed out") from exc
    except requests.RequestException as exc:
        raise RouteProviderUnavailable("Route provider request failed") from exc

    primary_routes = _parse_routes(primary_body)
    # ORS only permits alternative_routes when the calculated route is <= 100 km.
    # The first request gets the actual route distance, avoiding a straight-line
    # estimate that could incorrectly enable alternatives on a longer road route.
    if primary_routes[0]["distance"] > MAX_ALTERNATIVE_ROUTE_DISTANCE_METERS:
        return [_public_route(primary_routes[0], 1)]

    alternative_payload = {
        **payload,
        "alternative_routes": {"target_count": 3, "share_factor": 0.6, "weight_factor": 1.4},
    }
    try:
        alternative_body = _request_directions(alternative_payload, api_key)
    except requests.Timeout as exc:
        raise RouteProviderUnavailable("Route provider timed out") from exc
    except requests.RequestException as exc:
        raise RouteProviderUnavailable("Route provider request failed") from exc

    return [_public_route(route, index) for index, route in enumerate(_parse_routes(alternative_body)[:3], start=1)]


def _request_directions(payload: dict[str, Any], api_key: str) -> dict[str, Any]:
    response = requests.post(
        ORS_DIRECTIONS_URL,
        json=payload,
        headers={"Authorization": api_key, "Content-Type": "application/json", "Accept": "application/geo+json"},
        timeout=REQUEST_TIMEOUT_SECONDS,
    )
    response.raise_for_status()
    try:
        body = response.json()
    except (ValueError, AttributeError) as exc:
        raise RouteProviderResponseError("Route provider returned invalid JSON") from exc
    if not isinstance(body, dict):
        raise RouteProviderResponseError("Route provider returned an invalid response")
    return body


def _parse_routes(body: dict[str, Any]) -> list[dict[str, Any]]:
    try:
        features = body.get("features")
    except AttributeError as exc:
        raise RouteProviderResponseError("Route provider returned an invalid response") from exc
    if not isinstance(features, list) or not features:
        raise RouteProviderResponseError("Route provider returned no route features")

    routes = []
    for feature in features:
        if not isinstance(feature, dict):
            raise RouteProviderResponseError("Route provider returned an invalid route feature")
        properties = feature.get("properties")
        geometry = feature.get("geometry")
        summary = properties.get("summary") if isinstance(properties, dict) else None
        distance = summary.get("distance") if isinstance(summary, dict) else None
        duration = summary.get("duration") if isinstance(summary, dict) else None
        if (
            not isinstance(geometry, dict)
            or geometry.get("type") != "LineString"
            or not isinstance(geometry.get("coordinates"), list)
            or len(geometry["coordinates"]) < 2
            or not isinstance(distance, (int, float))
            or not isinstance(duration, (int, float))
            or distance < 0
            or duration < 0
        ):
            raise RouteProviderResponseError("Route provider returned an invalid route feature")
        routes.append({
            "distance": distance,
            "duration": duration,
            "geometry": geometry,
        })
    return routes


def _public_route(route: dict[str, Any], index: int) -> dict[str, Any]:
    return {
        "route_id": f"route-{index}",
        "distance": route["distance"],
        "duration": route["duration"],
        "geometry": route["geometry"],
    }
