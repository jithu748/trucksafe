"""Truck route generation via Valhalla (default) or HeiGIT OpenRouteService."""

import logging
import math
import os
from typing import Any

import requests
from django.core.exceptions import ImproperlyConfigured

logger = logging.getLogger(__name__)

DEFAULT_ROUTING_PROVIDER = "valhalla"
DEFAULT_VALHALLA_ROUTE_URL = "https://valhalla1.openstreetmap.de/route"
ORS_BASE_URL = os.getenv(
    "OPENROUTESERVICE_BASE_URL", "https://api.heigit.org/openrouteservice"
).rstrip("/")
ORS_DIRECTIONS_URL = f"{ORS_BASE_URL}/v2/directions/driving-hgv/geojson"
REQUEST_TIMEOUT_SECONDS = 15
MAX_ALTERNATIVE_ROUTE_DISTANCE_METERS = 100_000
MAX_ROUTES = 3
USER_AGENT = "TruckSafe/1.0"


class RouteServiceError(Exception):
    """Base class for safe, API-facing route service errors."""


class RouteProviderUnavailable(RouteServiceError):
    """The provider could not be reached or credentials are missing."""


class RouteProviderResponseError(RouteServiceError):
    """The provider returned an invalid or unusable response."""


def get_routing_provider() -> str:
    """Return the normalized routing provider name from ROUTING_PROVIDER."""
    raw = os.getenv("ROUTING_PROVIDER", DEFAULT_ROUTING_PROVIDER).strip().lower()
    if raw in {"valhalla", "openrouteservice", "ors"}:
        return "openrouteservice" if raw == "ors" else raw
    raise ImproperlyConfigured(f"Unsupported ROUTING_PROVIDER: {raw!r}")


def generate_routes(origin: list[float], destination: list[float]) -> list[dict[str, Any]]:
    """Return up to three real truck routes for [longitude, latitude] points."""
    provider = get_routing_provider()
    if provider == "valhalla":
        return _generate_valhalla_routes(origin, destination)
    return _generate_ors_routes(origin, destination)


def _generate_valhalla_routes(origin: list[float], destination: list[float]) -> list[dict[str, Any]]:
    url = os.getenv("VALHALLA_ROUTE_URL", DEFAULT_VALHALLA_ROUTE_URL).strip() or DEFAULT_VALHALLA_ROUTE_URL
    payload = {
        "locations": [
            {"lon": origin[0], "lat": origin[1]},
            {"lon": destination[0], "lat": destination[1]},
        ],
        "costing": "truck",
        "alternates": MAX_ROUTES - 1,
        "format": "osrm",
        "shape_format": "geojson",
    }
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": USER_AGENT,
    }
    body = _post_json(url, payload, headers, provider_name="Valhalla")
    routes = _parse_valhalla_routes(body)
    return [_public_route(route, index) for index, route in enumerate(routes[:MAX_ROUTES], start=1)]


def _generate_ors_routes(origin: list[float], destination: list[float]) -> list[dict[str, Any]]:
    api_key = os.getenv("OPENROUTESERVICE_API_KEY", "").strip()
    if not api_key:
        raise ImproperlyConfigured("OPENROUTESERVICE_API_KEY is not configured")

    base_url = os.getenv("OPENROUTESERVICE_BASE_URL", ORS_BASE_URL).strip().rstrip("/")
    directions_url = (
        ORS_DIRECTIONS_URL
        if base_url == ORS_BASE_URL
        else f"{base_url}/v2/directions/driving-hgv/geojson"
    )
    headers = {
        "Authorization": api_key,
        "Content-Type": "application/json",
        "Accept": "application/geo+json",
    }
    payload = {"coordinates": [origin, destination]}
    primary_body = _post_json(directions_url, payload, headers, provider_name="OpenRouteService")
    primary_routes = _parse_ors_routes(primary_body)

    # ORS only permits alternative_routes when the calculated route is <= 100 km.
    # The first request gets the actual route distance, avoiding a straight-line
    # estimate that could incorrectly enable alternatives on a longer road route.
    if primary_routes[0]["distance"] > MAX_ALTERNATIVE_ROUTE_DISTANCE_METERS:
        return [_public_route(primary_routes[0], 1)]

    alternative_payload = {
        **payload,
        "alternative_routes": {"target_count": MAX_ROUTES, "share_factor": 0.6, "weight_factor": 1.4},
    }
    alternative_body = _post_json(
        directions_url, alternative_payload, headers, provider_name="OpenRouteService"
    )
    return [
        _public_route(route, index)
        for index, route in enumerate(_parse_ors_routes(alternative_body)[:MAX_ROUTES], start=1)
    ]


def _post_json(
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    *,
    provider_name: str,
) -> dict[str, Any]:
    try:
        response = requests.post(
            url,
            json=payload,
            headers=headers,
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
    except requests.Timeout as exc:
        logger.warning("%s route request timed out.", provider_name)
        raise RouteProviderUnavailable("Route provider timed out") from exc
    except requests.HTTPError as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        logger.warning("%s route request failed with HTTP %s.", provider_name, status_code)
        raise RouteProviderUnavailable("Route provider request failed") from exc
    except requests.RequestException as exc:
        logger.warning("%s route request failed: %s", provider_name, type(exc).__name__)
        raise RouteProviderUnavailable("Route provider request failed") from exc

    try:
        body = response.json()
    except (ValueError, AttributeError) as exc:
        raise RouteProviderResponseError("Route provider returned invalid JSON") from exc
    if not isinstance(body, dict):
        raise RouteProviderResponseError("Route provider returned an invalid response")
    return body


def _parse_valhalla_routes(body: dict[str, Any]) -> list[dict[str, Any]]:
    if body.get("code") != "Ok":
        raise RouteProviderResponseError("Route provider returned a non-Ok status")
    raw_routes = body.get("routes")
    if not isinstance(raw_routes, list) or not raw_routes:
        raise RouteProviderResponseError("Route provider returned no routes")

    routes = []
    for item in raw_routes:
        if not isinstance(item, dict):
            raise RouteProviderResponseError("Route provider returned an invalid route")
        routes.append(
            _validated_route(
                item.get("distance"),
                item.get("duration"),
                item.get("geometry"),
            )
        )
    return routes


def _parse_ors_routes(body: dict[str, Any]) -> list[dict[str, Any]]:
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
        summary = properties.get("summary") if isinstance(properties, dict) else None
        routes.append(
            _validated_route(
                summary.get("distance") if isinstance(summary, dict) else None,
                summary.get("duration") if isinstance(summary, dict) else None,
                feature.get("geometry"),
            )
        )
    return routes


def _validated_route(distance: Any, duration: Any, geometry: Any) -> dict[str, Any]:
    if (
        not isinstance(geometry, dict)
        or geometry.get("type") != "LineString"
        or not isinstance(geometry.get("coordinates"), list)
        or len(geometry["coordinates"]) < 2
        or isinstance(distance, bool)
        or isinstance(duration, bool)
        or not isinstance(distance, (int, float))
        or not isinstance(duration, (int, float))
        or not math.isfinite(distance)
        or not math.isfinite(duration)
        or distance < 0
        or duration < 0
    ):
        raise RouteProviderResponseError("Route provider returned an invalid route feature")
    return {
        "distance": distance,
        "duration": duration,
        "geometry": geometry,
    }


def _public_route(route: dict[str, Any], index: int) -> dict[str, Any]:
    return {
        "route_id": f"route-{index}",
        "distance": route["distance"],
        "duration": route["duration"],
        "geometry": route["geometry"],
    }
