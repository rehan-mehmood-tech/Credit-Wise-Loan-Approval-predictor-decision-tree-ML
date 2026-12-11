import type { AnalyticsFilters, LoanApplication } from "./types";

export const EMPTY_APPLICATION: LoanApplication = {
  no_of_dependents: "",
  education: "",
  self_employed: "",
  income_annum: "",
  loan_amount: "",
  loan_term: "",
  cibil_score: "",
  residential_assets_value: "",
  commercial_assets_value: "",
  luxury_assets_value: "",
  bank_asset_value: "",
};

export const FEATURE_LABELS: Record<keyof LoanApplication, string> = {
  no_of_dependents: "Number of Dependents",
  education: "Education",
  self_employed: "Self Employed",
  income_annum: "Annual Income",
  loan_amount: "Loan Amount",
  loan_term: "Loan Term",
  cibil_score: "CIBIL Score",
  residential_assets_value: "Residential Assets Value",
  commercial_assets_value: "Commercial Assets Value",
  luxury_assets_value: "Luxury Assets Value",
  bank_asset_value: "Bank Asset Value",
};

export const featureLabel = (key: string) =>
  FEATURE_LABELS[key as keyof LoanApplication] ?? key;

export const DEFAULT_FILTERS: AnalyticsFilters = {
  loan_status: "All",
  education: "All",
  self_employed: "All",
  cibil_band: "All",
  loan_amount_range: "All",
  income_range: "All",
};
