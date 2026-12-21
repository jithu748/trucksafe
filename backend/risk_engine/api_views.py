"""HTTP views for weather checkpoints and route risk analysis."""

from rest_framework.response import Response
from rest_framework.views import APIView

from . import analysis, weather
from .api_serializers import AnalyzeRequest, WeatherRequest


class RiskView(APIView):
    serializer_class = None

    def post(self, request):
        serializer = self.serializer_class(data=request.data)
        if not serializer.is_valid():
            return Response({"error": {"code": "invalid_request", "details": serializer.errors}}, status=400)
        data = serializer.validated_data
        routes = data["routes"] if "routes" in data else [data["route"]]
        try:
            results = analysis.analyze(routes, data["departure_time"], data["load_lb"], data["interval_miles"])
        except ValueError as exc:
            return Response({"error": {"code": "invalid_geometry", "details": str(exc)}}, status=400)
        except weather.WeatherError as exc:
            return Response({"error": {"code": "weather_unavailable", "details": str(exc)}}, status=exc.status_code)
        return Response(self.build(results))


class WeatherCheckpointsView(RiskView):
    serializer_class = WeatherRequest

    def build(self, results):
        return results[0]


class RouteAnalysisView(RiskView):
    serializer_class = AnalyzeRequest

    def build(self, results):
        return {"recommendation": analysis.recommend(results), "routes": results}
