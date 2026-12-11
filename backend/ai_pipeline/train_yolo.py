"""
Reproducible YOLOv8n training & ONNX export script for Civic Connect.
Intended to run on free GPU environments (e.g., Google Colab T4) or CPU for small subsets.

Usage:
    python -m ai_pipeline.train_yolo --data ./datasets/yolo_civic/data.yaml --epochs 50 --batch 16
"""

import argparse
import shutil
from pathlib import Path


def train(data_yaml: Path, epochs: int = 50, imgsz: int = 640, batch: int = 8, device: str = "cpu") -> None:
    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise RuntimeError(
            "The 'ultralytics' package is required for YOLO training. "
            "Install optional AI dependencies via: pip install -r ai_pipeline/requirements-ai.txt"
        ) from exc

    if not data_yaml.exists():
        raise FileNotFoundError(f"Dataset YAML not found: {data_yaml}")

    weights_dir = Path(__file__).resolve().parent / "weights"
    weights_dir.mkdir(parents=True, exist_ok=True)

    model = YOLO("yolov8n.pt")
    results = model.train(
        data=str(data_yaml),
        epochs=epochs,
        imgsz=imgsz,
        batch=batch,
        device=device,
        workers=2,
        project=str(Path(__file__).resolve().parent / "runs"),
        name="civic_yolov8n",
        exist_ok=True,
        patience=15,
    )

    best_pt = Path(results.save_dir) / "weights" / "best.pt"
    if best_pt.exists():
        target_pt = weights_dir / "civic_yolov8n.pt"
        shutil.copy2(best_pt, target_pt)
        best_model = YOLO(str(target_pt))
        exported_onnx = best_model.export(format="onnx", imgsz=imgsz, opset=12, simplify=True)
        shutil.copy2(exported_onnx, weights_dir / "civic_yolov8n.onnx")
        print(f"Saved PyTorch weights to {target_pt} and ONNX weights to {weights_dir / 'civic_yolov8n.onnx'}")


def main():
    parser = argparse.ArgumentParser(description="Train YOLOv8n on Civic Connect dataset.")
    parser.add_argument("--data", type=Path, required=True, help="Path to data.yaml")
    parser.add_argument("--epochs", type=int, default=50)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=8)
    parser.add_argument("--device", type=str, default="cpu", help="'0' for GPU / Google Colab T4, 'cpu' for laptop")
    args = parser.parse_args()
    train(args.data, args.epochs, args.imgsz, args.batch, args.device)


if __name__ == "__main__":
    main()
