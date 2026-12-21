from rest_framework import serializers


class CoordinateField(serializers.ListField):
    """A longitude/latitude pair in GeoJSON order."""

    def __init__(self, **kwargs):
        super().__init__(
            child=serializers.FloatField(), min_length=2, max_length=2, **kwargs
        )

    def to_internal_value(self, data):
        point = super().to_internal_value(data)
        # ListField applies min_length/max_length validators after this method
        # returns, so check the pair size before unpacking it here.
        if len(point) != 2:
            raise serializers.ValidationError("A coordinate must contain exactly [longitude, latitude].")
        longitude, latitude = point
        if not -180 <= longitude <= 180:
            raise serializers.ValidationError("Longitude must be between -180 and 180.")
        if not -90 <= latitude <= 90:
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return point


class RouteRequestSerializer(serializers.Serializer):
    origin = CoordinateField()
    destination = CoordinateField()


class RouteResultSerializer(serializers.Serializer):
    route_id = serializers.CharField()
    distance = serializers.FloatField()
    duration = serializers.FloatField()
    geometry = serializers.JSONField()
