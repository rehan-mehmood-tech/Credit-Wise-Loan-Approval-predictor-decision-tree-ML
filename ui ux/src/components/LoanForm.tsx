import { ChevronDown, Info } from "lucide-react";
import { useState } from "react";
import { EMPTY_APPLICATION } from "../data";
import { CreditWiseServiceError } from "../types";
import type {
  CompleteLoanApplication,
  LoanApplication,
} from "../types";

export type ValidationErrors = Partial<Record<keyof LoanApplication, string>>;

type LoanFormProps = {
  value: LoanApplication;
  onChange: (value: LoanApplication) => void;
  compact?: boolean;
  idPrefix?: string;
  errors?: ValidationErrors;
  disabled?: boolean;
};

type NumberKey = Exclude<
  keyof LoanApplication,
  "education" | "self_employed"
>;

type NumberField = {
  key: NumberKey;
  label: string;
  helper?: string;
  min?: number;
  max?: number;
  step?: number;
};

type CategoryField = { key: "education"; label: string } | { key: "self_employed"; label: string };

const groups: Array<{
  title: string;
  description: string;
  fields: Array<NumberField | CategoryField>;
}> = [
  {
    title: "Applicant Profile",
    description: "Household and employment details",
    fields: [
      {
        key: "no_of_dependents",
        label: "Number of Dependents",
        min: 0,
        max: 10000,
        step: 1,
      },
      { key: "education", label: "Education" },
      { key: "self_employed", label: "Self Employed" },
    ],
  },
  {
    title: "Loan Information",
    description: "Requested loan and financial profile",
    fields: [
      {
        key: "income_annum",
        label: "Annual Income",
        helper: "Raw value in dataset units",
      },
      {
        key: "loan_amount",
        label: "Loan Amount",
        helper: "Raw value in dataset units",
      },
      {
        key: "loan_term",
        label: "Loan Term",
        helper: "Units follow the source dataset",
        min: 1,
        max: 10000,
        step: 1,
      },
      {
        key: "cibil_score",
        label: "CIBIL Score",
        helper: "Training range: 300–900",
        min: 300,
        max: 900,
        step: 1,
      },
    ],
  },
  {
    title: "Asset Details",
    description: "Declared values in dataset units",
    fields: [
      { key: "residential_assets_value", label: "Residential Assets Value" },
      { key: "commercial_assets_value", label: "Commercial Assets Value" },
      { key: "luxury_assets_value", label: "Luxury Assets Value" },
      { key: "bank_asset_value", label: "Bank Asset Value" },
    ],
  },
];

export function validateApplication(value: LoanApplication): ValidationErrors {
  const errors: ValidationErrors = {};
  for (const key of Object.keys(EMPTY_APPLICATION) as Array<keyof LoanApplication>) {
    const input = value[key];
    if (input === "") {
      errors[key] = "This field is required";
    } else if (typeof input === "number") {
      if (!Number.isFinite(input) || input < 0 || input > 1e15) {
        errors[key] = "Enter a number between 0 and 1 quadrillion";
      }
      if (key === "loan_amount" && input <= 0) errors[key] = "Enter a positive loan amount";
      if (key === "no_of_dependents" && (!Number.isInteger(input) || input > 10000)) {
        errors[key] = "Enter a whole number from 0 to 10,000";
      }
      if (key === "loan_term" && (!Number.isInteger(input) || input < 1 || input > 10000)) {
        errors[key] = "Enter a whole number from 1 to 10,000";
      }
      if (key === "cibil_score" && (!Number.isInteger(input) || input < 300 || input > 900)) {
        errors[key] = "Enter a whole number from 300 to 900";
      }
    }
  }
  return errors;
}

export function requestFieldErrors(error: unknown, profile: string): ValidationErrors {
  const result: ValidationErrors = {};
  if (error instanceof CreditWiseServiceError) {
    for (const { field, message } of error.fields) {
      const [prefix, key] = field.split(".");
      if (prefix === profile && Object.hasOwn(EMPTY_APPLICATION, key)) {
        result[key as keyof LoanApplication] = message;
      }
    }
  }
  return result;
}

export const isComplete = (
  value: LoanApplication,
): value is CompleteLoanApplication =>
  Object.keys(validateApplication(value)).length === 0;

function NumericField({
  field,
  value,
  onChange,
  idPrefix,
  error,
}: {
  field: NumberField;
  value: number | "";
  onChange: (value: number | "") => void;
  idPrefix: string;
  error?: string;
}) {
  const id = `${idPrefix}-${field.key}`;
  return (
    <div className="field">
      <label htmlFor={id}>{field.label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={field.min}
        max={field.max}
        step={field.step ?? "any"}
        value={value}
        onChange={(event) =>
          onChange(
            event.target.value === "" ? "" : Number(event.target.value),
          )
        }
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-help`}
        placeholder="Enter value"
      />
      <span
        id={`${id}-help`}
        className={`field-message ${error ? "error" : ""}`}
      >
        {error || field.helper || "\u00A0"}
      </span>
    </div>
  );
}

export default function LoanForm({
  value,
  onChange,
  compact = false,
  idPrefix = "loan",
  errors = {},
  disabled = false,
}: LoanFormProps) {
  const [open, setOpen] = useState<Record<string, boolean>>({
    "Applicant Profile": true,
    "Loan Information": !compact,
    "Asset Details": !compact,
  });

  const set = <K extends keyof LoanApplication>(
    key: K,
    next: LoanApplication[K],
  ) => onChange({ ...value, [key]: next });

  return (
    <fieldset disabled={disabled} className={`loan-form ${compact ? "compact" : ""}`}>
      {groups.map((group) => {
        const expanded = !compact || open[group.title] || group.fields.some((field) => errors[field.key]);
        return (
          <section className="form-group" key={group.title}>
            <button
              className="form-group-heading"
              type="button"
              onClick={() =>
                compact &&
                setOpen((current) => ({
                  ...current,
                  [group.title]: !current[group.title],
                }))
              }
              aria-expanded={expanded}
            >
              <span>
                <strong>{group.title}</strong>
                <small>{group.description}</small>
              </span>
              {compact && (
                <ChevronDown
                  size={16}
                  className={expanded ? "rotate" : ""}
                  aria-hidden="true"
                />
              )}
            </button>
            {expanded && (
              <div className="form-grid section-enter">
                {group.fields.map((field) => {
                  if (field.key === "education") {
                    const id = `${idPrefix}-education`;
                    return (
                      <div className="field" key={field.key}>
                        <label htmlFor={id}>{field.label}</label>
                        <select
                          id={id}
                          value={value.education}
                          onChange={(event) =>
                            set(
                              "education",
                              event.target.value as LoanApplication["education"],
                            )
                          }
                          aria-invalid={Boolean(errors.education)}
                          aria-describedby={`${id}-help`}
                        >
                          <option value="">Select education</option>
                          <option>Graduate</option>
                          <option>Not Graduate</option>
                        </select>
                        <span id={`${id}-help`} className={`field-message ${errors.education ? "error" : ""}`}>
                          {errors.education || "\u00A0"}
                        </span>
                      </div>
                    );
                  }
                  if (field.key === "self_employed") {
                    const id = `${idPrefix}-self-employed`;
                    return (
                      <div className="field" key={field.key}>
                        <label htmlFor={id}>{field.label}</label>
                        <select
                          id={id}
                          value={value.self_employed}
                          onChange={(event) =>
                            set(
                              "self_employed",
                              event.target
                                .value as LoanApplication["self_employed"],
                            )
                          }
                          aria-invalid={Boolean(errors.self_employed)}
                          aria-describedby={`${id}-help`}
                        >
                          <option value="">Select status</option>
                          <option>Yes</option>
                          <option>No</option>
                        </select>
                        <span id={`${id}-help`} className={`field-message ${errors.self_employed ? "error" : ""}`}>
                          {errors.self_employed || "\u00A0"}
                        </span>
                      </div>
                    );
                  }
                  return (
                    <NumericField
                      key={field.key}
                      field={field}
                      value={value[field.key]}
                      onChange={(next) => set(field.key, next)}
                      idPrefix={idPrefix}
                      error={errors[field.key]}
                    />
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      {!compact && (
        <div className="data-note">
          <Info size={15} aria-hidden="true" />
          <span>
            Enter financial values in dataset units. Historical records include negative
            residential asset values. This form requires nonnegative asset values.
          </span>
        </div>
      )}
    </fieldset>
  );
}
