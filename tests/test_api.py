import math

import httpx
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.schemas import CATEGORIES, FEATURES, LoanApplication
from frontend.bridge import forward, valid_base_url

APPROVED_PROFILE = {
    "no_of_dependents": 2,
    "education": "Graduate",
    "self_employed": "No",
    "income_annum": 9_600_000,
    "loan_amount": 29_900_000,
    "loan_term": 12,
    "cibil_score": 778,
    "residential_assets_value": 2_400_000,
    "commercial_assets_value": 17_600_000,
    "luxury_assets_value": 22_700_000,
    "bank_asset_value": 8_000_000,
}


@pytest.fixture(scope="module")
def client():
    with TestClient(app, raise_server_exceptions=False) as session:
        yield session


def test_health_and_dataset(client):
    assert client.get("/health").json() == {"status": "ready"}
    response = client.get("/dataset-summary")
    assert response.status_code == 200
    summary = response.json()
    assert (summary["total_records"], summary["total_columns"], summary["input_features"]) == (4269, 13, 11)
    assert (summary["approved"], summary["rejected"]) == (2656, 1613)
    assert (summary["training_records"], summary["testing_records"]) == (3415, 854)
    assert summary["excluded_records"] == 0
    assert summary["negative_residential_assets"] == int(
        app.state.model.dataset["residential_assets_value"].lt(0).sum()
    ) == 28


def test_artifact_contract_and_holdout(client):
    info = client.get("/model-info").json()
    assert info["algorithm"] == "DecisionTreeClassifier"
    assert info["sklearn_version"] == "1.6.1"
    assert info["features"] == FEATURES == list(app.state.model.pipeline.feature_names_in_)
    assert info["categorical_options"] == CATEGORIES
    assert info["target_mapping"] == {"Rejected": 0, "Approved": 1}
    assert info["metrics"] == pytest.approx({
        "accuracy": 0.9812646370023419, "precision": 0.9795158286778398,
        "recall": 0.9905838041431262, "f1_score": 0.9850187265917603,
        "roc_auc": 0.9919860302134532, "positive_class": "Approved",
    })
    assert client.get("/confusion-matrix").json() == {
        "true_rejected": 312, "false_approved": 11, "false_rejected": 5, "true_approved": 526,
    }


def test_prediction_matches_pipeline(client):
    model = app.state.model
    reversed_input = dict(reversed(list(APPROVED_PROFILE.items())))
    reversed_input["cibil_score"] = " 778 "
    response = client.post("/predict", json={"application": reversed_input})
    assert response.status_code == 200
    result = response.json()
    frame = pd.DataFrame([APPROVED_PROFILE], columns=FEATURES)
    assert result["predicted_class"] == model.pipeline.predict(frame)[0] == 1
    assert result["status"] == "Approved"
    expected = dict(zip(model.pipeline.classes_, model.pipeline.predict_proba(frame)[0], strict=True))
    assert result["probabilities"] == {"Approved": expected[1], "Rejected": expected[0]}
    assert all(math.isfinite(value) for value in result["probabilities"].values())
    assert sum(result["probabilities"].values()) == pytest.approx(1)
    assert result["application"] == APPROVED_PROFILE
    assert result["warnings"] == []


@pytest.mark.parametrize(("key", "value"), [
    ("education", "Unknown"), ("self_employed", False), ("bank_asset_value", -1),
    ("income_annum", "Infinity"), ("loan_amount", "1e999"), ("loan_amount", 0),
    ("no_of_dependents", True), ("loan_term", 2.5), ("cibil_score", 901),
    ("residential_assets_value", -100_000), ("loan_id", 5481),
])
def test_invalid_fields_are_rejected(client, key, value):
    response = client.post("/predict", json={"application": {**APPROVED_PROFILE, key: value}})
    assert response.status_code == 422
    assert response.json()["code"] == "INVALID_INPUT"
    assert response.json()["fields"][0]["field"] == f"application.{key}"
    assert "input" not in response.json()["fields"][0]


def test_missing_field_and_nonfinite_json(client):
    profile = {key: value for key, value in APPROVED_PROFILE.items() if key != "loan_term"}
    assert client.post("/predict", json={"application": profile}).json()["fields"][0]["field"] == "application.loan_term"
    response = client.post("/predict", content='{"application":{"income_annum":NaN}}',
                           headers={"Content-Type": "application/json"})
    assert response.status_code == 422
    assert response.json()["code"] == "INVALID_INPUT"


def test_out_of_distribution_valid_profile(client):
    profile = {**APPROVED_PROFILE, "no_of_dependents": 6, "loan_term": 25, "income_annum": 13_000_000}
    result = client.post("/predict", json={"application": profile}).json()
    assert {item["feature"] for item in result["warnings"]} == {"no_of_dependents", "loan_term", "income_annum"}


def test_scenarios_and_comparison_use_same_pipeline(client):
    profiles = [
        APPROVED_PROFILE,
        {**APPROVED_PROFILE, "cibil_score": 385},
        {**APPROVED_PROFILE, "income_annum": 20_000_000, "self_employed": "Yes", "education": "Not Graduate"},
    ]
    expected = app.state.model.predict([LoanApplication.model_validate(profile) for profile in profiles])
    scenarios = client.post("/scenarios", json=dict(zip(("baseline", "scenario_a", "scenario_b"), profiles)))
    compared = client.post("/compare", json={"applicant_a": profiles[0], "applicant_b": profiles[1]})
    assert scenarios.status_code == compared.status_code == 200
    assert list(scenarios.json().values()) == [result.model_dump() for result in expected]
    assert list(compared.json().values()) == list(scenarios.json().values())[:2]
    assert scenarios.json()["scenario_a"]["status"] == "Rejected"
    assert client.post("/compare", json={"applicant_a": profiles[0], "applicant_b": {}}).status_code == 422


def test_real_filtered_analytics(client):
    data = app.state.model.dataset
    params = {"loan_status": "Approved", "education": "Graduate", "self_employed": "Yes",
              "cibil_band": "750–900", "loan_amount_range": "5–10M", "income_range": "2–5M"}
    expected = data[
        data["loan_status"].eq("Approved") & data["education"].eq("Graduate")
        & data["self_employed"].eq("Yes") & data["cibil_score"].between(750, 900)
        & data["loan_amount"].between(5e6, 10e6, inclusive="left")
        & data["income_annum"].between(2e6, 5e6, inclusive="left")
    ]
    all_data = client.get("/analytics").json()
    assert all_data["summary"]["total_records"] == len(data)
    assert len(all_data["scatter"]) == 240
    assert sum(row["applications"] for row in all_data["loan_terms"]) == len(data)
    assert sum(row["applications"] for row in all_data["amount_bands"]) == len(data)
    assert all_data["assets"][0]["value"] == pytest.approx(data["residential_assets_value"].mean())
    result = client.get("/analytics", params=params)
    assert result.status_code == 200 and not expected.empty
    assert result.json()["summary"] == {"total_records": len(expected), "approved": len(expected), "rejected": 0}
    assert result.json()["credit_score_bands"][-1]["approved_rate"] == 100
    assert result.json()["credit_score_bands"][0]["approved_rate"] is None
    empty = client.get("/analytics", params={"income_range": "10M+"}).json()
    assert empty["summary"]["total_records"] == 0
    assert not empty["scatter"] and not empty["assets"]
    assert client.get("/analytics", params={"income_range": "invalid"}).status_code == 422


def test_importance_and_real_tree(client):
    model = app.state.model
    importance = client.get("/feature-importance").json()
    assert {entry["feature"] for entry in importance} == set(FEATURES)
    assert sum(entry["importance"] for entry in importance) == pytest.approx(1)
    fitted = model.classifier.tree_
    response = client.get("/decision-tree").json()
    assert response["depth"] == fitted.max_depth
    assert response["node_count"] == fitted.node_count
    assert response["root"]["threshold"] == fitted.threshold[0]
    assert [node["id"] for node in response["root"]["children"]] == [
        fitted.children_left[0], fitted.children_right[0],
    ]


def test_request_limits_and_content_type(client):
    headers = {"Content-Type": "application/json"}
    assert client.post("/predict", content=b" " * 17_000, headers=headers).status_code == 413
    chunks = iter([b" " * 9000, b" " * 9000])
    assert client.post("/predict", content=chunks, headers=headers).status_code == 413
    assert client.post("/predict", content="text").status_code == 415
    assert client.post("/predict", content="{?", headers=headers).json()["fields"][0]["field"] == "body"
    assert client.get("/missing").json()["code"] == "REQUEST_FAILED"


def test_bridge_allowlist():
    assert valid_base_url("http://127.0.0.1:8000")
    assert valid_base_url("https://creditwise.example")
    assert not valid_base_url("http://creditwise.example")
    assert not valid_base_url("https://user:password@creditwise.example")
    assert forward("", "id", "predict", {})["error"]["code"] == "BACKEND_UNAVAILABLE"
    assert forward("https://creditwise.example", "id", "../secret", {})["error"]["code"] == "INVALID_INPUT"


def test_unexpected_errors_hide_internals(client, monkeypatch):
    def fail(_):
        raise RuntimeError("private model operation")

    monkeypatch.setattr(app.state.model, "predict", fail)
    response = client.post("/predict", json={"application": APPROVED_PROFILE})
    assert response.status_code == 500
    assert response.json()["code"] == "REQUEST_FAILED"
    assert "private model operation" not in response.text


@pytest.mark.parametrize(("status", "content", "code"), [
    (200, b"not valid JSON", "REQUEST_FAILED"),
    (502, b"", "BACKEND_UNAVAILABLE"),
    (422, b'{"fields":[{"field":"application.loan_amount","message":"Enter a positive amount"}]}', "INVALID_INPUT"),
])
def test_bridge_maps_backend_failures(monkeypatch, status, content, code):
    original = httpx.Client

    def handle_request(request):
        assert request.url.path == "/predict"
        assert request.method == "POST"
        return httpx.Response(status, content=content)

    monkeypatch.setattr(httpx, "Client", lambda **kwargs: original(
        transport=httpx.MockTransport(handle_request), **kwargs
    ))
    result = forward("https://creditwise.example", "id", "predict", {"application": APPROVED_PROFILE})
    assert result["id"] == "id" and not result["ok"]
    assert result["error"]["code"] == code
