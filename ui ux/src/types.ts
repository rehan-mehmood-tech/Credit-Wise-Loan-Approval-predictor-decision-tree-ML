export type Education = "Graduate" | "Not Graduate";
export type Employment = "Yes" | "No";
export type LoanStatus = "Approved" | "Rejected";

export interface LoanApplication {
  no_of_dependents: number | "";
  education: Education | "";
  self_employed: Employment | "";
  income_annum: number | "";
  loan_amount: number | "";
  loan_term: number | "";
  cibil_score: number | "";
  residential_assets_value: number | "";
  commercial_assets_value: number | "";
  luxury_assets_value: number | "";
  bank_asset_value: number | "";
}

export type CompleteLoanApplication = {
  [K in keyof LoanApplication]: Exclude<LoanApplication[K], "">;
};

export interface LoanPredictionRequest {
  application: CompleteLoanApplication;
}

export interface PredictionResult {
  predicted_class: 0 | 1;
  status: LoanStatus;
  probabilities: { Approved: number; Rejected: number };
  application: CompleteLoanApplication;
  warnings: Array<{ feature: string; value: number; min: number; max: number }>;
  disclaimer: string;
}

export type LoanPredictionResponse = PredictionResult;

export interface LoanScenarioRequest {
  baseline: CompleteLoanApplication;
  scenario_a: CompleteLoanApplication;
  scenario_b: CompleteLoanApplication;
}

export interface LoanScenarioResponse {
  baseline: PredictionResult;
  scenario_a: PredictionResult;
  scenario_b: PredictionResult;
}

export interface ApplicantComparisonRequest {
  applicant_a: CompleteLoanApplication;
  applicant_b: CompleteLoanApplication;
}

export interface ApplicantComparisonResponse {
  applicant_a: PredictionResult;
  applicant_b: PredictionResult;
}

export interface StatusCounts {
  total_records: number;
  approved: number;
  rejected: number;
}

export interface DatasetSummary extends StatusCounts {
  total_columns: number;
  input_features: number;
  training_records: number;
  testing_records: number;
  excluded_records: number;
  negative_residential_assets: number;
}

export interface AnalyticsFilters {
  loan_status: LoanStatus | "All";
  education: Education | "All";
  self_employed: Employment | "All";
  cibil_band: string;
  loan_amount_range: string;
  income_range: string;
}

export interface ApprovalAnalytics {
  summary: StatusCounts;
  credit_score_bands: Array<RateCounts & { band: string }>;
  categories: Array<RateCounts & { category: string }>;
  amount_bands: Array<{ band: string; applications: number }>;
  loan_terms: Array<{ term: number; applications: number }>;
  scatter: Array<{ income: number; loan: number; status: LoanStatus }>;
  assets: Array<{ asset: string; value: number }>;
}

export interface RateCounts extends StatusCounts {
  approved_rate: number | null;
  rejected_rate: number | null;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
}

export interface ConfusionMatrixData {
  true_approved: number;
  false_approved: number;
  true_rejected: number;
  false_rejected: number;
}

export interface ModelMetrics {
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  positive_class: "Approved";
}

export interface ModelMetadata {
  algorithm: "DecisionTreeClassifier";
  metrics: ModelMetrics;
  dataset: DatasetSummary;
  features: string[];
  sklearn_version: string;
  target_mapping: Record<string, number>;
}

export interface TreeNode {
  id: number;
  feature: string | null;
  category: string | null;
  threshold: number | null;
  samples: number;
  probabilities: PredictionResult["probabilities"];
  children: TreeNode[];
  truncated: boolean;
}

export interface DecisionTreeData {
  depth: number;
  node_count: number;
  displayed_depth: number;
  root: TreeNode;
}

export interface BackendStatus {
  state: "connected" | "disconnected" | "checking";
  message: string;
}

export type ServiceErrorCode =
  | "BACKEND_UNAVAILABLE"
  | "INVALID_INPUT"
  | "REQUEST_FAILED"
  | "TIMEOUT";

export class CreditWiseServiceError extends Error {
  code: ServiceErrorCode;
  fields: Array<{ field: string; message: string }>;

  constructor(code: ServiceErrorCode, message: string, fields: CreditWiseServiceError["fields"] = []) {
    super(message);
    this.name = "CreditWiseServiceError";
    this.code = code;
    this.fields = fields;
  }
}
