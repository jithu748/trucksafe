from django.urls import path

from .api_views import RouteAnalysisView, WeatherCheckpointsView

urlpatterns = [
    path("weather/", WeatherCheckpointsView.as_view(), name="risk-weather"),
    path("analyze/", RouteAnalysisView.as_view(), name="risk-analyze"),
]
