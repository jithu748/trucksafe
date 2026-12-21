"""Request validation for the route risk endpoints."""

import math
from datetime import timezone

from rest_framework import serializers

# routing.services.route_service returns the ORS summary duration unchanged, in seconds.
DURATION_UNIT_SECONDS = 1


class RouteInput(serializers.Serializer):
    route_id = serializers.JSONField()
    duration = serializers.FloatField(min_value=1, max_value=14 * 86400)
    geometry = serializers.JSONField()

    def validate_duration(self, value):
        if not math.isfinite(value):
            raise serializers.ValidationError("Duration must be a finite number of seconds.")
        return value

    def validate(self, data):
        geometry = data["geometry"]
        if isinstance(geometry, dict):
            if geometry.get("type") != "LineString":
                raise serializers.ValidationError({"geometry": "GeoJSON geometry must be a LineString."})
            coords = geometry.get("coordinates")
        else:
            coords = geometry
        if not isinstance(coords, list) or not 2 <= len(coords) <= 50000:
            raise serializers.ValidationError({"geometry": "Geometry needs 2 to 50000 coordinates."})
        normalized = []
        for point in coords:
            if (
                not isinstance(point, (list, tuple)) or len(point) < 2
                or any(type(value) not in (int, float) or not math.isfinite(value) for value in point[:2])
                or not -180 <= point[0] <= 180 or not -90 <= point[1] <= 90
            ):
                raise serializers.ValidationError({"geometry": "Coordinates must be finite [longitude, latitude] pairs."})
            normalized.append([float(point[0]), float(point[1])])
        return {
            "route_id": data["route_id"],
            "coordinates": normalized,
            "duration_seconds": data["duration"] * DURATION_UNIT_SECONDS,
        }


class TripInput(serializers.Serializer):
    departure_time = serializers.DateTimeField(default_timezone=timezone.utc)
    load_lb = serializers.FloatField(min_value=0, max_value=200000)
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate_load_lb(self, value):
        if not math.isfinite(value):
            raise serializers.ValidationError("Load must be a finite number.")
        return value


class WeatherRequest(TripInput):
    route = RouteInput()


class AnalyzeRequest(TripInput):
    routes = RouteInput(many=True, allow_empty=False, max_length=3)

    def validate_routes(self, routes):
        ids = [str(route["route_id"]) for route in routes]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("route_id values must be unique within the request.")
        return routes
