"""
Verified public dataset registry and label-mapping specification for Civic Connect YOLOv8n pipeline.
"""

CIVIC_CLASSES = [
    "Potholes and road damage",             # 0
    "Garbage accumulation",                 # 1
    "Broken streetlights",                  # 2
    "Drainage problems",                    # 3
    "Water leakage",                        # 4
    "Waterlogging",                         # 5
    "Sanitation problems",                  # 6
    "Damaged footpaths",                    # 7
    "Other public infrastructure problems", # 8
]

CLASS_TO_ID = {name: idx for idx, name in enumerate(CIVIC_CLASSES)}

DATASET_REGISTRY = {
    "RDD2022": {
        "name": "Multi-National Road Damage Dataset (RDD2022)",
        "url": "https://github.com/sekilab/RoadDamageDetector",
        "license": "CC BY-SA 4.0 (dataset) / MIT (reference repo)",
        "approximate_size_gb": 12.36,
        "images": 47420,
        "raw_labels": {
            "D00": "Longitudinal Crack",
            "D10": "Transverse Crack",
            "D20": "Alligator Crack",
            "D40": "Pothole",
        },
        "mapped_civic_classes": {
            "D00": "Potholes and road damage",
            "D10": "Potholes and road damage",
            "D20": "Potholes and road damage",
            "D40": "Potholes and road damage",
        },
        "suitability": "Strong coverage for Indian/global road cracks and potholes (includes India subset). Does not cover waste, streetlights, drainage, or water.",
    },
    "TACO": {
        "name": "Trash Annotations in Context (TACO)",
        "url": "https://zenodo.org/records/3354286",
        "license": "CC BY 4.0",
        "approximate_size_gb": 1.10,
        "images": 1500,
        "raw_labels": "60 fine-grained litter categories / 28 super-categories (COCO JSON)",
        "mapped_civic_classes": {
            "*": "Garbage accumulation",
        },
        "suitability": "Good coverage for street/urban litter and garbage accumulation. Does not cover road damage, waterlogging, or streetlights.",
    },
    "KAGGLE_ROBOFLOW_CIVIC": {
        "name": "Kaggle / Roboflow Universe Civic Supplements",
        "url": "https://universe.roboflow.com/",
        "license": "Varies per community project (CC BY 4.0 / MIT / ODbL — verify before commercial use)",
        "approximate_size_gb": "Varies (requires Kaggle/Roboflow account/API token)",
        "raw_labels": "Project-specific (streetlights, waterlogging, drainage, sidewalk cracks)",
        "mapped_civic_classes": {
            "pothole": "Potholes and road damage",
            "waterlogging": "Waterlogging",
            "flood": "Waterlogging",
            "water_leak": "Water leakage",
            "garbage": "Garbage accumulation",
            "streetlight": "Broken streetlights",
            "drainage": "Drainage problems",
            "footpath": "Damaged footpaths",
        },
        "suitability": "Required to fill missing classes (Broken streetlights, Drainage problems, Water leakage, Waterlogging, Sanitation problems, Damaged footpaths) absent from RDD2022 & TACO.",
    },
}
