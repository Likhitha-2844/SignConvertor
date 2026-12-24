"""BiLSTM training, validation, versioning, activation, and rollback pipeline.

Supports two completely independent models:
  1. Alphabet BiLSTM Model (model_type='alphabet')
  2. ISL Word BiLSTM Model (model_type='word')

Safety guarantees:
- Only uses actual validated .npy files linked in the database.
- Never fabricates samples or accuracy.
- Uses recording session IDs (when present) to prevent train/val/test leakage.
- Handles class imbalance with balanced class weights.
- Applies mild landmark jitter/scale augmentation on the training split ONLY.
- Reloads and sanity-checks the saved model before marking completed.
- Never replaces an active working model if training fails.
"""
import json
import shutil
import threading
import traceback
from collections import Counter
from datetime import datetime
from pathlib import Path

import numpy as np
from django.conf import settings
from django.utils import timezone

from .features import N_FEATURES, PREPROCESSING_VERSION, SEQ_LEN, normalize_sequence, validate_landmark_array
from .inference import invalidate_model_cache

MIN_SAMPLES_PER_CLASS = 5
MIN_CLASSES = 2

_training_locks = {
    "alphabet": threading.Lock(),
    "word": threading.Lock(),
}


def is_training_running(model_type: str) -> bool:
    return _training_locks[model_type].locked()


def _build_bilstm_model(num_classes: int, model_type: str):
    import keras
    from keras import layers

    units_1 = 64 if model_type == "alphabet" else 96
    units_2 = 64 if model_type == "alphabet" else 64
    dense_units = 64 if model_type == "alphabet" else 96

    model = keras.Sequential(
        [
            layers.Input(shape=(SEQ_LEN, N_FEATURES)),
            layers.Bidirectional(layers.LSTM(units_1, return_sequences=True)),
            layers.Dropout(0.3),
            layers.Bidirectional(layers.LSTM(units_2)),
            layers.Dropout(0.3),
            layers.Dense(dense_units, activation="relu"),
            layers.Dropout(0.25),
            layers.Dense(num_classes, activation="softmax"),
        ],
        name=f"signconnect_{model_type}_bilstm",
    )
    model.compile(
        optimizer=keras.optimizers.Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def _augment_training_data(X_train: np.ndarray, y_train: np.ndarray, seed: int = 42):
    """Apply light, realistic jitter & scale variation strictly to training samples."""
    rng = np.random.default_rng(seed)
    X_aug = []
    y_aug = []
    for x, label in zip(X_train, y_train):
        present = x != 0
        # Slight Gaussian landmark jitter
        jitter = rng.normal(0.0, 0.012, size=x.shape).astype(np.float32)
        x1 = x.copy()
        x1[present] += jitter[present]
        # Slight scale variation
        scale = float(rng.uniform(0.94, 1.06))
        x1[present] *= scale
        X_aug.append(x1)
        y_aug.append(label)
    return (
        np.concatenate([X_train, np.asarray(X_aug, dtype=np.float32)], axis=0),
        np.concatenate([y_train, np.asarray(y_aug, dtype=y_train.dtype)], axis=0),
    )


def _split_dataset(X: np.ndarray, y: np.ndarray, sessions: list[str], num_classes: int):
    """Split into train / val / test sets while minimizing recording-session leakage."""
    from sklearn.model_selection import GroupShuffleSplit, train_test_split

    unique_sessions = set(s for s in sessions if s)
    can_group_split = False
    if len(unique_sessions) >= 6:
        # Check if every class appears in at least 3 distinct sessions
        class_sessions = {c: set() for c in range(num_classes)}
        for lbl, sess in zip(y, sessions):
            if sess:
                class_sessions[int(lbl)].add(sess)
        if all(len(s) >= 3 for s in class_sessions.values()):
            can_group_split = True

    if can_group_split:
        gss1 = GroupShuffleSplit(n_splits=1, test_size=0.30, random_state=42)
        train_idx, temp_idx = next(gss1.split(X, y, groups=sessions))
        temp_sessions = [sessions[i] for i in temp_idx]
        gss2 = GroupShuffleSplit(n_splits=1, test_size=0.50, random_state=42)
        val_rel, test_rel = next(gss2.split(X[temp_idx], y[temp_idx], groups=temp_sessions))
        val_idx = temp_idx[val_rel]
        test_idx = temp_idx[test_rel]
        strategy = "session_grouped_70_15_15"
        return (
            X[train_idx], y[train_idx],
            X[val_idx], y[val_idx],
            X[test_idx], y[test_idx],
            strategy,
        )

    # Stratified split for balanced per-class representation
    counts = Counter(int(c) for c in y)
    min_count = min(counts.values())
    if min_count >= 7:
        X_tr, X_tmp, y_tr, y_tmp = train_test_split(
            X, y, test_size=0.30, stratify=y, random_state=42
        )
        X_val, X_te, y_val, y_te = train_test_split(
            X_tmp, y_tmp, test_size=0.50, stratify=y_tmp, random_state=42
        )
        strategy = "stratified_70_15_15"
    else:
        # Small class fallback: 80/20 split and use val as test evaluation
        X_tr, X_te, y_tr, y_te = train_test_split(
            X, y, test_size=0.20, stratify=y if min_count >= 5 else None, random_state=42
        )
        X_val, y_val = X_te, y_te
        strategy = "stratified_80_20_val_shared"
    return X_tr, y_tr, X_val, y_val, X_te, y_te, strategy


def _load_samples_from_db(model_type: str):
    from signs.models import AlphabetDatasetSample, WordDatasetSample

    Model = AlphabetDatasetSample if model_type == "alphabet" else WordDatasetSample
    qs = Model.objects.filter(is_valid=True, vocabulary__active=True).order_by("label", "id")

    by_label: dict[str, list[tuple[np.ndarray, str]]] = {}
    skipped_invalid = 0
    for sample in qs:
        abs_path = Path(settings.DATASETS_DIR) / sample.file_path
        if not abs_path.exists():
            skipped_invalid += 1
            continue
        try:
            arr = np.load(str(abs_path), allow_pickle=False)
            ok, _, clean = validate_landmark_array(arr, allow_cast=True)
            if not ok or clean is None:
                skipped_invalid += 1
                continue
            by_label.setdefault(sample.label, []).append((clean, sample.session_id or ""))
        except Exception:
            skipped_invalid += 1

    labels = []
    X_list = []
    y_list = []
    sessions = []
    distribution = {}
    skipped_classes = []

    for label in sorted(by_label.keys()):
        items = by_label[label]
        distribution[label] = len(items)
        if len(items) < MIN_SAMPLES_PER_CLASS:
            skipped_classes.append({"label": label, "count": len(items)})
            continue
        idx = len(labels)
        labels.append(label)
        for arr, sess in items:
            X_list.append(normalize_sequence(arr))
            y_list.append(idx)
            sessions.append(sess)

    return (
        labels,
        np.asarray(X_list, dtype=np.float32) if X_list else np.empty((0, SEQ_LEN, N_FEATURES), dtype=np.float32),
        np.asarray(y_list, dtype=np.int32) if y_list else np.empty((0,), dtype=np.int32),
        sessions,
        distribution,
        skipped_classes,
        skipped_invalid,
    )


def create_and_run_training(
    model_type: str,
    started_by=None,
    epochs: int = 80,
    batch_size: int = 16,
    auto_activate: bool = True,
    use_augmentation: bool = True,
    background: bool = False,
):
    """Create a ModelTrainingRecord and train the BiLSTM model."""
    from signs.models import ModelTrainingRecord

    if model_type not in ("alphabet", "word"):
        raise ValueError("model_type must be 'alphabet' or 'word'.")
    if is_training_running(model_type):
        raise RuntimeError(f"Training for the {model_type} model is already in progress.")

    # Quick pre-flight check so users get immediate honest feedback
    labels, X, _, _, distribution, skipped_classes, skipped_invalid = _load_samples_from_db(model_type)
    if len(labels) < MIN_CLASSES:
        raise ValueError(
            f"Not enough genuine {model_type} training data: found {len(labels)} eligible class(es) "
            f"with >= {MIN_SAMPLES_PER_CLASS} valid samples (need at least {MIN_CLASSES} classes)."
        )

    version = datetime.now().strftime("v%Y%m%d_%H%M%S")
    record = ModelTrainingRecord.objects.create(
        model_type=model_type,
        version=version,
        status="queued",
        epochs_requested=max(5, min(int(epochs), 200)),
        batch_size=max(4, min(int(batch_size), 128)),
        total_samples=int(len(X)),
        num_classes=len(labels),
        class_labels=labels,
        class_distribution=distribution,
        architecture=(
            "BiLSTM(64) -> Dropout(0.3) -> BiLSTM(64) -> Dropout(0.3) -> Dense(64, relu) -> Dropout(0.25) -> Softmax"
            if model_type == "alphabet"
            else "BiLSTM(96) -> Dropout(0.3) -> BiLSTM(64) -> Dropout(0.3) -> Dense(96, relu) -> Dropout(0.25) -> Softmax"
        ),
        preprocessing_version=PREPROCESSING_VERSION,
        started_by=started_by,
        notes=(
            f"Skipped {len(skipped_classes)} classes below {MIN_SAMPLES_PER_CLASS} samples; "
            f"skipped {skipped_invalid} invalid/missing files."
        ),
    )

    if background:
        t = threading.Thread(
            target=_execute_training,
            args=(record.id, model_type, auto_activate, use_augmentation),
            daemon=True,
        )
        t.start()
        return record

    _execute_training(record.id, model_type, auto_activate, use_augmentation)
    record.refresh_from_db()
    return record


def _execute_training(record_id: int, model_type: str, auto_activate: bool, use_augmentation: bool):
    from signs.models import ModelTrainingRecord
    from django.db import close_old_connections

    close_old_connections()
    lock = _training_locks[model_type]
    if not lock.acquire(blocking=False):
        return

    record = ModelTrainingRecord.objects.get(id=record_id)
    version_dir = (
        Path(settings.ALPHABET_MODELS_DIR if model_type == "alphabet" else settings.WORD_MODELS_DIR)
        / "versions"
        / record.version
    )
    try:
        record.status = "running"
        record.save(update_fields=["status"])

        import keras
        from sklearn.metrics import classification_report, confusion_matrix, f1_score
        from sklearn.utils.class_weight import compute_class_weight

        labels, X, y, sessions, distribution, skipped_classes, skipped_invalid = _load_samples_from_db(model_type)
        if len(labels) < MIN_CLASSES:
            raise ValueError(
                f"Insufficient eligible classes ({len(labels)}) with >= {MIN_SAMPLES_PER_CLASS} samples."
            )

        X_tr, y_tr, X_val, y_val, X_te, y_te, split_strategy = _split_dataset(
            X, y, sessions, len(labels)
        )

        # Balanced class weights handle imbalance without fabricating test data
        unique_classes = np.unique(y_tr)
        weights = compute_class_weight(class_weight="balanced", classes=unique_classes, y=y_tr)
        class_weight = {int(c): float(w) for c, w in zip(unique_classes, weights)}

        if use_augmentation:
            X_fit, y_fit = _augment_training_data(X_tr, y_tr, seed=42)
        else:
            X_fit, y_fit = X_tr, y_tr

        model = _build_bilstm_model(len(labels), model_type)

        class ProgressCallback(keras.callbacks.Callback):
            def on_epoch_end(self, epoch, logs=None):
                logs = logs or {}
                record.epochs_completed = epoch + 1
                record.loss_history.append(
                    {
                        "epoch": epoch + 1,
                        "train_loss": round(float(logs.get("loss", 0.0)), 4),
                        "val_loss": round(float(logs.get("val_loss", 0.0)), 4),
                    }
                )
                record.accuracy_history.append(
                    {
                        "epoch": epoch + 1,
                        "train_accuracy": round(float(logs.get("accuracy", 0.0)), 4),
                        "val_accuracy": round(float(logs.get("val_accuracy", 0.0)), 4),
                    }
                )
                if (epoch + 1) % 5 == 0 or epoch == 0:
                    record.save(update_fields=["epochs_completed", "loss_history", "accuracy_history"])

        callbacks = [
            keras.callbacks.EarlyStopping(
                monitor="val_loss", patience=16, restore_best_weights=True, verbose=0
            ),
            keras.callbacks.ReduceLROnPlateau(
                monitor="val_loss", factor=0.5, patience=7, min_lr=1e-5, verbose=0
            ),
            ProgressCallback(),
        ]

        history = model.fit(
            X_fit,
            y_fit,
            validation_data=(X_val, y_val),
            epochs=record.epochs_requested,
            batch_size=record.batch_size,
            class_weight=class_weight,
            callbacks=callbacks,
            verbose=0,
        )

        # Evaluate on untouched held-out test set
        test_loss, test_acc = model.evaluate(X_te, y_te, verbose=0)
        val_loss, val_acc = model.evaluate(X_val, y_val, verbose=0)
        train_loss, train_acc = model.evaluate(X_tr, y_tr, verbose=0)

        probs = model.predict(X_te, verbose=0)
        preds = probs.argmax(axis=1)

        label_indices = list(range(len(labels)))
        report_dict = classification_report(
            y_te, preds, labels=label_indices, target_names=labels, output_dict=True, zero_division=0
        )
        cm = confusion_matrix(y_te, preds, labels=label_indices).tolist()
        macro_f1 = float(f1_score(y_te, preds, average="macro", zero_division=0))
        weighted_f1 = float(f1_score(y_te, preds, average="weighted", zero_division=0))

        # Save versioned artifacts
        version_dir.mkdir(parents=True, exist_ok=True)
        model_file = version_dir / "model.keras"
        labels_file = version_dir / "labels.json"
        metrics_file = version_dir / "metrics.json"

        model.save(str(model_file))
        labels_file.write_text(json.dumps(labels, indent=2), encoding="utf-8")

        # Sanity check: reload saved model and run one prediction before completing
        reloaded = keras.models.load_model(str(model_file))
        sanity_out = reloaded.predict(X_te[:1], verbose=0)
        if sanity_out.shape != (1, len(labels)) or np.isnan(sanity_out).any():
            raise RuntimeError("Saved model failed reload sanity check.")

        rel_model = model_file.relative_to(settings.MODELS_STORE_DIR).as_posix()
        rel_labels = labels_file.relative_to(settings.MODELS_STORE_DIR).as_posix()
        rel_metrics = metrics_file.relative_to(settings.MODELS_STORE_DIR).as_posix()

        metrics_payload = {
            "model_type": model_type,
            "version": record.version,
            "split_strategy": split_strategy,
            "preprocessing_version": PREPROCESSING_VERSION,
            "train_count": int(len(X_tr)),
            "val_count": int(len(X_val)),
            "test_count": int(len(X_te)),
            "train_accuracy": round(float(train_acc), 4),
            "val_accuracy": round(float(val_acc), 4),
            "test_accuracy": round(float(test_acc), 4),
            "train_loss": round(float(train_loss), 4),
            "val_loss": round(float(val_loss), 4),
            "test_loss": round(float(test_loss), 4),
            "macro_f1": round(macro_f1, 4),
            "weighted_f1": round(weighted_f1, 4),
            "labels": labels,
            "classification_report": report_dict,
            "confusion_matrix": cm,
            "epochs_completed": len(history.history.get("loss", [])),
            "skipped_classes": skipped_classes,
            "skipped_invalid_files": skipped_invalid,
        }
        metrics_file.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")

        record.status = "completed"
        record.model_path = rel_model
        record.labels_path = rel_labels
        record.metrics_path = rel_metrics
        record.total_samples = int(len(X))
        record.train_count = int(len(X_tr))
        record.val_count = int(len(X_val))
        record.test_count = int(len(X_te))
        record.num_classes = len(labels)
        record.train_accuracy = round(float(train_acc), 4)
        record.val_accuracy = round(float(val_acc), 4)
        record.test_accuracy = round(float(test_acc), 4)
        record.train_loss = round(float(train_loss), 4)
        record.val_loss = round(float(val_loss), 4)
        record.test_loss = round(float(test_loss), 4)
        record.macro_f1 = round(macro_f1, 4)
        record.weighted_f1 = round(weighted_f1, 4)
        record.split_strategy = split_strategy
        record.class_labels = labels
        record.class_report = report_dict
        record.confusion_matrix = cm
        record.class_distribution = distribution
        record.epochs_completed = len(history.history.get("loss", []))
        record.completed_at = timezone.now()
        record.save()

        if auto_activate:
            activate_model_version(record)

    except Exception as exc:
        if version_dir.exists():
            shutil.rmtree(version_dir, ignore_errors=True)
        record.status = "failed"
        record.is_active = False
        record.error_message = f"{exc}\n{traceback.format_exc()[-1500:]}"
        record.completed_at = timezone.now()
        record.save()
    finally:
        lock.release()
        close_old_connections()


def activate_model_version(record):
    """Safely activate a completed model version while preserving previous versions."""
    from django.db import transaction
    from signs.models import ModelTrainingRecord

    if record.status != "completed":
        raise ValueError("Only completed model versions can be activated.")
    model_file = Path(settings.MODELS_STORE_DIR) / record.model_path
    labels_file = Path(settings.MODELS_STORE_DIR) / record.labels_path
    if not model_file.exists() or not labels_file.exists():
        raise FileNotFoundError("Model artifact files do not exist on disk.")

    with transaction.atomic():
        ModelTrainingRecord.objects.filter(
            model_type=record.model_type, is_active=True
        ).exclude(id=record.id).update(is_active=False)
        record.is_active = True
        record.activated_at = timezone.now()
        record.save(update_fields=["is_active", "activated_at"])

    invalidate_model_cache(record.model_type)
    return record


def rollback_model_version(model_type: str, target_record_id: int | None = None):
    """Roll back to a specified previous completed version (or the most recent inactive one)."""
    from signs.models import ModelTrainingRecord

    if target_record_id:
        target = ModelTrainingRecord.objects.filter(
            id=target_record_id, model_type=model_type, status="completed"
        ).first()
    else:
        target = (
            ModelTrainingRecord.objects.filter(
                model_type=model_type, status="completed", is_active=False
            )
            .order_by("-completed_at", "-created_at")
            .first()
        )
    if not target:
        raise ValueError("No previous completed model version is available to roll back to.")
    return activate_model_version(target)
