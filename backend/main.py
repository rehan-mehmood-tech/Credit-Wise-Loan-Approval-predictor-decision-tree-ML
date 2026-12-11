import asyncio
import logging
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException
from starlette.requests import ClientDisconnect

from .analytics_service import analytics
from .model_service import CreditWiseModel
from .schemas import (
    Analytics, AnalyticsFilters, CompareRequest, CompareResults, ConfusionMatrix,
    DatasetSummary, DecisionTree, ErrorResponse, FeatureImportance, FieldError,
    Health, ModelInfo, Prediction, PredictionRequest, ScenarioRequest, ScenarioResults,
)

LOGGER = logging.getLogger(__name__)
BODY_LIMIT = 16 * 1024


def error(status: int, code: str, message: str, fields: list[FieldError] | None = None):
    return JSONResponse(
        status_code=status,
        content=ErrorResponse(code=code, message=message, fields=fields or []).model_dump(),
    )


class LimitRequestBody:
    """Bound POST bodies before decoding JSON, including chunked requests."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return

        request = Request(scope, receive)
        if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
            response = error(415, "UNSUPPORTED_MEDIA_TYPE", "Send an application/json request.")
            await response(scope, receive, send)
            return
        if len(request.headers.get("content-length", "")) > 10 or (
            request.headers.get("content-length", "").isdigit()
            and int(request.headers["content-length"]) > BODY_LIMIT
        ):
            await error(413, "REQUEST_TOO_LARGE", "The request exceeds 16 KiB.")(scope, receive, send)
            return
        body = bytearray()
        try:
            async with asyncio.timeout(10):
                async for chunk in request.stream():
                    if len(body) + len(chunk) > BODY_LIMIT:
                        await error(413, "REQUEST_TOO_LARGE", "The request exceeds 16 KiB.")(
                            scope, receive, send
                        )
                        return
                    body.extend(chunk)
        except TimeoutError:
            await error(408, "TIMEOUT", "The request body took too long to arrive.")(scope, receive, send)
            return
        except ClientDisconnect:
            return

        sent = False

        async def replay_body():
            nonlocal sent
            if sent:
                return await receive()
            sent = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        await self.app(scope, replay_body, send)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        app.state.model = CreditWiseModel()
    except Exception as exc:
        LOGGER.error("CreditWise startup failed: %s", type(exc).__name__)
        raise RuntimeError(
            "Unable to initialize CreditWise. Check the bundled artifacts and pinned dependencies."
        ) from exc
    app.state.analytics = analytics(app.state.model.dataset, AnalyticsFilters())
    yield


app = FastAPI(
    title="CreditWise | Loan Approval Intelligence",
    version="1.0.0",
    lifespan=lifespan,
    responses={422: {"model": ErrorResponse}, 500: {"model": ErrorResponse}},
)
app.add_middleware(LimitRequestBody)


@app.exception_handler(RequestValidationError)
async def invalid_request(_: Request, exc: RequestValidationError):
    fields = [
        FieldError(
            field=".".join(map(str, item["loc"][1:])) if item["type"] != "json_invalid" else "body",
            message="Send valid JSON." if item["type"] == "json_invalid" else item["msg"],
        )
        for item in exc.errors()
    ]
    return error(422, "INVALID_INPUT", "Check the highlighted request fields.", fields)


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return error(exc.status_code, "REQUEST_FAILED", str(exc.detail))


@app.exception_handler(Exception)
async def internal_error(_: Request, exc: Exception):
    LOGGER.error("CreditWise request failed: %s", type(exc).__name__)
    return error(500, "REQUEST_FAILED", "CreditWise could not complete the request. Try again.")


@app.get("/health")
def health() -> Health:
    return Health()


@app.get("/model-info")
def model_info(request: Request) -> ModelInfo:
    return request.app.state.model.info


@app.get("/dataset-summary")
def dataset_summary(request: Request) -> DatasetSummary:
    return request.app.state.model.info.dataset


@app.get("/analytics")
def get_analytics(request: Request, filters: Annotated[AnalyticsFilters, Query()]) -> Analytics:
    if filters == AnalyticsFilters():
        return request.app.state.analytics
    return analytics(request.app.state.model.dataset, filters)


@app.get("/feature-importance")
def feature_importance(request: Request) -> list[FeatureImportance]:
    return request.app.state.model.importance


@app.get("/confusion-matrix")
def confusion_matrix(request: Request) -> ConfusionMatrix:
    return request.app.state.model.confusion


@app.get("/decision-tree")
def decision_tree(request: Request) -> DecisionTree:
    return request.app.state.model.tree


@app.post("/predict")
def predict(request: Request, body: PredictionRequest) -> Prediction:
    return request.app.state.model.predict([body.application])[0]


@app.post("/scenarios")
def scenarios(request: Request, body: ScenarioRequest) -> ScenarioResults:
    baseline, a, b = request.app.state.model.predict([body.baseline, body.scenario_a, body.scenario_b])
    return ScenarioResults(baseline=baseline, scenario_a=a, scenario_b=b)


@app.post("/compare")
def compare(request: Request, body: CompareRequest) -> CompareResults:
    a, b = request.app.state.model.predict([body.applicant_a, body.applicant_b])
    return CompareResults(applicant_a=a, applicant_b=b)
