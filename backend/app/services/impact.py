"""Pure exposure dose and commute CO2 emissions comparison engine."""

from datetime import datetime

from app.schemas.guidance import (
    DoseRange,
    EmissionEstimate,
    ExposureEstimate,
    ImpactEstimateResponse,
    ImpactLabels,
    ImpactScenarioInput,
)

# Short-term inhalation rates (m3/hr) grounded in US EPA Exposure Factors Handbook Ch. 6 (S9)
INHALATION_RATES_M3_HR: dict[str, tuple[float, str]] = {
    "rest": (0.31, "Rest / sedentary breathing (~0.31 m³/hr, US EPA EFH Ch. 6)"),
    "light_walk": (0.78, "Light walking breathing (~0.78 m³/hr, US EPA EFH Ch. 6)"),
    "commute": (0.90, "Mixed transit commuting (~0.90 m³/hr, US EPA EFH Ch. 6)"),
    "brisk_exercise": (1.74, "Brisk exercise breathing (~1.74 m³/hr, US EPA EFH Ch. 6)"),
}

# Setting penetration/filtration multipliers (illustrative midpoints with +-25% uncertainty band)
SETTING_FACTORS: dict[str, tuple[float, str]] = {
    "outdoor": (1.0, "Outdoor ambient PM2.5 exposure (100% of outdoor concentration)"),
    "indoor_standard": (
        0.65,
        "Standard closed-window indoor PM2.5 I/O ratio (~0.65 assumption without purifier)",
    ),
    "indoor_purifier": (
        0.25,
        "Closed room with CADR-sized HEPA purifier (~0.25 I/O ratio assumption, US EPA S12)",
    ),
    "mask_n95": (
        0.25,
        "Well-fitted N95/FFP2 respirator (~0.25 real-world effective leakage factor, S12)",
    ),
}

# Transport CO2 factors (kg CO2 per passenger-km) grounded in WRI India 2015 / DMRC (S10)
TRANSPORT_CO2_KG_PER_KM: dict[str, tuple[float, str, str]] = {
    "walk": (
        0.0,
        "Zero direct tailpipe PM2.5/NOx emissions.",
        "Zero-emission active travel (S10)",
    ),
    "cycle": (
        0.0,
        "Zero direct tailpipe PM2.5/NOx emissions.",
        "Zero-emission active travel (S10)",
    ),
    "bus": (
        0.0152,
        (
            "Shared per-passenger tailpipe PM2.5/NOx is substantially lower than "
            "private motorised travel (qualitative)."
        ),
        "WRI India GHG Program (2015) intracity bus factor: 15.2 g CO₂/pax-km (S10)",
    ),
    "metro": (
        0.0250,
        (
            "Zero street-level tailpipe PM2.5/NOx along corridor; upstream emissions "
            "depend on regional power grid (qualitative)."
        ),
        "India grid-electricity Metro estimate (~25.0 g CO₂e/pax-km; DMRC/TERI S10)",
    ),
    "two_wheeler": (
        0.0406,
        "Emits local tailpipe NOx, VOCs, and primary PM along congested corridors (qualitative).",
        "WRI India GHG Program (2015) petrol two-wheeler: 40.6 g CO₂/km (S10)",
    ),
    "auto_rickshaw": (
        0.1077,
        (
            "CNG reduces primary PM vs diesel, though NOx and non-exhaust "
            "road dust remain (qualitative)."
        ),
        "WRI India GHG Program (2015) CNG three-wheeler: 107.7 g CO₂/km (S10)",
    ),
    "car": (
        0.1820,
        (
            "Highest per-passenger road-space use, tailpipe NOx/PM, "
            "and tyre/brake wear dust (qualitative)."
        ),
        "WRI India GHG Program (2015) petrol passenger car: 182.0 g CO₂/km (S10)",
    ),
}

ACTIVITY_LABELS = {
    "rest": "Rest",
    "light_walk": "Light Walk",
    "brisk_exercise": "Brisk Exercise",
    "commute": "Commute",
}

SETTING_LABELS = {
    "outdoor": "Outdoor",
    "indoor_standard": "Indoor (Standard)",
    "indoor_purifier": "Indoor + HEPA Purifier",
    "mask_n95": "Outdoor + N95 Mask",
}


def compute_impact_estimate(
    *,
    scenarios: list[ImpactScenarioInput],
    ambient_pm25: float | None,
    data_time: datetime,
) -> ImpactEstimateResponse:
    """Compute personal inhaled exposure separately from commute environmental emissions."""
    pm25 = ambient_pm25 if ambient_pm25 is not None and ambient_pm25 >= 0 else 0.0
    pm25_available = ambient_pm25 is not None and ambient_pm25 >= 0

    exposure_items: list[ExposureEstimate] = []
    emission_items: list[EmissionEstimate] = []
    seen_mode_km: set[tuple[str, float]] = set()

    for idx, scenario in enumerate(scenarios, start=1):
        ir_rate, ir_note = INHALATION_RATES_M3_HR[scenario.activity]
        setting_factor, setting_note = SETTING_FACTORS[scenario.setting]
        hours = scenario.minutes / 60.0
        dose = round(pm25 * ir_rate * hours * setting_factor, 1)
        low = round(dose * 0.75, 1)
        high = round(dose * 1.25, 1)

        label_parts = [
            f"Scenario {idx}:",
            ACTIVITY_LABELS[scenario.activity],
            f"({scenario.minutes} min,",
            f"{SETTING_LABELS[scenario.setting]})",
        ]
        if scenario.mode is not None:
            label_parts.append(f"via {scenario.mode.replace('_', ' ')}")

        assumptions = [
            (
                f"Modelled ambient PM2.5 = {round(pm25, 1)} µg/m³ (Copernicus CAMS)"
                if pm25_available
                else "Ambient PM2.5 unavailable in current reading; defaulted to 0.0 µg/m³"
            ),
            ir_note,
            setting_note,
            (
                "Uncertainty range reflects ±25% variation in individual breathing rate "
                "and building/mask seal."
            ),
        ]

        exposure_items.append(
            ExposureEstimate(
                scenario_label=" ".join(label_parts),
                dose_ug_estimate=dose,
                range_ug=DoseRange(low=low, high=high),
                assumptions=assumptions,
                source_ids=["S7", "S9", "S12"],
            )
        )

        if scenario.mode is not None and scenario.km is not None:
            mode_key = (scenario.mode, round(scenario.km, 2))
            if mode_key not in seen_mode_km:
                seen_mode_km.add(mode_key)
                factor, pm_nox_note, factor_source = TRANSPORT_CO2_KG_PER_KM[scenario.mode]
                co2_kg = round(factor * scenario.km, 3)
                emission_items.append(
                    EmissionEstimate(
                        mode=scenario.mode,
                        km=round(scenario.km, 2),
                        co2_kg_estimate=co2_kg,
                        pm_nox_note=pm_nox_note,
                        factor_source=factor_source,
                    )
                )

    return ImpactEstimateResponse(
        exposure=exposure_items,
        emissions=emission_items,
        labels=ImpactLabels(
            estimate_badge="Estimate — assumptions shown",
            separation_note=(
                "Personal inhaled exposure (your lungs) and environmental emissions avoided "
                "(shared air & climate) are separate metrics and must not be combined."
            ),
        ),
        data_time=data_time,
    )
