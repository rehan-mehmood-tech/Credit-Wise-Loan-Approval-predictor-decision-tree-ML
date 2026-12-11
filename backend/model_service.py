import json
import math
import warnings
from pathlib import Path

import joblib
import pandas as pd
import sklearn
from sklearn.compose import ColumnTransformer
from sklearn.exceptions import InconsistentVersionWarning
from sklearn.metrics import (
    accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.tree import DecisionTreeClassifier

from .data_service import ROOT, load_dataset, summarize
from .schemas import (
    CATEGORIES, FEATURES, NUMERICS, TARGET_MAPPING, ConfusionMatrix, DecisionTree,
    DistributionWarning, FeatureImportance, LoanApplication, ModelInfo, ModelMetrics,
    NumericRange, Prediction, Probabilities, TreeNode,
)

DISCLAIMER = (
    "For education only. Class estimates are proportions in the fitted tree leaf. "
    "They are uncalibrated for real lending decisions."
)
CLASS_LABELS = {value: label for label, value in TARGET_MAPPING.items()}
TREE_DISPLAY_DEPTH = 3


class CreditWiseModel:
    def __init__(self, root: Path = ROOT):
        metadata = json.loads((root / "model_metadata.json").read_text(encoding="utf-8"))
        if metadata["sklearn_version"] != sklearn.__version__:
            raise ValueError("Installed scikit-learn version differs from the saved model version")
        self.dataset = load_dataset(root / "loan_approval_dataset.csv")
        # Only the checked-in artifact is deserialized.
        with warnings.catch_warnings():
            warnings.simplefilter("error", InconsistentVersionWarning)
            self.pipeline = joblib.load(root / "creditwise_pipeline.pkl")
        self.verify_pipeline(metadata)
        metrics, self.confusion, train_size, test_size = self.evaluate(metadata)
        self.info = ModelInfo(
            algorithm=metadata["algorithm"],
            sklearn_version=sklearn.__version__,
            dataset=summarize(self.dataset, train_size, test_size),
            features=FEATURES,
            target_mapping=TARGET_MAPPING,
            metrics=metrics,
            best_parameters=metadata["best_parameters"],
            numeric_ranges={
                key: NumericRange.model_validate(value) for key, value in metadata["numeric_ranges"].items()
            },
            categorical_options=CATEGORIES,
        )
        self.importance = self.feature_importance()
        self.tree = self.tree_summary()

    def verify_pipeline(self, metadata: dict) -> None:
        if not isinstance(self.pipeline, Pipeline):
            raise ValueError("Model artifact must be a fitted Pipeline")
        self.preprocessor = self.pipeline.named_steps["preprocessor"]
        self.classifier = self.pipeline.named_steps["classifier"]
        if not isinstance(self.preprocessor, ColumnTransformer) or not isinstance(
            self.classifier, DecisionTreeClassifier
        ):
            raise ValueError("Model artifact has unexpected pipeline steps")
        encoder = self.preprocessor.named_transformers_["cat"]
        if not isinstance(encoder, OneHotEncoder):
            raise ValueError("Model artifact must use the fitted categorical encoder")
        if (
            list(self.pipeline.feature_names_in_) != FEATURES
            or metadata["features"] != FEATURES
            or metadata["target"] != "loan_status"
            or metadata["target_mapping"] != TARGET_MAPPING
            or set(self.pipeline.classes_) != set(CLASS_LABELS)
            or metadata["categorical_options"] != CATEGORIES
            or self.preprocessor.transformers[1] != ("num", "passthrough", NUMERICS)
            or any(
                self.pipeline.get_params()[key] != value
                for key, value in metadata["best_parameters"].items()
            )
        ):
            raise ValueError("Model artifact and metadata disagree on the training contract")
        self.transformed_features = [
            (column, str(category))
            for column, options in zip(encoder.feature_names_in_, encoder.categories_, strict=True)
            for category in options
        ] + [(column, None) for column in NUMERICS]
        if (
            {column: list(options) for column, options in
             zip(encoder.feature_names_in_, encoder.categories_, strict=True)} != CATEGORIES
            or len(self.transformed_features) != self.classifier.n_features_in_
        ):
            raise ValueError("Fitted preprocessing does not match the documented features")

    def evaluate(self, metadata: dict) -> tuple[ModelMetrics, ConfusionMatrix, int, int]:
        target = self.dataset["loan_status"].map(TARGET_MAPPING)
        train, test, _, truth = train_test_split(
            self.dataset[FEATURES], target, test_size=0.20, random_state=42, stratify=target
        )
        if (len(self.dataset), len(train), len(test)) != (
            metadata["dataset_rows"], metadata["training_rows"], metadata["testing_rows"]
        ):
            raise ValueError("Dataset does not match the notebook split sizes")
        for column in NUMERICS:
            if metadata["numeric_ranges"][column] != {
                "min": float(train[column].min()), "max": float(train[column].max())
            }:
                raise ValueError("Training feature ranges differ from model metadata")

        predicted = self.pipeline.predict(test)
        approved_index = list(self.pipeline.classes_).index(TARGET_MAPPING["Approved"])
        approved_probability = self.pipeline.predict_proba(test)[:, approved_index]
        scores = {
            "accuracy": accuracy_score(truth, predicted),
            "precision": precision_score(truth, predicted, pos_label=1),
            "recall": recall_score(truth, predicted, pos_label=1),
            "f1": f1_score(truth, predicted, pos_label=1),
            "roc_auc": roc_auc_score(truth, approved_probability),
        }
        if not all(math.isclose(value, metadata["metrics"][key], abs_tol=1e-12, rel_tol=0)
                   for key, value in scores.items()):
            raise ValueError("Saved model metrics could not be reproduced on the notebook holdout")

        tn, fp, fn, tp = confusion_matrix(truth, predicted, labels=[0, 1]).ravel()
        verified_metrics = metadata["metrics"].copy()
        verified_metrics["f1_score"] = verified_metrics.pop("f1")
        return ModelMetrics(**verified_metrics), ConfusionMatrix(
            true_approved=int(tp), false_approved=int(fp), true_rejected=int(tn), false_rejected=int(fn)
        ), len(train), len(test)

    def probabilities(self, values) -> Probabilities:
        return Probabilities(**{
            CLASS_LABELS[int(label)]: float(probability)
            for label, probability in zip(self.pipeline.classes_, values, strict=True)
        })

    def predict(self, applications: list[LoanApplication]) -> list[Prediction]:
        frame = pd.DataFrame([application.model_dump() for application in applications], columns=FEATURES)
        classes = self.pipeline.predict(frame)
        probabilities = self.pipeline.predict_proba(frame)
        results = []
        for application, label, probability in zip(applications, classes, probabilities, strict=True):
            warnings = []
            for feature, limits in self.info.numeric_ranges.items():
                value = getattr(application, feature)
                if not limits.min <= value <= limits.max:
                    warnings.append(DistributionWarning(feature=feature, value=value, **limits.model_dump()))
            results.append(Prediction(
                predicted_class=int(label), status=CLASS_LABELS[int(label)],
                probabilities=self.probabilities(probability), application=application,
                warnings=warnings, disclaimer=DISCLAIMER,
            ))
        return results

    def feature_importance(self) -> list[FeatureImportance]:
        totals = dict.fromkeys(FEATURES, 0.0)
        for (feature, _), importance in zip(
            self.transformed_features, self.classifier.feature_importances_, strict=True
        ):
            totals[feature] += float(importance)
        return [
            FeatureImportance(feature=feature, importance=importance)
            for feature, importance in sorted(totals.items(), key=lambda item: -item[1])
        ]

    def tree_summary(self) -> DecisionTree:
        tree = self.classifier.tree_

        def visit(node_id: int, depth: int) -> TreeNode:
            leaf = tree.children_left[node_id] == tree.children_right[node_id]
            feature, category = (None, None) if leaf else self.transformed_features[tree.feature[node_id]]
            truncated = not leaf and depth == TREE_DISPLAY_DEPTH
            children = [] if leaf or truncated else [
                visit(int(child), depth + 1)
                for child in (tree.children_left[node_id], tree.children_right[node_id])
            ]
            return TreeNode(
                id=node_id, feature=feature, category=category,
                threshold=None if leaf else float(tree.threshold[node_id]),
                samples=int(tree.n_node_samples[node_id]),
                probabilities=self.probabilities(tree.value[node_id, 0]),
                children=children, truncated=truncated,
            )

        return DecisionTree(
            depth=tree.max_depth, node_count=tree.node_count,
            displayed_depth=min(TREE_DISPLAY_DEPTH, tree.max_depth), root=visit(0, 0),
        )
