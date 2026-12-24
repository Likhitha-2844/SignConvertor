"""Thread-safe lazy model loader with hot-reload & rollback support."""
import json
import threading
from pathlib import Path
from typing import Tuple

import numpy as np
from django.conf import settings

from .features import N_FEATURES, SEQ_LEN, normalize_sequence

_lock = threading.Lock()
_cache = {
    "alphabet": {"model": None, "labels": None, "version": None, "record_id": None, "error": None},
    "word": {"model": None, "labels": None, "version": None, "record_id": None, "error": None},
}


def invalidate_model_cache(model_type: str | None = None):
    """Clear cached model(s) so the next request loads the newly active version."""
    with _lock:
        targets = [model_type] if model_type in _cache else list(_cache.keys())
        for t in targets:
            _cache[t] = {"model": None, "labels": None, "version": None, "record_id": None, "error": None}


def get_model_status(model_type: str) -> dict:
    """Inspect whether an active trained model exists and is loadable."""
    from signs.models import ModelTrainingRecord

    record = (
        ModelTrainingRecord.objects.filter(
            model_type=model_type, status="completed", is_active=True
        )
        .order_by("-activated_at", "-created_at")
        .first()
    )
    if not record:
        return {
            "available": False,
            "model_type": model_type,
            "status": "awaiting_training",
            "version": None,
            "num_classes": 0,
            "labels": [],
            "test_accuracy": None,
            "val_accuracy": None,
            "macro_f1": None,
            "message": (
                "No trained ISL word model is active yet. Collect genuine gesture samples and train the model in the Admin Dashboard."
                if model_type == "word"
                else "No trained alphabet model is active yet. Train the alphabet model in the Admin Dashboard."
            ),
        }

    model_file = Path(settings.MODELS_STORE_DIR) / record.model_path
    labels_file = Path(settings.MODELS_STORE_DIR) / record.labels_path
    files_exist = model_file.exists() and labels_file.exists()
    labels = record.class_labels or []
    if not labels and labels_file.exists():
        try:
            labels = json.loads(labels_file.read_text(encoding="utf-8"))
        except Exception:
            labels = []

    return {
        "available": files_exist,
        "model_type": model_type,
        "status": "ready" if files_exist else "missing_files",
        "version": record.version,
        "record_id": record.id,
        "num_classes": len(labels) or record.num_classes,
        "labels": labels,
        "test_accuracy": record.test_accuracy,
        "val_accuracy": record.val_accuracy,
        "macro_f1": record.macro_f1,
        "activated_at": record.activated_at.isoformat() if record.activated_at else None,
        "message": "Model ready for live recognition." if files_exist else "Model files missing on disk.",
    }


def _load_active_model(model_type: str) -> Tuple[object, list[str], str]:
    from signs.models import ModelTrainingRecord

    record = (
        ModelTrainingRecord.objects.filter(
            model_type=model_type, status="completed", is_active=True
        )
        .order_by("-activated_at", "-created_at")
        .first()
    )
    if not record:
        raise FileNotFoundError(
            f"No active trained {model_type} model is available yet."
        )

    with _lock:
        entry = _cache[model_type]
        if entry["model"] is not None and entry["record_id"] == record.id:
            return entry["model"], entry["labels"], entry["version"]

        model_file = Path(settings.MODELS_STORE_DIR) / record.model_path
        labels_file = Path(settings.MODELS_STORE_DIR) / record.labels_path
        if not model_file.exists() or not labels_file.exists():
            raise FileNotFoundError(f"Model artifact files for {model_type} {record.version} are missing.")

        try:
            import keras
        except ImportError as exc:
            raise RuntimeError(
                "TensorFlow/Keras is not installed in this Python environment. "
                "Install requirements.txt to enable live BiLSTM inference."
            ) from exc

        model = keras.models.load_model(str(model_file))
        labels = json.loads(labels_file.read_text(encoding="utf-8"))
        _cache[model_type] = {
            "model": model,
            "labels": labels,
            "version": record.version,
            "record_id": record.id,
            "error": None,
        }
        return model, labels, record.version


def predict_sequence(model_type: str, raw_seq: np.ndarray, threshold: float | None = None) -> dict:
    """Run BiLSTM inference on a validated (30, 126) float32 landmark sequence."""
    if raw_seq.shape != (SEQ_LEN, N_FEATURES):
        raise ValueError(f"Expected sequence shape ({SEQ_LEN}, {N_FEATURES}), got {raw_seq.shape}.")
    if threshold is None:
        threshold = float(getattr(settings, "RECOGNITION_CONFIDENCE_THRESHOLD", 0.70))

    model, labels, version = _load_active_model(model_type)
    normalized = normalize_sequence(raw_seq)
    probs = model.predict(normalized[None, :, :], verbose=0)[0]

    order = np.argsort(probs)[::-1]
    best_idx = int(order[0])
    best_conf = float(probs[best_idx])
    top_k = [
        {"label": labels[int(i)], "confidence": round(float(probs[int(i)]), 4)}
        for i in order[:5]
    ]
    return {
        "mode": model_type,
        "label": labels[best_idx],
        "confidence": round(best_conf, 4),
        "threshold": threshold,
        "accepted": best_conf >= threshold,
        "low_confidence": best_conf < threshold,
        "top_predictions": top_k,
        "model_version": version,
    }
