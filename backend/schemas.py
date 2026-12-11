import math
import re
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field

LoanStatus = Literal["Approved", "Rejected"]
Education = Literal["Graduate", "Not Graduate"]
Employment = Literal["Yes", "No"]
SCORE_BANDS = {
    "300–449": (300, 450), "450–549": (450, 550), "550–649": (550, 650),
    "650–749": (650, 750), "750–900": (750, 901),
}
VALUE_BANDS = {
    "0–2M": (0, 2_000_000), "2–5M": (2_000_000, 5_000_000),
    "5–10M": (5_000_000, 10_000_000), "10M+": (10_000_000, math.inf),
}


class Schema(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


def parse_number(value: object) -> float:
    if type(value) in (int, float) or (
        isinstance(value, str) and len(value) <= 48
        and re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?", value.strip())
    ):
        try:
            number = float(value)
            if math.isfinite(number):
                return number
        except (ValueError, OverflowError):
            pass
    raise ValueError("Enter a finite number")


def parse_integer(value: object) -> int:
    number = parse_number(value)
    if not number.is_integer():
        raise ValueError("Enter a whole number")
    return int(number)


Money = Annotated[float, Field(ge=0, le=1e15), BeforeValidator(parse_number)]
PositiveMoney = Annotated[float, Field(gt=0, le=1e15), BeforeValidator(parse_number)]
Probability = Annotated[float, Field(ge=0, le=1)]


class LoanApplication(Schema):
    no_of_dependents: Annotated[int, Field(ge=0, le=10_000), BeforeValidator(parse_integer)]
    education: Education
    self_employed: Employment
    income_annum: Money
    loan_amount: PositiveMoney
    loan_term: Annotated[int, Field(gt=0, le=10_000), BeforeValidator(parse_integer)]
    cibil_score: Annotated[int, Field(ge=300, le=900), BeforeValidator(parse_integer)]
    residential_assets_value: Money
    commercial_assets_value: Money
    luxury_assets_value: Money
    bank_asset_value: Money


FEATURES = list(LoanApplication.model_fields)
CATEGORIES = {"education": ["Graduate", "Not Graduate"], "self_employed": ["No", "Yes"]}
NUMERICS = [feature for feature in FEATURES if feature not in CATEGORIES]
TARGET_MAPPING = {"Rejected": 0, "Approved": 1}


class PredictionRequest(Schema):
    application: LoanApplication


class ScenarioRequest(Schema):
    baseline: LoanApplication
    scenario_a: LoanApplication
    scenario_b: LoanApplication


class CompareRequest(Schema):
    applicant_a: LoanApplication
    applicant_b: LoanApplication


class NumericRange(Schema):
    min: float
    max: float


class DistributionWarning(NumericRange):
    feature: str
    value: float


class Probabilities(Schema):
    Approved: Probability
    Rejected: Probability


class Prediction(Schema):
    predicted_class: Literal[0, 1]
    status: LoanStatus
    probabilities: Probabilities
    application: LoanApplication
    warnings: list[DistributionWarning]
    disclaimer: str


class ScenarioResults(Schema):
    baseline: Prediction
    scenario_a: Prediction
    scenario_b: Prediction


class CompareResults(Schema):
    applicant_a: Prediction
    applicant_b: Prediction


class AnalyticsFilters(Schema):
    loan_status: Literal["All", "Approved", "Rejected"] = "All"
    education: Literal["All", "Graduate", "Not Graduate"] = "All"
    self_employed: Literal["All", "Yes", "No"] = "All"
    cibil_band: Literal["All", "300–449", "450–549", "550–649", "650–749", "750–900"] = "All"
    loan_amount_range: Literal["All", "0–2M", "2–5M", "5–10M", "10M+"] = "All"
    income_range: Literal["All", "0–2M", "2–5M", "5–10M", "10M+"] = "All"


class StatusCounts(Schema):
    total_records: int
    approved: int
    rejected: int


class DatasetSummary(StatusCounts):
    total_columns: int
    input_features: int
    training_records: int
    testing_records: int
    excluded_records: int
    negative_residential_assets: int


class RateCounts(StatusCounts):
    approved_rate: float | None
    rejected_rate: float | None


class ScoreBand(RateCounts):
    band: str


class Category(RateCounts):
    category: str


class AmountBand(Schema):
    band: str
    applications: int


class LoanTerm(Schema):
    term: int
    applications: int


class ScatterPoint(Schema):
    income: float
    loan: float
    status: LoanStatus


class AssetAverage(Schema):
    asset: str
    value: float


class Analytics(Schema):
    summary: StatusCounts
    credit_score_bands: list[ScoreBand]
    amount_bands: list[AmountBand]
    categories: list[Category]
    loan_terms: list[LoanTerm]
    scatter: list[ScatterPoint]
    assets: list[AssetAverage]


class ModelMetrics(Schema):
    accuracy: Probability
    precision: Probability
    recall: Probability
    f1_score: Probability
    roc_auc: Probability
    positive_class: Literal["Approved"] = "Approved"


class ModelInfo(Schema):
    algorithm: Literal["DecisionTreeClassifier"]
    sklearn_version: str
    dataset: DatasetSummary
    features: list[str]
    target_mapping: dict[str, int]
    metrics: ModelMetrics
    best_parameters: dict[str, int | str | None]
    numeric_ranges: dict[str, NumericRange]
    categorical_options: dict[str, list[str]]


class ConfusionMatrix(Schema):
    true_approved: int
    false_approved: int
    true_rejected: int
    false_rejected: int


class FeatureImportance(Schema):
    feature: str
    importance: Probability


class TreeNode(Schema):
    id: int
    feature: str | None
    category: str | None
    threshold: float | None
    samples: int
    probabilities: Probabilities
    children: list["TreeNode"]
    truncated: bool


class DecisionTree(Schema):
    depth: int
    node_count: int
    displayed_depth: int
    root: TreeNode


class Health(Schema):
    status: Literal["ready"] = "ready"


class FieldError(Schema):
    field: str
    message: str


class ErrorResponse(Schema):
    code: str
    message: str
    fields: list[FieldError] = Field(default_factory=list)
