from pathlib import Path

import numpy as np
import pandas as pd

from .schemas import CATEGORIES, FEATURES, NUMERICS, TARGET_MAPPING, DatasetSummary

ROOT = Path(__file__).resolve().parents[1]


def load_dataset(path: Path) -> pd.DataFrame:
    data = pd.read_csv(path)
    data.columns = data.columns.str.strip()
    expected = {"loan_id", "loan_status", *FEATURES}
    if len(data.columns) != len(expected) or set(data.columns) != expected:
        raise ValueError("Dataset columns do not match the training schema")

    valid = pd.Series(True, index=data.index)
    categories = {**CATEGORIES, "loan_status": list(TARGET_MAPPING)}
    for column, options in categories.items():
        data[column] = data[column].astype("string").str.strip()
        valid &= data[column].isin(options)
    for column in ["loan_id", *NUMERICS]:
        data[column] = pd.to_numeric(data[column], errors="coerce")
        valid &= np.isfinite(data[column])
    valid &= ~data["loan_id"].duplicated(keep=False)
    if not valid.all() or data.empty:
        raise ValueError(f"Dataset has {int((~valid).sum())} invalid rows or is empty")
    return data


def summarize(data: pd.DataFrame, training_rows: int, testing_rows: int) -> DatasetSummary:
    approved = int(data["loan_status"].eq("Approved").sum())
    return DatasetSummary(
        total_records=len(data),
        approved=approved,
        rejected=len(data) - approved,
        total_columns=len(data.columns),
        input_features=len(FEATURES),
        training_records=training_rows,
        testing_records=testing_rows,
        excluded_records=0,
        negative_residential_assets=int(data["residential_assets_value"].lt(0).sum()),
    )
