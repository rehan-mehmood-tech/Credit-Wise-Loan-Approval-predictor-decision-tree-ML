import math

import numpy as np
import pandas as pd

from .schemas import (
    SCORE_BANDS, VALUE_BANDS, AmountBand, Analytics, AnalyticsFilters, AssetAverage,
    Category, LoanTerm, RateCounts, ScatterPoint, ScoreBand, StatusCounts,
)

AMOUNT_BANDS = {
    "0–2M": (0, 2e6), "2–4M": (2e6, 4e6), "4–6M": (4e6, 6e6),
    "6–8M": (6e6, 8e6), "8–10M": (8e6, 10e6), "10M+": (10e6, math.inf),
}
ASSETS = {
    "Residential": "residential_assets_value",
    "Commercial": "commercial_assets_value",
    "Luxury": "luxury_assets_value",
    "Bank": "bank_asset_value",
}
SCATTER_LIMIT = 240


def in_band(values: pd.Series, bounds: tuple[float, float]) -> pd.Series:
    return values.ge(bounds[0]) & values.lt(bounds[1])


def counts(data: pd.DataFrame) -> dict[str, int]:
    approved = int(data["loan_status"].eq("Approved").sum())
    return {"total_records": len(data), "approved": approved, "rejected": len(data) - approved}


def rates(data: pd.DataFrame) -> dict:
    totals = counts(data)
    size = totals["total_records"]
    return RateCounts(
        **totals,
        approved_rate=100 * totals["approved"] / size if size else None,
        rejected_rate=100 * totals["rejected"] / size if size else None,
    ).model_dump()


def analytics(data: pd.DataFrame, filters: AnalyticsFilters) -> Analytics:
    for column in ("loan_status", "education", "self_employed"):
        value = getattr(filters, column)
        if value != "All":
            data = data[data[column].eq(value)]
    for column, selected, bands in (
        ("cibil_score", filters.cibil_band, SCORE_BANDS),
        ("loan_amount", filters.loan_amount_range, VALUE_BANDS),
        ("income_annum", filters.income_range, VALUE_BANDS),
    ):
        if selected != "All":
            data = data[in_band(data[column], bands[selected])]

    scatter = data
    if len(data) > SCATTER_LIMIT:
        # Evenly spaced rows in source order. Aggregates always use the full selection.
        scatter = data.iloc[np.linspace(0, len(data) - 1, SCATTER_LIMIT, dtype=int)]

    return Analytics(
        summary=StatusCounts(**counts(data)),
        credit_score_bands=[
            ScoreBand(band=label, **rates(data[in_band(data["cibil_score"], bounds)]))
            for label, bounds in SCORE_BANDS.items()
        ],
        amount_bands=[
            AmountBand(band=label, applications=int(in_band(data["loan_amount"], bounds).sum()))
            for label, bounds in AMOUNT_BANDS.items()
        ],
        categories=[
            Category(category=label, **rates(data[data[column].eq(value)]))
            for label, column, value in (
                ("Graduate", "education", "Graduate"),
                ("Not Graduate", "education", "Not Graduate"),
                ("Self employed", "self_employed", "Yes"),
                ("Not self employed", "self_employed", "No"),
            )
        ],
        loan_terms=[
            LoanTerm(term=int(term), applications=int(total))
            for term, total in data["loan_term"].value_counts().sort_index().items()
        ],
        scatter=[
            ScatterPoint(income=income, loan=loan, status=status)
            for income, loan, status in scatter[["income_annum", "loan_amount", "loan_status"]]
            .itertuples(index=False, name=None)
        ],
        assets=[
            AssetAverage(asset=label, value=float(data[column].mean()))
            for label, column in ASSETS.items()
        ] if not data.empty else [],
    )
