"""Weather analysis orchestration, mile-weighted summaries, and recommendations."""

from datetime import datetime, timezone

from . import geo, rules, weather


def iso(value):
    if isinstance(value, (int, float)):
        value = datetime.fromtimestamp(value, timezone.utc)
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def summarize(checkpoints):
    """Assign each checkpoint half of adjacent route segments and aggregate risk miles."""
    miles = [c["mile"] for c in checkpoints]
    mids = [miles[0]] + [(a + b) / 2 for a, b in zip(miles, miles[1:])] + [miles[-1]]
    by_level = {name: 0.0 for name in (*rules.LEVELS, "Unknown")}
    weighted, known, levels = 0.0, 0.0, []
    for i, checkpoint in enumerate(checkpoints):
        owned = mids[i + 1] - mids[i]
        level = checkpoint["level"]
        checkpoint["affected_miles"] = round(owned, 2)
        if level is None:
            by_level["Unknown"] += owned
            continue
        levels.append(level)
        by_level[rules.LEVELS[level]] += owned
        weighted += (level + 1) * owned
        known += owned

    unknown = any(c["level"] is None for c in checkpoints)
    status = "unsafe" if rules.NO_TRAVEL in levels else ("incomplete" if unknown else "eligible")
    return {
        "status": status,
        "total_miles": round(miles[-1], 2),
        "miles_by_level": {k: round(v, 2) for k, v in by_level.items()},
        "average_risk": round(weighted / known, 3) if known else None,
        "max_level": rules.LEVELS[max(levels)] if levels else None,
    }


def recommend(routes):
    eligible = [r for r in routes if r["summary"]["status"] == "eligible"]
    if eligible:
        best = min(eligible, key=lambda r: (
            round(r["summary"]["miles_by_level"]["Severe"], 1),
            round(r["summary"]["miles_by_level"]["High"], 1),
            r["summary"]["average_risk"],
            r["duration_seconds"],
        ))
        warning = "Some routes lack forecast data and were not ranked." if any(
            r["summary"]["status"] == "incomplete" for r in routes
        ) else None
        return {"status": "recommended", "route_id": best["route_id"], "message": warning}
    if all(r["summary"]["status"] == "unsafe" for r in routes):
        return {"status": "all_routes_unsafe", "route_id": None,
                "message": "All routes contain No Travel conditions. Do not dispatch."}
    return {"status": "insufficient_data", "route_id": None,
            "message": "No route can be verified as eligible with the available forecast."}


def analyze(routes, departure, load_lb, interval_mi):
    plans = [
        (route, geo.make_checkpoints(route["coordinates"], interval_mi,
                                     departure, route["duration_seconds"]))
        for route in routes
    ]
    forecasts = weather.get_forecasts(
        [c["coordinates"] for _, checkpoints in plans for c in checkpoints]
    )
    results = []
    for route, checkpoints in plans:
        for checkpoint in checkpoints:
            point_weather = weather.weather_at(
                forecasts[weather.location_key(checkpoint["coordinates"])], checkpoint["eta"]
            )
            checkpoint["level"], checkpoint["reasons"] = rules.classify(
                point_weather["wind_mph"], point_weather["rain_in_hr"],
                point_weather["snow_in_hr"], load_lb,
            )
            for name in ("wind_forecast_time", "precip_forecast_time"):
                point_weather[name] = iso(point_weather[name])
            checkpoint["weather"] = point_weather
        summary = summarize(checkpoints)
        for checkpoint in checkpoints:
            level = checkpoint.pop("level")
            checkpoint["risk_level"] = "Unknown" if level is None else rules.LEVELS[level]
            checkpoint["eta"] = iso(checkpoint["eta"])
            checkpoint["mile"] = round(checkpoint["mile"], 2)
        results.append({
            "route_id": route["route_id"],
            "duration_seconds": route["duration_seconds"],
            "geometry": {"type": "LineString", "coordinates": route["coordinates"]},
            "summary": summary,
            "checkpoints": checkpoints,
        })
    return results
