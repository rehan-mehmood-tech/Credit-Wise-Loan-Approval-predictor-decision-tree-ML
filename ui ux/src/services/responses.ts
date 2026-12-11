import { z } from "zod";
import type { TreeNode } from "../types";

const count = z.int().nonnegative();
const probability = z.number().min(0).max(1);
const status = z.enum(["Approved", "Rejected"]);
const education = z.enum(["Graduate", "Not Graduate"]);
const employment = z.enum(["Yes", "No"]);
const application = z.object({
  no_of_dependents: count, education, self_employed: employment,
  income_annum: z.number(), loan_amount: z.number(), loan_term: count,
  cibil_score: count, residential_assets_value: z.number(),
  commercial_assets_value: z.number(), luxury_assets_value: z.number(),
  bank_asset_value: z.number(),
});
const probabilities = z.object({ Approved: probability, Rejected: probability })
  .refine((values) => Math.abs(values.Approved + values.Rejected - 1) < 1e-8);
const prediction = z.object({
  predicted_class: z.union([z.literal(0), z.literal(1)]),
  status, probabilities, application,
  warnings: z.array(z.object({
    feature: z.string(), value: z.number(), min: z.number(), max: z.number(),
  })),
  disclaimer: z.string(),
}).refine((result) => result.status === (result.predicted_class === 1 ? "Approved" : "Rejected"));
const counts = z.object({ total_records: count, approved: count, rejected: count });
const dataset = counts.extend({
  total_columns: count, input_features: count, training_records: count, testing_records: count,
  excluded_records: count, negative_residential_assets: count,
});
const rateCounts = counts.extend({
  approved_rate: z.number().nullable(), rejected_rate: z.number().nullable(),
});
const treeNode: z.ZodType<TreeNode> = z.lazy(() => z.object({
  id: count, feature: z.string().nullable(), category: z.string().nullable(),
  threshold: z.number().nullable(), samples: count, probabilities,
  children: z.array(treeNode).max(2), truncated: z.boolean(),
}));

export const responses = {
  health: z.object({ status: z.literal("ready") }),
  model_info: z.object({
    algorithm: z.literal("DecisionTreeClassifier"), sklearn_version: z.string(), dataset,
    features: z.array(z.string()).length(11), target_mapping: z.record(z.string(), count),
    metrics: z.object({
      accuracy: probability, precision: probability, recall: probability,
      f1_score: probability, roc_auc: probability, positive_class: z.literal("Approved"),
    }),
  }),
  dataset_summary: dataset,
  analytics: z.object({
    summary: counts,
    credit_score_bands: z.array(rateCounts.extend({ band: z.string() })),
    categories: z.array(rateCounts.extend({ category: z.string() })),
    amount_bands: z.array(z.object({ band: z.string(), applications: count })),
    loan_terms: z.array(z.object({ term: count, applications: count })),
    scatter: z.array(z.object({ income: z.number(), loan: z.number(), status })),
    assets: z.array(z.object({ asset: z.string(), value: z.number() })),
  }),
  importance: z.array(z.object({ feature: z.string(), importance: probability })),
  matrix: z.object({
    true_approved: count, false_approved: count, true_rejected: count, false_rejected: count,
  }),
  tree: z.object({ depth: count, node_count: count, displayed_depth: count, root: treeNode }),
  predict: prediction,
  scenarios: z.object({ baseline: prediction, scenario_a: prediction, scenario_b: prediction }),
  compare: z.object({ applicant_a: prediction, applicant_b: prediction }),
};

export const envelope = z.discriminatedUnion("ok", [
  z.object({ id: z.string(), ok: z.literal(true), data: z.unknown() }),
  z.object({
    id: z.string(), ok: z.literal(false), error: z.object({
      code: z.enum(["BACKEND_UNAVAILABLE", "INVALID_INPUT", "REQUEST_FAILED", "TIMEOUT"]),
      message: z.string(),
      fields: z.array(z.object({ field: z.string(), message: z.string() })),
    }),
  }),
]);
