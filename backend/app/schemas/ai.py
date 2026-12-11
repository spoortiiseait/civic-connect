from typing import Dict, List, Optional
from pydantic import BaseModel


class VisualMetrics(BaseModel):
    width: int
    height: int
    mean_brightness: float
    contrast_std: float
    edge_density: float
    road_texture_roughness: float = 0.0
    dark_depression_score: float = 0.0
    specular_smoothness_score: float = 0.0
    dark_surface_ratio: float
    warm_light_ratio: float
    clutter_hue_ratio: float
    water_hue_ratio: float


class DetectionBox(BaseModel):
    class_id: int
    class_name: str
    confidence: float
    bbox: List[float]


class AIAnalysisResult(BaseModel):
    predicted_category: str
    confidence: Optional[float] = None
    preliminary_score: float = 0.0
    uncertain: bool = False
    alternative_category: Optional[str] = None
    severity: str
    severity_score: float
    suggested_priority: str
    suggested_department: str
    detection_source: str = "opencv_preliminary_heuristic"
    is_preliminary: bool = True
    is_demo_prediction: bool = True
    yolo_weights_loaded: bool = False
    engine_mode: str = "OpenCV Spatial/Texture Preliminary Analyzer (No Trained YOLO Weights)"
    disclaimer: str
    reasoning: List[str]
    detections: List[DetectionBox] = []
    visual_metrics: Optional[VisualMetrics] = None
    architecture_note: str
    extra: Optional[Dict[str, str]] = None
