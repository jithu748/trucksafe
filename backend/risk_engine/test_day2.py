from datetime import datetime, timedelta, timezone
from unittest.mock import Mock, patch

import requests
from django.core.cache import cache
from django.test import SimpleTestCase

from . import analysis, geo, rules, weather

START = datetime(2027, 1, 1, 12, tzinfo=timezone.utc)
LINE = [[-90.0, 35.0], [-90.0, 36.0]]


def payload(wind=10, rain=0, snow=0, hours=48):
    first = int(START.timestamp())
    return {
        "hourly_units": {"wind_speed_10m": "mp/h", "rain": "inch", "showers": "inch", "snowfall": "inch"},
        "hourly": {
            "time": [first + 3600 * i for i in range(hours)],
            "wind_speed_10m": [wind] * hours,
            "rain": [rain] * hours,
            "showers": [0] * hours,
            "snowfall": [snow] * hours,
        },
    }


def reply(**kwargs):
    def get(_url, params, timeout):
        count = len(params["latitude"].split(","))
        return Mock(json=Mock(return_value=[payload(**kwargs) for _ in range(count)]))
    return get


def body(**extra):
    route = {"route_id": 1, "duration": 3600,
             "geometry": {"type": "LineString", "coordinates": LINE}}
    return {"departure_time": "2027-01-01T12:00:00Z", "load_lb": 20000,
            "routes": [route], **extra}


class RuleTests(SimpleTestCase):
    def test_shared_threshold_boundaries_take_higher_level(self):
        cases = [
            (rules.wind_level, [(24.99, 0), (25, 1), (34.99, 1), (35, 2), (45, 3), (55, 4)]),
            (rules.rain_level, [(.0999, 0), (.1, 1), (.25, 2), (.5, 3), (1.0, 3), (1.01, 4)]),
            (rules.snow_level, [(.49, 0), (.5, 1), (1, 2), (2, 3), (3.0, 3), (3.01, 4)]),
        ]
        for function, values in cases:
            for value, expected in values:
                with self.subTest(function=function.__name__, value=value):
                    self.assertEqual(function(value), expected)

    def test_load_rules_and_strict_load_boundaries(self):
        for wind, load, expected in [(45, 30000, 3), (45, 30001, 4), (35, 40000, 2),
                                     (35, 40001, 3), (55, 0, 4)]:
            with self.subTest(wind=wind, load=load):
                self.assertEqual(rules.classify(wind, 0, 0, load)[0], expected)

    def test_heavy_load_wind_thresholds_immediately_below_and_at_boundaries(self):
        # The > 40,000 lb rule is intentionally strict in the existing contract.
        cases = [
            (29_999.999, 45, rules.SEVERE), (30_000, 45, rules.SEVERE),
            (30_000.001, 45, rules.NO_TRAVEL),
            (20_000, 44.999, rules.HIGH), (20_000, 45, rules.SEVERE),
            (20_000, 54.999, rules.SEVERE), (20_000, 55, rules.NO_TRAVEL),
            (35_000, 44.999, rules.HIGH), (35_000, 45, rules.NO_TRAVEL),
            (35_000, 54.999, rules.NO_TRAVEL), (35_000, 55, rules.NO_TRAVEL),
            (40_000, 34.999, rules.MODERATE), (40_000, 35, rules.HIGH),
            (40_000, 44.999, rules.HIGH), (40_000, 45, rules.NO_TRAVEL),
            (40_000, 54.999, rules.NO_TRAVEL), (40_000, 55, rules.NO_TRAVEL),
            (39_999.999, 35, rules.HIGH), (40_000.001, 34.999, rules.MODERATE), (40_000.001, 35, rules.SEVERE),
            (40_000.001, 44.999, rules.SEVERE), (40_000.001, 45, rules.NO_TRAVEL),
        ]
        for load, wind, expected in cases:
            with self.subTest(load=load, wind=wind):
                self.assertEqual(rules.classify(wind, 0, 0, load)[0], expected)

    def test_missing_data_is_unknown_unless_no_travel_is_proven(self):
        self.assertIsNone(rules.classify(10, None, 0, 0)[0])
        self.assertEqual(rules.classify(60, None, None, 0)[0], rules.NO_TRAVEL)


class GeoWeatherTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def test_checkpoints_interpolate_coordinates_and_eta(self):
        points = geo.make_checkpoints(LINE, 25, START, 3600)
        total = points[-1]["mile"]
        self.assertEqual([round(p["mile"]) for p in points], [0, 25, 50, 69])
        self.assertAlmostEqual(points[1]["coordinates"][1], 35 + 25 / total, places=5)
        self.assertEqual(points[-1]["eta"], START + timedelta(hours=1))
        self.assertAlmostEqual((points[1]["eta"] - START).total_seconds(), 3600 * 25 / total, places=3)

    def test_offset_aware_departure_is_preserved_as_an_absolute_utc_instant(self):
        from datetime import timedelta, timezone as dt_timezone

        departure = datetime(2026, 12, 22, 0, 31, tzinfo=dt_timezone(timedelta(hours=5, minutes=30)))
        points = geo.make_checkpoints(LINE, 100, departure, 3600)
        self.assertEqual(points[0]["eta"].astimezone(timezone.utc).isoformat(), "2026-12-21T19:01:00+00:00")
        self.assertEqual(points[-1]["eta"].astimezone(timezone.utc).isoformat(), "2026-12-21T20:01:00+00:00")

    def test_interval_near_destination_is_not_duplicated(self):
        total = geo.haversine_miles(*LINE)
        points = geo.make_checkpoints(LINE, total - .1, START, 60)
        self.assertEqual(len(points), 2)

    def test_zero_length_route_rejected(self):
        with self.assertRaises(ValueError):
            geo.make_checkpoints([LINE[0], LINE[0]], 10, START, 60)

    def test_duplicate_vertices_do_not_break_interpolation(self):
        points = geo.make_checkpoints([LINE[0], LINE[0], LINE[1]], 25, START, 60)
        self.assertEqual(points[0]["coordinates"], LINE[0])

    def test_unit_conversion_and_unknown_units(self):
        self.assertAlmostEqual(weather.convert(100, "km/h", weather.WIND_TO_MPH), 62.1371)
        self.assertEqual(weather.convert(25.4, "mm", weather.DEPTH_TO_IN), 1)
        self.assertEqual(weather.convert(2.54, "cm", weather.DEPTH_TO_IN), 1)
        with self.assertRaises(weather.WeatherError):
            weather.convert(1, "ft", weather.DEPTH_TO_IN)

    def test_hour_selection_and_missing_forecast(self):
        series = weather.normalize(payload(hours=2))
        found = weather.weather_at(series, START + timedelta(minutes=20))
        self.assertEqual(found["precip_forecast_time"] - found["wind_forecast_time"], 3600)
        self.assertIsNone(weather.weather_at(series, START + timedelta(days=30))["wind_mph"])

    def test_malformed_provider_payload_and_location_count_are_rejected(self):
        with self.assertRaises(weather.WeatherError):
            weather.normalize({"error": True})
        with patch.object(weather.requests, "get", return_value=Mock(json=Mock(return_value=[]))):
            with self.assertRaises(weather.WeatherError):
                weather.fetch_batch([(35, -90)])

    def test_provider_failures_and_timeout(self):
        for effect, error in [(requests.Timeout(), weather.WeatherTimeout),
                              (requests.ConnectionError(), weather.WeatherError)]:
            with patch.object(weather.requests, "get", side_effect=effect):
                with self.assertRaises(error):
                    weather.fetch_batch([(35, -90)])

    def test_cache_prevents_repeat_fetch(self):
        with patch.object(weather.requests, "get", side_effect=reply()) as get:
            weather.get_forecasts(LINE)
            weather.get_forecasts(LINE)
        self.assertEqual(get.call_count, 1)

    def test_open_meteo_requests_utc_unix_timestamps(self):
        with patch.object(weather.requests, "get", side_effect=reply()) as get:
            weather.fetch_batch([(35, -90)])
        params = get.call_args.kwargs["params"]
        self.assertEqual(params["timezone"], "UTC")
        self.assertEqual(params["timeformat"], "unixtime")


def candidate(route_id, severe=0, high=0, average=1, duration=100, status="eligible"):
    return {"route_id": route_id, "duration_seconds": duration, "summary": {
        "status": status, "average_risk": average, "miles_by_level": {"Severe": severe, "High": high}}}


class RankingTests(SimpleTestCase):
    def test_recommendation_priority_order(self):
        pairs = [(candidate("a", severe=1), candidate("b", high=99)),
                 (candidate("a", high=2), candidate("b", high=1, average=3)),
                 (candidate("a", average=2), candidate("b", duration=999)),
                 (candidate("a", duration=200), candidate("b"))]
        for a, b in pairs:
            self.assertEqual(analysis.recommend([a, b])["route_id"], "b")

    def test_unsafe_incomplete_and_empty_recommendations(self):
        unsafe = candidate(1, status="unsafe")
        self.assertEqual(analysis.recommend([unsafe])["status"], "all_routes_unsafe")
        partial = candidate(2, status="incomplete")
        self.assertEqual(analysis.recommend([unsafe, partial])["status"], "insufficient_data")

    def test_distance_weighting_assigns_half_adjacent_segments(self):
        points = [{"mile": m, "level": level} for m, level in [(0, 0), (10, 3), (14, 0)]]
        self.assertEqual(analysis.summarize(points)["miles_by_level"]["Severe"], 7)


class ApiTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def post(self, url="/api/risk/analyze/", **extra):
        return self.client.post(url, body(**extra), content_type="application/json")

    def test_analysis_success_and_unsafe_route(self):
        with patch.object(weather.requests, "get", side_effect=reply()):
            self.assertEqual(self.post().json()["recommendation"]["route_id"], 1)
        cache.clear()
        with patch.object(weather.requests, "get", side_effect=reply(wind=60)):
            self.assertEqual(self.post().json()["recommendation"]["status"], "all_routes_unsafe")

    def test_offset_aware_departure_is_normalized_to_utc_for_checkpoint_etas(self):
        data = body(departure_time="2026-12-22T00:31:00+05:30")
        with patch.object(weather.requests, "get", side_effect=reply()):
            response = self.client.post("/api/risk/analyze/", data, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        checkpoints = response.json()["routes"][0]["checkpoints"]
        self.assertEqual(checkpoints[0]["eta"], "2026-12-21T19:01:00Z")
        self.assertEqual(checkpoints[-1]["eta"], "2026-12-21T20:01:00Z")

    def test_single_route_weather_endpoint(self):
        with patch.object(weather.requests, "get", side_effect=reply()):
            data = body()
            data["route"] = data.pop("routes")[0]
            response = self.client.post("/api/risk/weather/", data, content_type="application/json")
        self.assertEqual(response.json()["checkpoints"][0]["risk_level"], "Low")

    def test_invalid_input_timeout_and_geometry_errors(self):
        self.assertEqual(self.post(interval_miles=11).status_code, 400)
        with patch.object(weather.requests, "get", side_effect=requests.Timeout()):
            self.assertEqual(self.post().status_code, 504)
        data = body()
        data["routes"][0]["geometry"]["coordinates"] = [LINE[0], LINE[0]]
        with patch.object(weather.requests, "get", side_effect=AssertionError("must not fetch")):
            response = self.client.post("/api/risk/analyze/", data, content_type="application/json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"]["code"], "invalid_geometry")

    def test_duplicate_route_ids_and_bad_geojson_are_rejected(self):
        data = body()
        data["routes"].append(dict(data["routes"][0]))
        self.assertEqual(self.client.post("/api/risk/analyze/", data, content_type="application/json").status_code, 400)
        data = body()
        data["routes"][0]["geometry"]["type"] = "Polygon"
        self.assertEqual(self.client.post("/api/risk/analyze/", data, content_type="application/json").status_code, 400)
