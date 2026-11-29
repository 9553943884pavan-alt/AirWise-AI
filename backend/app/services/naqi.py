"""Pure CPCB National Air Quality Index (NAQI, 2014) calculator."""

from dataclasses import dataclass

from app.schemas.air_quality import NAQICategory, PollutantCode, PollutantSubIndex

# CPCB NAQI (2014) breakpoints: (b_lo, b_hi, i_lo, i_hi)
# Units: ug/m3 for PM2.5, PM10, NO2, O3, SO2; mg/m3 for CO.
BreakpointRow = tuple[float, float, int, int]

BREAKPOINTS: dict[PollutantCode, list[BreakpointRow]] = {
    "pm10": [
        (0.0, 50.0, 0, 50),
        (50.0, 100.0, 50, 100),
        (100.0, 250.0, 100, 200),
        (250.0, 350.0, 200, 300),
        (350.0, 430.0, 300, 400),
        (430.0, 510.0, 400, 500),
    ],
    "pm2_5": [
        (0.0, 30.0, 0, 50),
        (30.0, 60.0, 50, 100),
        (60.0, 90.0, 100, 200),
        (90.0, 120.0, 200, 300),
        (120.0, 250.0, 300, 400),
        (250.0, 380.0, 400, 500),
    ],
    "no2": [
        (0.0, 40.0, 0, 50),
        (40.0, 80.0, 50, 100),
        (80.0, 180.0, 100, 200),
        (180.0, 280.0, 200, 300),
        (280.0, 400.0, 300, 400),
        (400.0, 520.0, 400, 500),
    ],
    "o3": [
        (0.0, 50.0, 0, 50),
        (50.0, 100.0, 50, 100),
        (100.0, 168.0, 100, 200),
        (168.0, 208.0, 200, 300),
        (208.0, 748.0, 300, 400),
        (748.0, 1000.0, 400, 500),
    ],
    "co": [
        (0.0, 1.0, 0, 50),
        (1.0, 2.0, 50, 100),
        (2.0, 10.0, 100, 200),
        (10.0, 17.0, 200, 300),
        (17.0, 34.0, 300, 400),
        (34.0, 51.0, 400, 500),
    ],
    "so2": [
        (0.0, 40.0, 0, 50),
        (40.0, 80.0, 50, 100),
        (80.0, 380.0, 100, 200),
        (380.0, 800.0, 200, 300),
        (800.0, 1600.0, 300, 400),
        (1600.0, 2400.0, 400, 500),
    ],
}

POLLUTANT_METADATA: dict[PollutantCode, tuple[str, str, str, float]] = {
    # code: (display_name, unit, averaging, cpcb_good_limit)
    "pm2_5": ("PM2.5", "µg/m³", "24h", 30.0),
    "pm10": ("PM10", "µg/m³", "24h", 50.0),
    "no2": ("NO₂", "µg/m³", "24h", 40.0),
    "o3": ("O₃", "µg/m³", "8h", 50.0),
    "co": ("CO", "mg/m³", "8h", 1.0),
    "so2": ("SO₂", "µg/m³", "24h", 40.0),
}

POLLUTANT_ORDER: tuple[PollutantCode, ...] = ("pm2_5", "pm10", "no2", "o3", "co", "so2")

METHOD_NOTE = "Computed from Copernicus CAMS modelled data; approximates CPCB NAQI (2014) method"


@dataclass(frozen=True, slots=True)
class NAQIResult:
    """Computed CPCB NAQI result."""

    value: int | None
    display_value: str
    category: NAQICategory
    dominant_pollutant: str | None
    sub_indices: list[PollutantSubIndex]
    method_note: str


def compute_sub_index(code: PollutantCode, concentration: float | None) -> int | None:
    """Compute CPCB sub-index for a single pollutant concentration."""
    if concentration is None or concentration < 0:
        return None

    rows = BREAKPOINTS[code]
    for b_lo, b_hi, i_lo, i_hi in rows:
        if concentration <= b_hi:
            raw = ((i_hi - i_lo) / (b_hi - b_lo)) * (concentration - b_lo) + i_lo
            return int(round(raw))

    # Above the 401-500 upper reference bound, extrapolate linearly at the severe slope
    b_lo, b_hi, i_lo, i_hi = rows[-1]
    raw = ((i_hi - i_lo) / (b_hi - b_lo)) * (concentration - b_lo) + i_lo
    return int(round(raw))


def classify_naqi(value: int | None) -> NAQICategory:
    """Map numeric NAQI value to CPCB NAQI category."""
    if value is None:
        return "Insufficient Data"
    if value <= 50:
        return "Good"
    if value <= 100:
        return "Satisfactory"
    if value <= 200:
        return "Moderately Polluted"
    if value <= 300:
        return "Poor"
    if value <= 400:
        return "Very Poor"
    return "Severe"


def co_ug_to_mg(co_ug_m3: float | None) -> float | None:
    """Convert CO concentration from µg/m³ (Open-Meteo) to mg/m³ (CPCB NAQI)."""
    if co_ug_m3 is None:
        return None
    return round(co_ug_m3 / 1000.0, 3)


def compute_naqi(concentrations: dict[PollutantCode, float | None]) -> NAQIResult:
    """Compute CPCB NAQI enforcing the >=3 pollutants (incl. PM2.5 or PM10) rule."""
    sub_indices: list[PollutantSubIndex] = []
    valid_scores: dict[PollutantCode, int] = {}

    for code in POLLUTANT_ORDER:
        conc = concentrations.get(code)
        _, unit, averaging, _ = POLLUTANT_METADATA[code]
        sub_val = compute_sub_index(code, conc)
        rounded_conc = round(conc, 2) if conc is not None and conc >= 0 else None
        sub_indices.append(
            PollutantSubIndex(
                code=code,
                sub_index=sub_val,
                concentration=rounded_conc,
                unit=unit,
                averaging="24h" if averaging == "24h" else "8h",
            )
        )
        if sub_val is not None:
            valid_scores[code] = sub_val

    has_pm = "pm2_5" in valid_scores or "pm10" in valid_scores
    if len(valid_scores) < 3 or not has_pm:
        return NAQIResult(
            value=None,
            display_value="--",
            category="Insufficient Data",
            dominant_pollutant=None,
            sub_indices=sub_indices,
            method_note=METHOD_NOTE,
        )

    # Deterministic tie-breaking via POLLUTANT_ORDER
    dominant_code = max(POLLUTANT_ORDER, key=lambda c: valid_scores.get(c, -1))
    overall = valid_scores[dominant_code]
    category = classify_naqi(overall)
    display_value = "500+" if overall > 500 else str(overall)

    return NAQIResult(
        value=overall,
        display_value=display_value,
        category=category,
        dominant_pollutant=dominant_code,
        sub_indices=sub_indices,
        method_note=METHOD_NOTE,
    )


def estimate_pm25_naqi(pm25: float | None) -> int | None:
    """Single-pollutant PM2.5 sub-index estimate for 24h forecast sparkline."""
    return compute_sub_index("pm2_5", pm25)
