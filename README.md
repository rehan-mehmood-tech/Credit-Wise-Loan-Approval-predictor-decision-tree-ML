# CreditWise — Loan Approval Intelligence

Explore historical loan applications, run a fitted Decision Tree on an eleven-field profile, and examine the model’s performance on held-out data.

![Python 3.12](https://img.shields.io/badge/Python-3.12-173B70) ![FastAPI](https://img.shields.io/badge/API-FastAPI-047857) ![React and TypeScript](https://img.shields.io/badge/UI-React%20%2B%20TypeScript-3266A8) ![Streamlit](https://img.shields.io/badge/Host-Streamlit-173B70) ![scikit-learn](https://img.shields.io/badge/ML-scikit--learn%201.6.1-047857)

[GitHub repository](https://github.com/rehan-mehmood-tech/Credit-Wise-Loan-Approval-predictor-decision-tree-ML) · **Live demo** (deployment URL pending) · **Backend API** (deployment URL pending)

## Workspaces

| Page | What you can do |
| --- | --- |
| Dashboard | Review dataset totals, class balance, CIBIL and financial distributions, and holdout accuracy. Start a draft and continue in the full predictor. |
| Loan Approval Predictor | Submit eleven fields and review the model’s classification, class estimates, submitted values, and training-range warnings. |
| Loan Scenario Simulator | Copy a complete baseline into two editable scenarios. Compare the fitted model’s responses to changes in income, amount, term, or CIBIL score. |
| Approval Analytics | Combine six filters across status, education, employment, score, requested amount, and income. All charts and totals use the same filtered records. |
| Applicant Comparison | Run two complete profiles through the same model and see classifications, class estimates, and differences in the submitted values. |
| Model Intelligence | Review verified metrics, a confusion matrix, feature importance, and the first levels of the actual fitted Decision Tree. |

### Screenshots

![CreditWise dashboard running in Streamlit with the FastAPI backend connected](docs/screenshots/dashboard.png)

<details>
<summary>All workspaces and mobile view</summary>

| Loan Approval Predictor | Loan Scenario Simulator |
| --- | --- |
| ![Predictor with a result from the fitted model](docs/screenshots/predictor.png) | ![Three fitted-model scenario results](docs/screenshots/simulator.png) |

| Approval Analytics | Applicant Comparison |
| --- | --- |
| ![CIBIL approval rates and status distribution from the source CSV](docs/screenshots/analytics.png) | ![Two profiles with side-by-side model estimates](docs/screenshots/comparison.png) |

| Model Intelligence | Mobile dashboard |
| --- | --- |
| ![Verified holdout metrics, confusion matrix, and feature importance](docs/screenshots/intelligence.png) | ![CreditWise dashboard at 390 by 844 pixels](docs/screenshots/mobile.png) |

</details>

## Dataset and evaluation

The [supplied CSV](loan_approval_dataset.csv) contains **4,269 applications across 13 columns**, with **2,656 Approved (62.2%)** and **1,613 Rejected (37.8%)**. The service trims column and category whitespace as the notebook does and retains all **28 negative residential asset observations**. Startup requires a complete, valid copy that reproduces the saved evaluation. Monetary values and loan terms are displayed in dataset units because the supplied files do not establish currency or term units. The matching public dataset is documented on Kaggle. [Loan Approval Prediction Dataset](https://www.kaggle.com/datasets/architsharma01/loan-approval-prediction-dataset)

| Model inputs | Fields |
| --- | --- |
| Applicant profile | `no_of_dependents`, `education` (Graduate or Not Graduate), `self_employed` (Yes or No) |
| Loan and income | `income_annum`, `loan_amount`, `loan_term`, `cibil_score` |
| Assets | `residential_assets_value`, `commercial_assets_value`, `luxury_assets_value`, `bank_asset_value` |

`loan_id` identifies historical records. `loan_status` is the target, encoded as Rejected = 0 and Approved = 1. The [original notebook](Credit_Wise_Loan_Approval_predictor_decision_tree_ML_.ipynb) used a stratified 80/20 split with seed 42, producing 3,415 training and 854 test records. It searched maximum depth, minimum split size, minimum leaf size, and class weighting using five-fold stratified cross-validation and Approved-class F1. The selected tree has unrestricted maximum depth, a minimum of 20 samples to split, a minimum of 1 sample per leaf, and default class weighting.

FastAPI loads the [saved pipeline](creditwise_pipeline.pkl) once on startup with scikit-learn 1.6.1. Its fitted `ColumnTransformer` one-hot encodes the two categorical features and passes numeric fields through to the `DecisionTreeClassifier`. Startup checks the artifact against [model metadata](model_metadata.json) and reproduces the holdout metrics with the original split. Feature importance sums the impurity-based contributions of one-hot columns back to their input fields.

| Holdout metric | Result |
| --- | ---: |
| Accuracy | 98.13% |
| Precision | 97.95% |
| Recall | 99.06% |
| F1-score | 98.50% |
| ROC-AUC | 0.9920 |

Precision, recall, and F1 use **Approved** as the positive class.

| Actual class | Predicted Rejected | Predicted Approved |
| --- | ---: | ---: |
| Rejected | 312 | 11 |
| Approved | 5 | 526 |

## Architecture

```mermaid
flowchart LR
    U["User browser"] <--> R["React + TypeScript UI"]
    R <-->|"Component actions and replies"| S["Streamlit custom component bridge"]
    S <-->|"Server-side HTTP / JSON"| A["FastAPI"]
    A --> P["Fitted scikit-learn pipeline"]
    P --> M["Decision Tree classifier"]
    A --> H["Historical analytics"]
    H --> D["Loan approval CSV"]
```

React preserves the Figma Make export’s layout, Tailwind CSS, Recharts, and six views. The Streamlit bridge forwards an allowlist of actions and matches responses by request ID. It releases the response after acknowledgement and preserves React form state during reruns. The React shell is the main scroll area within the viewport-sized iframe. FastAPI uses Pydantic for validation, pandas and NumPy for analytics, and Joblib for the local model artifact. Git and GitHub track the editable source and the prebuilt [Streamlit bundle](frontend/dist).

The API rejects unknown fields, nonfinite numbers, invalid categories, and oversized bodies. Valid inputs outside the training range can produce a prediction with a warning. Applicant submissions stay in memory during the request and browser session. CORS is unnecessary because API requests originate on the Streamlit server.

## Run locally

Use Python 3.12. Node.js 22.12+ and pnpm 10.34.3 are required when rebuilding the React bundle or running browser tests. Open the clone from the repository root.

```bash
git clone https://github.com/rehan-mehmood-tech/Credit-Wise-Loan-Approval-predictor-decision-tree-ML.git
cd Credit-Wise-Loan-Approval-predictor-decision-tree-ML
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, start the Streamlit host.

```bash
API_BASE_URL=http://127.0.0.1:8000 .venv/bin/python -m streamlit run frontend/app.py
```

On Windows PowerShell, use:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

```powershell
$env:API_BASE_URL = 'http://127.0.0.1:8000'
.\.venv\Scripts\python.exe -m streamlit run frontend/app.py
```

Open [CreditWise locally](http://localhost:8501) or the [interactive API documentation](http://127.0.0.1:8000/docs). `API_BASE_URL` can also be set in `.streamlit/secrets.toml`. The process environment takes priority. Set `CREDITWISE_LOCAL_DEV=1` to opt in to the localhost fallback.

To build the deployment bundle from the editable [Figma Make export](ui%20ux/), run:

```bash
cd "ui ux"
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build:streamlit
```

## API reference

| Method | Endpoint | Returns |
| --- | --- | --- |
| GET | `/health` | Readiness after successful startup and artifact checks |
| GET | `/model-info` | Dataset metadata, features, fitted parameters, training ranges, and holdout metrics |
| GET | `/dataset-summary` | Dataset size, class counts, split sizes, and anomaly counts |
| GET | `/analytics` | Filtered totals, CIBIL bands, amount bands, categories, loan terms, asset means, and scatter points |
| GET | `/feature-importance` | Fractions of total impurity reduction attributed to original inputs |
| GET | `/confusion-matrix` | True and false counts for each class on the holdout |
| GET | `/decision-tree` | Fitted splits, training sample counts, class proportions, and truncation markers |
| POST | `/predict` | Class and estimates for the supplied `application` |
| POST | `/scenarios` | Results for `baseline`, `scenario_a`, and `scenario_b` |
| POST | `/compare` | Results for `applicant_a` and `applicant_b` |

Sample `POST /predict` request with `Content-Type: application/json`.

```json
{
  "application": {
    "no_of_dependents": 2,
    "education": "Graduate",
    "self_employed": "No",
    "income_annum": 9600000,
    "loan_amount": 29900000,
    "loan_term": 12,
    "cibil_score": 778,
    "residential_assets_value": 2400000,
    "commercial_assets_value": 17600000,
    "luxury_assets_value": 22700000,
    "bank_asset_value": 8000000
  }
}
```

The response echoes the validated `application` and includes an educational `disclaimer`. The classification fields for the example above are:

```json
{
  "predicted_class": 1,
  "status": "Approved",
  "probabilities": { "Approved": 1.0, "Rejected": 0.0 },
  "warnings": []
}
```

Invalid input produces HTTP 422 with a `code`, `message`, and `fields` array containing the field path and validation message.

For example, `GET /analytics?loan_status=Approved&education=Graduate` intersects both filters. Rate denominators use records within the filtered subgroup. Empty subgroups return null rates. Amount and income bands include the lower bound and exclude the upper bound. The scatterplot uses at most 240 evenly spaced records in source order, while totals and other aggregations use all matching records.

## Deployment

### Render backend

Create a Blueprint from the existing GitHub repository’s `main` branch using [render.yaml](render.yaml). The Blueprint sets `PYTHON_VERSION=3.12.16` for its free Python web service. A service set up directly in Render uses the root [.python-version](.python-version) unless its dashboard has a `PYTHON_VERSION` override. Set any such override to `3.12.16` and use the commands below. The build requires prebuilt wheels for every dependency. [Render Python version settings](https://render.com/docs/python-version)

```bash
python -m pip install --only-binary=:all: -r backend/requirements.txt
python -m uvicorn backend.main:app --host 0.0.0.0 --port "$PORT" --no-access-log
```

If the service has auto-deploy enabled, check the deploy triggered by the push. For a dashboard-managed service whose previous build used a different Python version, save the settings and use **Manual Deploy → Clear build cache & deploy** if a fresh deploy has yet to run. Confirm the build log reports Python 3.12.16 and the deployed `/health` returns `{"status":"ready"}`. [Render deploy options](https://render.com/docs/deploys)

### Streamlit Community Cloud

Deploy from the same repository and branch. Select `frontend/app.py` as the entrypoint and Python 3.12 in advanced settings. Community Cloud installs [frontend/requirements.txt](frontend/requirements.txt) and loads the committed React bundle directly. Enter the provisioned Render service address into Streamlit secrets. [Community Cloud dependency settings](https://docs.streamlit.io/deploy/streamlit-community-cloud/deploy-your-app/app-dependencies)

```toml
API_BASE_URL = "https://YOUR-RENDER-URL.onrender.com"
```

## Tests

Run the Python tests from the root. For browser tests, run both local services and use Playwright from the React source directory.

```bash
python -m pytest -q
cd "ui ux"
pnpm typecheck
pnpm build:streamlit
pnpm exec playwright install chromium
pnpm test:browser
```

`CREDITWISE_BROWSER=chrome` selects an installed Chrome. To exercise the outage case, run a second Streamlit instance on another port with `API_BASE_URL` pointing to an unused loopback port and set `CREDITWISE_OFFLINE_URL` to that Streamlit instance’s URL. Use `CREDITWISE_SCREENSHOTS=1` to refresh the images from the running app.

Verified locally on Windows with Python 3.12.16 and Chrome. The Python suite passed **25 tests** and the browser suite passed **12 tests** against the running Streamlit and FastAPI services. The browser checks covered all six views, ten viewport sizes from 320×568 to 1920×1080, desktop wheel and mobile touch scrolling, the mobile drawer, filters, live inference, form resets, favicon delivery, and backend outage recovery. TypeScript checking and the production Vite build also passed.

## Limitations

- The holdout measures performance on the supplied educational dataset. Population, time period, collection process, and subgroup performance are unverified.
- The unrestricted-depth tree can learn patterns specific to the training records. Feature importance measures impurity reduction within that tree and cannot establish causation.
- Decision Tree class estimates are proportions in a fitted leaf. They have no calibration for real-world lending.
- Scenario results describe model behavior under edited inputs. They do not establish causal effects or lending eligibility.
- The historical CSV includes negative residential asset observations. New applicant forms require nonnegative values.
- CreditWise is an educational portfolio application. Use it to inspect historical patterns and model behavior.

## Acknowledgements

Special thanks to Sir Zeeshan Ali for his mentorship and guidance in exploring practical Machine Learning applications.

## Author

Rehan Mehmood · [GitHub](https://github.com/rehan-mehmood-tech)
