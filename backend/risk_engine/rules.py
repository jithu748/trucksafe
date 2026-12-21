"""Truck weather thresholds and load-based wind rules."""

LEVELS = ("Low", "Moderate", "High", "Severe", "No Travel")
LOW, MODERATE, HIGH, SEVERE, NO_TRAVEL = range(5)


def wind_level(mph):
    return sum(mph >= bound for bound in (25, 35, 45, 55))


def rain_level(rate):
    return sum(rate >= bound for bound in (0.10, 0.25, 0.50)) + (rate > 1.00)


def snow_level(rate):
    return sum(rate >= bound for bound in (0.5, 1.0, 2.0)) + (rate > 3.0)


def classify(wind_mph, rain_in_hr, snow_in_hr, load_lb):
    """Return (level index or None, reasons); missing observations remain Unknown."""
    found = []
    if wind_mph is not None:
        level = wind_level(wind_mph)
        if 45 <= wind_mph < 55 and load_lb > 30000:
            level = NO_TRAVEL
        elif 35 <= wind_mph < 45 and load_lb > 40000:
            level = SEVERE
        found.append(("wind", level))
    if rain_in_hr is not None:
        found.append(("rain", rain_level(rain_in_hr)))
    if snow_in_hr is not None:
        found.append(("snow", snow_level(snow_in_hr)))

    worst = max((level for _, level in found), default=None)
    if len(found) < 3 and worst != NO_TRAVEL:
        return None, ["forecast_unavailable"]
    return worst, [name for name, level in found if level == worst and level > LOW]
