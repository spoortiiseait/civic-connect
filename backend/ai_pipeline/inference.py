"""
Lightweight CPU-friendly YOLOv8n inference engine supporting ONNX Runtime (.onnx) and PyTorch (.pt).
Never fabricates detections when no trained weights file is present.
"""

from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np

from ai_pipeline.dataset_registry import CIVIC_CLASSES

WEIGHTS_DIR = Path(__file__).resolve().parent / "weights"
DEFAULT_ONNX = WEIGHTS_DIR / "civic_yolov8n.onnx"
DEFAULT_PT = WEIGHTS_DIR / "civic_yolov8n.pt"


def _letterbox(img: np.ndarray, new_shape: int = 640) -> Tuple[np.ndarray, float, Tuple[int, int]]:
    h, w = img.shape[:2]
    scale = min(new_shape / h, new_shape / w)
    nh, nw = int(round(h * scale)), int(round(w * scale))
    resized = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LINEAR)
    canvas = np.full((new_shape, new_shape, 3), 114, dtype=np.uint8)
    top = (new_shape - nh) // 2
    left = (new_shape - nw) // 2
    canvas[top : top + nh, left : left + nw] = resized
    return canvas, scale, (left, top)


class YOLOv8Detector:
    def __init__(self) -> None:
        self.backend: Optional[str] = None
        self.session: Any = None
        self.pt_model: Any = None
        self.weights_path: Optional[Path] = None
        self.weights_loaded: bool = False
        self._try_load()

    def _try_load(self) -> None:
        if DEFAULT_ONNX.exists():
            try:
                import onnxruntime as ort  # type: ignore

                self.session = ort.InferenceSession(
                    str(DEFAULT_ONNX), providers=["CPUExecutionProvider"]
                )
                self.backend = "onnxruntime"
                self.weights_path = DEFAULT_ONNX
                self.weights_loaded = True
                return
            except Exception:
                pass

        if DEFAULT_PT.exists():
            try:
                from ultralytics import YOLO  # type: ignore

                self.pt_model = YOLO(str(DEFAULT_PT))
                self.backend = "ultralytics"
                self.weights_path = DEFAULT_PT
                self.weights_loaded = True
                return
            except Exception:
                pass

    def get_status(self) -> dict:
        return {
            "architecture": "YOLOv8n (ONNX / PyTorch Ready)",
            "weights_loaded": self.weights_loaded,
            "inference_backend": self.backend or "none",
            "weights_file": str(self.weights_path.name) if self.weights_path else None,
            "active_mode": (
                f"Trained YOLOv8n ({self.backend})"
                if self.weights_loaded
                else "OpenCV Spatial/Texture Preliminary Analyzer (No Trained Weights)"
            ),
            "expected_classes": CIVIC_CLASSES,
        }

    def predict(self, bgr_image: np.ndarray, conf_threshold: float = 0.30, iou_threshold: float = 0.45) -> List[Dict[str, Any]]:
        if not self.weights_loaded:
            return []

        if self.backend == "ultralytics" and self.pt_model is not None:
            results = self.pt_model.predict(bgr_image, conf=conf_threshold, iou=iou_threshold, verbose=False)
            detections = []
            for r in results:
                for box in r.boxes:
                    cls_id = int(box.cls[0])
                    conf = float(box.conf[0])
                    x1, y1, x2, y2 = [round(float(v), 1) for v in box.xyxy[0].tolist()]
                    cls_name = CIVIC_CLASSES[cls_id] if 0 <= cls_id < len(CIVIC_CLASSES) else str(cls_id)
                    detections.append({
                        "class_id": cls_id,
                        "class_name": cls_name,
                        "confidence": round(conf, 4),
                        "bbox": [x1, y1, x2, y2],
                    })
            detections.sort(key=lambda d: d["confidence"], reverse=True)
            return detections

        if self.backend == "onnxruntime" and self.session is not None:
            orig_h, orig_w = bgr_image.shape[:2]
            canvas, scale, (pad_x, pad_y) = _letterbox(bgr_image, 640)
            rgb = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
            tensor = np.transpose(rgb, (2, 0, 1))[None, ...]
            input_name = self.session.get_inputs()[0].name
            outputs = self.session.run(None, {input_name: tensor})[0]
            preds = np.squeeze(outputs, axis=0).T  # shape (8400, 4 + num_classes)

            boxes, scores, class_ids = [], [], []
            for row in preds:
                cls_scores = row[4:]
                cls_id = int(np.argmax(cls_scores))
                conf = float(cls_scores[cls_id])
                if conf < conf_threshold:
                    continue
                cx, cy, w, h = row[:4]
                x1 = max(0.0, (cx - w / 2 - pad_x) / scale)
                y1 = max(0.0, (cy - h / 2 - pad_y) / scale)
                bw = w / scale
                bh = h / scale
                boxes.append([float(x1), float(y1), float(bw), float(bh)])
                scores.append(conf)
                class_ids.append(cls_id)

            if not boxes:
                return []
            indices = cv2.dnn.NMSBoxes(boxes, scores, conf_threshold, iou_threshold)
            detections = []
            for idx in np.array(indices).flatten():
                x, y, bw, bh = boxes[idx]
                cid = class_ids[idx]
                cls_name = CIVIC_CLASSES[cid] if 0 <= cid < len(CIVIC_CLASSES) else str(cid)
                detections.append({
                    "class_id": cid,
                    "class_name": cls_name,
                    "confidence": round(scores[idx], 4),
                    "bbox": [round(x, 1), round(y, 1), round(min(orig_w, x + bw), 1), round(min(orig_h, y + bh), 1)],
                })
            detections.sort(key=lambda d: d["confidence"], reverse=True)
            return detections

        return []


yolo_detector = YOLOv8Detector()
