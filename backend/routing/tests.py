from unittest.mock import Mock, patch

import requests
from django.core.exceptions import ImproperlyConfigured
from django.test import TestCase
from rest_framework.test import APIClient

from .services.route_service import (
    DEFAULT_VALHALLA_ROUTE_URL,
    ORS_DIRECTIONS_URL,
    RouteProviderResponseError,
    RouteProviderUnavailable,
    generate_routes,
)


def route_feature(distance=1200, duration=300):
    return {
        "type": "Feature",
        "properties": {"summary": {"distance": distance, "duration": duration}},
        "geometry": {"type": "LineString", "coordinates": [[-122.4, 37.7], [-122.3, 37.8]]},
    }


def valhalla_route(distance=36171.3, duration=1785.2):
    return {
        "distance": distance,
        "duration": duration,
        "geometry": {"type": "LineString", "coordinates": [[-97.0403, 32.8998], [-96.797, 32.7767]]},
    }


class ValhallaRouteServiceTests(TestCase):
    @patch.dict("os.environ", {}, clear=True)
    @patch("routing.services.route_service.requests.post")
    def test_defaults_to_valhalla_truck_routing_and_returns_routes(self, post):
        response = Mock()
        response.json.return_value = {
            "code": "Ok",
            "routes": [valhalla_route(), valhalla_route(34410.0, 1734.0)],
        }
        post.return_value = response

        result = generate_routes([-97.0403, 32.8998], [-96.797, 32.7767])

        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["route_id"], "route-1")
        self.assertEqual(result[1]["distance"], 34410.0)
        self.assertEqual(result[0]["geometry"]["type"], "LineString")
        post.assert_called_once()
        args, kwargs = post.call_args
        self.assertEqual(args[0], DEFAULT_VALHALLA_ROUTE_URL)
        self.assertEqual(kwargs["json"], {
            "locations": [{"lon": -97.0403, "lat": 32.8998}, {"lon": -96.797, "lat": 32.7767}],
            "costing": "truck",
            "alternates": 2,
            "format": "osrm",
            "shape_format": "geojson",
        })
        self.assertEqual(kwargs["timeout"], 15)

    @patch.dict("os.environ", {"VALHALLA_ROUTE_URL": "https://routing.example/route"}, clear=True)
    @patch("routing.services.route_service.requests.post")
    def test_caps_valhalla_response_at_three_routes_and_uses_env_url(self, post):
        response = Mock()
        response.json.return_value = {
            "code": "Ok",
            "routes": [valhalla_route() for _ in range(5)],
        }
        post.return_value = response

        result = generate_routes([0, 0], [1, 1])

        self.assertEqual(len(result), 3)
        self.assertEqual(post.call_args.args[0], "https://routing.example/route")

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "unknown"}, clear=True)
    def test_invalid_provider_raises_improperly_configured(self):
        with self.assertRaises(ImproperlyConfigured):
            generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "valhalla"}, clear=True)
    @patch("routing.services.route_service.requests.post", side_effect=requests.Timeout)
    def test_valhalla_timeout_is_provider_unavailable(self, _post):
        with self.assertRaises(RouteProviderUnavailable):
            generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "valhalla"}, clear=True)
    @patch("routing.services.route_service.requests.post")
    def test_valhalla_http_error_is_provider_unavailable(self, post):
        response = Mock()
        response.raise_for_status.side_effect = requests.HTTPError("upstream error")
        post.return_value = response
        with self.assertRaises(RouteProviderUnavailable):
            generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "valhalla"}, clear=True)
    @patch("routing.services.route_service.requests.post")
    def test_valhalla_non_ok_or_invalid_payload_is_rejected(self, post):
        for payload in (
            {"code": "NoRoute", "routes": []},
            {"code": "Ok", "routes": []},
            {"code": "Ok", "routes": [{}]},
            {"code": "Ok", "routes": [{"distance": -1, "duration": 10, "geometry": valhalla_route()["geometry"]}]},
        ):
            with self.subTest(payload=payload):
                response = Mock()
                response.json.return_value = payload
                post.return_value = response
                with self.assertRaises(RouteProviderResponseError):
                    generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "valhalla"}, clear=True)
    @patch("routing.services.route_service.requests.post")
    def test_valhalla_invalid_json_is_rejected(self, post):
        response = Mock()
        response.json.side_effect = ValueError("not JSON")
        post.return_value = response
        with self.assertRaises(RouteProviderResponseError):
            generate_routes([0, 0], [1, 1])


class RouteServiceTests(TestCase):
    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice", "OPENROUTESERVICE_API_KEY": "test-key"})
    @patch("routing.services.route_service.requests.post")
    def test_posts_geojson_request_and_returns_routes(self, post):
        primary = Mock()
        primary.json.return_value = {"features": [route_feature()]}
        alternatives = Mock()
        alternatives.json.return_value = {"features": [route_feature(), route_feature(1300, 320)]}
        post.side_effect = [primary, alternatives]
        result = generate_routes([-122.4, 37.7], [-122.3, 37.8])
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["route_id"], "route-1")
        self.assertEqual(result[1]["distance"], 1300)
        self.assertEqual(result[0]["geometry"]["type"], "LineString")
        self.assertEqual(post.call_count, 2)
        args, kwargs = post.call_args_list[0]
        self.assertEqual(
            ORS_DIRECTIONS_URL,
            "https://api.heigit.org/openrouteservice/v2/directions/driving-hgv/geojson",
        )
        self.assertEqual(args[0], ORS_DIRECTIONS_URL)
        self.assertEqual(kwargs["json"]["coordinates"], [[-122.4, 37.7], [-122.3, 37.8]])
        self.assertNotIn("alternative_routes", kwargs["json"])
        _, alternative_kwargs = post.call_args_list[1]
        self.assertEqual(alternative_kwargs["json"]["alternative_routes"]["target_count"], 3)
        self.assertEqual(alternative_kwargs["headers"]["Authorization"], "test-key")
        self.assertEqual(alternative_kwargs["timeout"], 15)

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice", "OPENROUTESERVICE_API_KEY": "test-key"})
    @patch("routing.services.route_service.requests.post")
    def test_caps_response_at_three_routes(self, post):
        primary = Mock()
        primary.json.return_value = {"features": [route_feature()]}
        alternatives = Mock()
        alternatives.json.return_value = {"features": [route_feature() for _ in range(4)]}
        post.side_effect = [primary, alternatives]
        self.assertEqual(len(generate_routes([0, 0], [1, 1])), 3)

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice", "OPENROUTESERVICE_API_KEY": "test-key"})
    @patch("routing.services.route_service.requests.post")
    def test_long_route_skips_alternative_request(self, post):
        response = Mock()
        response.json.return_value = {"features": [route_feature(distance=100001)]}
        post.return_value = response

        result = generate_routes([-122.4, 37.7], [-120.0, 38.0])

        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["distance"], 100001)
        self.assertEqual(post.call_count, 1)
        self.assertNotIn("alternative_routes", post.call_args.kwargs["json"])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice"}, clear=True)
    def test_missing_key_fails_as_configuration_error(self):
        with self.assertRaises(ImproperlyConfigured):
            generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice", "OPENROUTESERVICE_API_KEY": "test-key"})
    @patch("routing.services.route_service.requests.post", side_effect=requests.Timeout)
    def test_timeout_is_provider_unavailable(self, _post):
        with self.assertRaises(RouteProviderUnavailable):
            generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice", "OPENROUTESERVICE_API_KEY": "test-key"})
    @patch("routing.services.route_service.requests.post")
    def test_http_error_is_provider_unavailable(self, post):
        response = Mock()
        response.raise_for_status.side_effect = requests.HTTPError("provider error")
        post.return_value = response
        with self.assertRaises(RouteProviderUnavailable):
            generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice", "OPENROUTESERVICE_API_KEY": "test-key"})
    @patch("routing.services.route_service.requests.post")
    def test_invalid_provider_payload_is_rejected(self, post):
        response = Mock()
        response.json.return_value = {"features": [{}]}
        post.return_value = response
        with self.assertRaises(RouteProviderResponseError):
            generate_routes([0, 0], [1, 1])

    @patch.dict("os.environ", {"ROUTING_PROVIDER": "openrouteservice", "OPENROUTESERVICE_API_KEY": "test-key"})
    @patch("routing.services.route_service.requests.post")
    def test_invalid_json_is_rejected(self, post):
        response = Mock()
        response.json.side_effect = ValueError("not JSON")
        post.return_value = response
        with self.assertRaises(RouteProviderResponseError):
            generate_routes([0, 0], [1, 1])


class RoutingApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_health_endpoint(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_invalid_coordinates_return_400(self):
        response = self.client.post("/api/routes/", {
            "origin": [181, 0], "destination": [-122.3, 37.8]
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["error"]["code"], "invalid_request")

    def test_coordinate_field_rejects_wrong_lengths_and_accepts_valid_pair(self):
        for origin in ([], [1], [1, 2, 3]):
            with self.subTest(origin=origin):
                response = self.client.post(
                    "/api/routes/",
                    {"origin": origin, "destination": [-122.3, 37.8]},
                    format="json",
                )
                self.assertEqual(response.status_code, 400)

        with patch("routing.views.generate_routes", return_value=[]):
            response = self.client.post(
                "/api/routes/",
                {"origin": [-122.4, 37.7], "destination": [-122.3, 37.8]},
                format="json",
            )
        self.assertEqual(response.status_code, 200)

    @patch("routing.views.generate_routes", return_value=[{
        "route_id": "route-1", "distance": 1200, "duration": 300,
        "geometry": route_feature()["geometry"],
    }])
    def test_route_endpoint_returns_route_data(self, generate):
        response = self.client.post("/api/routes/", {
            "origin": [-122.4, 37.7], "destination": [-122.3, 37.8]
        }, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["routes"][0]["route_id"], "route-1")
        generate.assert_called_once_with([-122.4, 37.7], [-122.3, 37.8])

    @patch("routing.views.generate_routes", side_effect=RouteProviderUnavailable)
    def test_provider_failure_returns_structured_503(self, _generate):
        response = self.client.post("/api/routes/", {
            "origin": [-122.4, 37.7], "destination": [-122.3, 37.8]
        }, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["error"]["code"], "route_provider_unavailable")
