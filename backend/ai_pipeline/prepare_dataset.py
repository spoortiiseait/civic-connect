"""
Reproducible dataset preparation & deduplication pipeline for Civic Connect YOLOv8n.
Converts RDD2022 XML annotations and TACO COCO JSON annotations into unified YOLO format,
removes exact (SHA-256) and near-duplicate (dHash) images across splits, and generates data.yaml.

Usage:
    python -m ai_pipeline.prepare_dataset --raw-dir ./datasets/raw --out-dir ./datasets/yolo_civic
"""

import argparse
import hashlib
import json
import random
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import yaml

from ai_pipeline.dataset_registry import CIVIC_CLASSES, CLASS_TO_ID


def compute_sha256(file_path: Path) -> str:
    h = hashlib.sha256()
    with file_path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def compute_dhash(image_path: Path, hash_size: int = 8) -> str:
    img = cv2.imread(str(image_path), cv2.IMREAD_GRAYSCALE)
    if img is None:
        return ""
    resized = cv2.resize(img, (hash_size + 1, hash_size))
    diff = resized[:, 1:] > resized[:, :-1]
    bits = "".join("1" if v else "0" for v in diff.flatten())
    return f"{int(bits, 2):016x}"


def convert_rdd2022_xml_to_yolo(xml_path: Path) -> List[str]:
    tree = ET.parse(xml_path)
    root = tree.getroot()
    size = root.find("size")
    if size is None:
        return []
    width = float(size.findtext("width", "0"))
    height = float(size.findtext("height", "0"))
    if width <= 0 or height <= 0:
        return []

    label_map = {
        "D00": CLASS_TO_ID["Potholes and road damage"],
        "D10": CLASS_TO_ID["Potholes and road damage"],
        "D20": CLASS_TO_ID["Potholes and road damage"],
        "D40": CLASS_TO_ID["Potholes and road damage"],
    }

    lines = []
    for obj in root.findall("object"):
        name = (obj.findtext("name") or "").strip()
        if name not in label_map:
            continue
        bnd = obj.find("bndbox")
        if bnd is None:
            continue
        xmin = float(bnd.findtext("xmin", "0"))
        ymin = float(bnd.findtext("ymin", "0"))
        xmax = float(bnd.findtext("xmax", "0"))
        ymax = float(bnd.findtext("ymax", "0"))
        cx = max(0.0, min(1.0, ((xmin + xmax) / 2.0) / width))
        cy = max(0.0, min(1.0, ((ymin + ymax) / 2.0) / height))
        bw = max(0.0, min(1.0, (xmax - xmin) / width))
        bh = max(0.0, min(1.0, (ymax - ymin) / height))
        if bw > 0.005 and bh > 0.005:
            lines.append(f"{label_map[name]} {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}")
    return lines


def convert_taco_coco_to_yolo(annotations_json: Path) -> Dict[str, List[str]]:
    data = json.loads(annotations_json.read_text(encoding="utf-8"))
    images_by_id = {img["id"]: img for img in data.get("images", [])}
    garbage_cls = CLASS_TO_ID["Garbage accumulation"]

    per_file: Dict[str, List[str]] = {}
    for ann in data.get("annotations", []):
        img_info = images_by_id.get(ann["image_id"])
        if not img_info:
            continue
        w = float(img_info.get("width", 0))
        h = float(img_info.get("height", 0))
        bbox = ann.get("bbox", [])
        if w <= 0 or h <= 0 or len(bbox) != 4:
            continue
        x, y, bw, bh = bbox
        cx = max(0.0, min(1.0, (x + bw / 2.0) / w))
        cy = max(0.0, min(1.0, (y + bh / 2.0) / h))
        nw = max(0.0, min(1.0, bw / w))
        nh = max(0.0, min(1.0, bh / h))
        if nw > 0.005 and nh > 0.005:
            fname = img_info["file_name"]
            per_file.setdefault(fname, []).append(
                f"{garbage_cls} {cx:.6f} {cy:.6f} {nw:.6f} {nh:.6f}"
            )
    return per_file


def prepare_splits(
    samples: List[Tuple[Path, List[str]]],
    out_dir: Path,
    seed: int = 42,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
) -> dict:
    """
    Deduplicates samples using SHA-256 and perceptual dHash, splits into train/val/test,
    copies images + writes YOLO .txt labels, and writes data.yaml.
    """
    seen_sha = set()
    seen_dhash = set()
    unique_samples: List[Tuple[Path, List[str]]] = []
    duplicates_removed = 0

    for img_path, label_lines in samples:
        if not img_path.exists() or not label_lines:
            continue
        sha = compute_sha256(img_path)
        dh = compute_dhash(img_path)
        if sha in seen_sha or (dh and dh in seen_dhash):
            duplicates_removed += 1
            continue
        seen_sha.add(sha)
        if dh:
            seen_dhash.add(dh)
        unique_samples.append((img_path, label_lines))

    rng = random.Random(seed)
    rng.shuffle(unique_samples)

    n = len(unique_samples)
    n_train = int(n * train_ratio)
    n_val = int(n * val_ratio)

    splits = {
        "train": unique_samples[:n_train],
        "val": unique_samples[n_train : n_train + n_val],
        "test": unique_samples[n_train + n_val :],
    }

    for split_name, items in splits.items():
        img_out = out_dir / "images" / split_name
        lbl_out = out_dir / "labels" / split_name
        img_out.mkdir(parents=True, exist_ok=True)
        lbl_out.mkdir(parents=True, exist_ok=True)
        for idx, (src_img, lines) in enumerate(items):
            stem = f"{split_name}_{idx:06d}_{src_img.stem}"
            shutil.copy2(src_img, img_out / f"{stem}{src_img.suffix.lower()}")
            (lbl_out / f"{stem}.txt").write_text("\n".join(lines), encoding="utf-8")

    data_yaml = {
        "path": str(out_dir.resolve()),
        "train": "images/train",
        "val": "images/val",
        "test": "images/test",
        "names": {idx: name for idx, name in enumerate(CIVIC_CLASSES)},
    }
    (out_dir / "data.yaml").write_text(yaml.safe_dump(data_yaml, sort_keys=False), encoding="utf-8")

    return {
        "total_unique": n,
        "duplicates_removed": duplicates_removed,
        "train": len(splits["train"]),
        "val": len(splits["val"]),
        "test": len(splits["test"]),
        "data_yaml": str((out_dir / "data.yaml").resolve()),
    }


def main():
    parser = argparse.ArgumentParser(description="Prepare deduplicated YOLO civic dataset.")
    parser.add_argument("--rdd-dir", type=Path, default=None, help="Path to RDD2022 subset folder containing images/ and annotations/xmls/")
    parser.add_argument("--taco-json", type=Path, default=None, help="Path to TACO annotations.json")
    parser.add_argument("--taco-images", type=Path, default=None, help="Root folder containing TACO images")
    parser.add_argument("--out-dir", type=Path, required=True, help="Output YOLO dataset directory")
    args = parser.parse_args()

    samples: List[Tuple[Path, List[str]]] = []

    if args.rdd_dir and args.rdd_dir.exists():
        for xml_file in args.rdd_dir.rglob("*.xml"):
            lines = convert_rdd2022_xml_to_yolo(xml_file)
            if not lines:
                continue
            for ext in (".jpg", ".jpeg", ".png"):
                candidate = xml_file.parent.parent / "images" / f"{xml_file.stem}{ext}"
                if candidate.exists():
                    samples.append((candidate, lines))
                    break

    if args.taco_json and args.taco_json.exists() and args.taco_images:
        per_file = convert_taco_coco_to_yolo(args.taco_json)
        for rel_name, lines in per_file.items():
            candidate = args.taco_images / rel_name
            if candidate.exists():
                samples.append((candidate, lines))

    summary = prepare_splits(samples, args.out_dir)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
