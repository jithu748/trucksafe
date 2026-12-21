"""Batched, cached Open-Meteo forecasts normalized to mph and inches/hour."""

import math

import requests
from django.core.cache import cache

URL = "https://api.open-meteo.com/v1/forecast"
FIELDS = ("wind_speed_10m", "rain", "showers", "snowfall")
TIMEOUT = (3.05, 10)
CACHE_SECONDS = 1800
BATCH = 50
WIND_TO_MPH = {"km/h": 0.621371192, "m/s": 2.236936292, "mp/h": 1.0, "mph": 1.0, "kn": 1.150779448}
DEPTH_TO_IN = {"mm": 1 / 25.4, "cm": 1 / 2.54, "inch": 1.0}


class WeatherError(Exception):
    """The weather provider failed or returned data that cannot be trusted."""
    status_code = 502


class WeatherTimeout(WeatherError):
    status_code = 504


def convert(value, unit, table):
    if unit not in table:
        raise WeatherError(f"Unexpected weather unit: {unit!r}")
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise WeatherError("Weather value is not a finite number.")
    return round(value * table[unit], 4)


def location_key(coordinates):
    lon, lat = coordinates
    return round(lat, 2), round(lon, 2)


def normalize(payload):
    """Return hourly values keyed by UTC Unix hour, preserving unavailable values."""
    try:
        hourly, units = payload["hourly"], payload["hourly_units"]
        times = hourly["time"]
        columns = [hourly[name] for name in FIELDS]
        if not isinstance(times, list) or any(not isinstance(c, list) for c in columns):
            raise WeatherError("Weather hourly data is not a list.")
        if any(len(column) != len(times) for column in columns):
            raise WeatherError("Weather arrays have mismatched lengths.")
        series = {}
        for stamp, wind, rain, showers, snow in zip(times, *columns):
            stamp = int(stamp)
            rain_in = convert(rain, units["rain"], DEPTH_TO_IN)
            showers_in = convert(showers, units["showers"], DEPTH_TO_IN)
            liquid = None if rain_in is None or showers_in is None else round(rain_in + showers_in, 4)
            series[stamp] = {
                "wind_mph": convert(wind, units["wind_speed_10m"], WIND_TO_MPH),
                "rain_in_hr": liquid,
                "snow_in_hr": convert(snow, units["snowfall"], DEPTH_TO_IN),
            }
        return series
    except WeatherError:
        raise
    except (KeyError, TypeError, ValueError, OverflowError) as exc:
        raise WeatherError("Malformed weather response.") from exc


def fetch_batch(keys):
    """Fetch up to 50 locations; Open-Meteo returns an object for one or a list for many."""
    params = {
        "latitude": ",".join(str(k[0]) for k in keys),
        "longitude": ",".join(str(k[1]) for k in keys),
        "hourly": ",".join(FIELDS),
        "timeformat": "unixtime",
        "timezone": "UTC",
        "forecast_days": 16,
    }
    try:
        response = requests.get(URL, params=params, timeout=TIMEOUT)
        response.raise_for_status()
        data = response.json()
    except requests.Timeout as exc:
        raise WeatherTimeout("Weather service timed out.") from exc
    except (requests.RequestException, ValueError) as exc:
        raise WeatherError("Weather service request failed.") from exc
    items = data if isinstance(data, list) else [data]
    if len(items) != len(keys):
        raise WeatherError("Weather response location count mismatch.")
    return [normalize(item) for item in items]


def get_forecasts(coordinate_list):
    """Return {rounded location key: hourly series}, batching uncached places."""
    result, missing = {}, []
    for key in dict.fromkeys(location_key(c) for c in coordinate_list):
        cache_key = f"om:{key[0]}:{key[1]}"
        cached = cache.get(cache_key)
        if cached is None:
            missing.append(key)
        else:
            result[key] = cached
    for start in range(0, len(missing), BATCH):
        keys = missing[start:start + BATCH]
        for key, series in zip(keys, fetch_batch(keys)):
            cache.set(f"om:{key[0]}:{key[1]}", series, CACHE_SECONDS)
            result[key] = series
    return result


def weather_at(series, eta):
    """Wind uses nearest hour; precipitation uses the hour ending after arrival."""
    stamp = eta.timestamp()
    wind_hour = math.floor((stamp + 1800) / 3600) * 3600
    precip_hour = math.ceil(stamp / 3600) * 3600
    wind, precip = series.get(wind_hour, {}), series.get(precip_hour, {})
    return {
        "wind_forecast_time": wind_hour,
        "precip_forecast_time": precip_hour,
        "wind_mph": wind.get("wind_mph"),
        "rain_in_hr": precip.get("rain_in_hr"),
        "snow_in_hr": precip.get("snow_in_hr"),
    }
