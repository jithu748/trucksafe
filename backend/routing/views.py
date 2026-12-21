from django.core.exceptions import ImproperlyConfigured
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .serializers import RouteRequestSerializer, RouteResultSerializer
from .services.route_service import (
    RouteProviderResponseError,
    RouteProviderUnavailable,
    generate_routes,
)


@api_view(["GET"])
def health(request):
    return Response({"status": "ok"})


@api_view(["POST"])
def routes(request):
    serializer = RouteRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {"error": {"code": "invalid_request", "details": serializer.errors}},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        result = generate_routes(
            serializer.validated_data["origin"], serializer.validated_data["destination"]
        )
    except ImproperlyConfigured:
        return Response(
            {"error": {"code": "route_service_not_configured", "message": "Routing service is not configured."}},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    except RouteProviderUnavailable:
        return Response(
            {"error": {"code": "route_provider_unavailable", "message": "Routing service is temporarily unavailable."}},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    except RouteProviderResponseError:
        return Response(
            {"error": {"code": "invalid_route_provider_response", "message": "Routing service returned an invalid response."}},
            status=status.HTTP_502_BAD_GATEWAY,
        )
    return Response({"routes": RouteResultSerializer(result, many=True).data})
