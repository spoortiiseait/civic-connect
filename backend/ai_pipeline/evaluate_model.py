"""
Evaluation script computing Precision, Recall, mAP@50, mAP@50-95, and Confusion Matrix
on the held-out test split using Ultralytics validation.

Usage:
    python -m ai_pipeline.evaluate_model --weights ./ai_pipeline/weights/civic_yolov8n.pt --data ./datasets/yolo_civic/data.yaml
"""

import argparse
import json
from pathlib import Path


def evaluate(weights_path: Path, data_yaml: Path, split: str = "test") -> dict:
    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise RuntimeError("Install ultralytics via ai_pipeline/requirements-ai.txt to evaluate.") from exc

    if not weights_path.exists():
        raise FileNotFoundError(f"Model weights not found: {weights_path}")
    if not data_yaml.exists():
        raise FileNotFoundError(f"Dataset YAML not found: {data_yaml}")

    model = YOLO(str(weights_path))
    metrics = model.val(data=str(data_yaml), split=split, imgsz=640)

    cm = metrics.confusion_matrix.matrix.tolist() if getattr(metrics, "confusion_matrix", None) else []
    report = {
        "weights": str(weights_path),
        "split": split,
        "precision": round(float(metrics.box.mp), 4),
        "recall": round(float(metrics.box.mr), 4),
        "map50": round(float(metrics.box.map50), 4),
        "map50_95": round(float(metrics.box.map), 4),
        "confusion_matrix": cm,
    }

    out_path = Path(__file__).resolve().parent / "evaluation_report.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description="Evaluate trained Civic Connect YOLOv8n model.")
    parser.add_argument("--weights", type=Path, required=True)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--split", type=str, default="test")
    args = parser.parse_args()
    print(json.dumps(evaluate(args.weights, args.data, args.split), indent=2))


if __name__ == "__main__":
    main()
