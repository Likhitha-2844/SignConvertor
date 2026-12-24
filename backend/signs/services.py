"""Transactional dataset file & database synchronization service."""
import re
import shutil
import tempfile
import uuid
from pathlib import Path

from django.conf import settings
from django.db import transaction

from ml.features import array_to_npy_bytes, validate_landmark_array, validate_npy_bytes
from signs.models import (
    AlphabetDatasetSample,
    AlphabetVocabulary,
    DatasetUpdateLog,
    WordDatasetSample,
    WordVocabulary,
)


def _safe_folder_name(label: str) -> str:
    """Convert label into a safe filesystem folder name (no path traversal)."""
    cleaned = label.strip().upper()
    cleaned = re.sub(r"[^A-Z0-9_\- ]+", "", cleaned)
    cleaned = re.sub(r"\s+", "_", cleaned)
    if not cleaned:
        raise ValueError("Invalid label name.")
    return cleaned


def _get_dataset_models(dataset_type: str):
    if dataset_type == "alphabet":
        return AlphabetVocabulary, AlphabetDatasetSample, Path(settings.ALPHABET_DATASET_DIR), "alphabet"
    if dataset_type == "word":
        return WordVocabulary, WordDatasetSample, Path(settings.WORDS_DATASET_DIR), "words"
    raise ValueError("dataset_type must be 'alphabet' or 'word'.")


def refresh_vocab_count(dataset_type: str, vocab_obj):
    _, SampleModel, _, _ = _get_dataset_models(dataset_type)
    count = SampleModel.objects.filter(vocabulary=vocab_obj, is_valid=True).count()
    vocab_obj.sample_count = count
    vocab_obj.save(update_fields=["sample_count", "updated_at"])
    return count


def log_dataset_action(
    dataset_type: str,
    action: str,
    admin=None,
    label: str = "",
    sample_id: str = "",
    file_path: str = "",
    status: str = "success",
    message: str = "",
    metadata: dict | None = None,
):
    DatasetUpdateLog.objects.create(
        dataset_type=dataset_type,
        action=action,
        label=label,
        sample_id=str(sample_id) if sample_id else "",
        file_path=file_path,
        status=status,
        message=message,
        metadata=metadata or {},
        admin=admin,
    )


def save_dataset_sample_from_bytes(
    dataset_type: str,
    label: str,
    raw_bytes: bytes,
    original_filename: str = "",
    source: str = "upload",
    session_id: str = "",
    signer_tag: str = "",
    notes: str = "",
    admin=None,
):
    """Validate, atomically store .npy on disk, insert DB row, update counts, and log."""
    VocabModel, SampleModel, base_dir, rel_root = _get_dataset_models(dataset_type)
    clean_label = label.strip().upper()

    if dataset_type == "alphabet":
        if len(clean_label) != 1 or not clean_label.isalpha():
            raise ValueError("Alphabet label must be a single letter from A to Z.")
        vocab, _ = VocabModel.objects.get_or_create(label=clean_label)
    else:
        if not clean_label:
            raise ValueError("Word label cannot be empty.")
        vocab = VocabModel.objects.filter(label__iexact=clean_label).first()
        if not vocab:
            raise ValueError(f"Word '{clean_label}' does not exist in vocabulary. Add the word first.")
        clean_label = vocab.label

    ok, err, arr, digest = validate_npy_bytes(raw_bytes)
    if not ok or arr is None:
        log_dataset_action(
            dataset_type=dataset_type,
            action=source,
            admin=admin,
            label=clean_label,
            status="failed",
            message=f"Validation failed: {err}",
        )
        raise ValueError(err)

    folder_name = _safe_folder_name(clean_label)
    target_dir = base_dir / folder_name
    target_dir.mkdir(parents=True, exist_ok=True)
    sample_uuid = uuid.uuid4()
    filename = f"{sample_uuid.hex}.npy"
    target_path = target_dir / filename
    rel_path = f"{rel_root}/{folder_name}/{filename}"

    # Stage to temp file first so partial writes never appear in dataset folder
    canonical_bytes = array_to_npy_bytes(arr)
    tmp_fd, tmp_path = tempfile.mkstemp(suffix=".npy", dir=str(target_dir))
    try:
        with open(tmp_fd, "wb") as f:
            f.write(canonical_bytes)
        shutil.move(tmp_path, str(target_path))
    except Exception as exc:
        Path(tmp_path).unlink(missing_ok=True)
        raise RuntimeError(f"Failed to write dataset file: {exc}") from exc

    try:
        with transaction.atomic():
            sample = SampleModel.objects.create(
                dataset_id=sample_uuid,
                vocabulary=vocab,
                label=clean_label,
                file_path=rel_path,
                original_filename=original_filename or filename,
                source=source,
                frames=int(arr.shape[0]),
                features=int(arr.shape[1]),
                dtype=str(arr.dtype),
                file_size=len(canonical_bytes),
                sha256_hash=digest,
                session_id=session_id.strip(),
                signer_tag=signer_tag.strip(),
                is_valid=True,
                notes=notes.strip(),
                added_by=admin,
            )
            new_count = refresh_vocab_count(dataset_type, vocab)
            log_dataset_action(
                dataset_type=dataset_type,
                action=source,
                admin=admin,
                label=clean_label,
                sample_id=sample.dataset_id,
                file_path=rel_path,
                status="success",
                message=f"Added sample for '{clean_label}'. Total samples: {new_count}.",
                metadata={"file_size": len(canonical_bytes), "source": source, "session_id": session_id},
            )
            return sample, new_count
    except Exception as exc:
        # Roll back file creation if DB transaction fails
        target_path.unlink(missing_ok=True)
        log_dataset_action(
            dataset_type=dataset_type,
            action=source,
            admin=admin,
            label=clean_label,
            status="failed",
            message=f"Database save failed (file rolled back): {exc}",
        )
        raise


def save_dataset_sample_from_array(
    dataset_type: str,
    label: str,
    landmarks_list,
    source: str = "webcam",
    session_id: str = "",
    signer_tag: str = "",
    notes: str = "",
    admin=None,
):
    ok, err, arr = validate_landmark_array(landmarks_list, allow_cast=True)
    if not ok or arr is None:
        raise ValueError(err)
    return save_dataset_sample_from_bytes(
        dataset_type=dataset_type,
        label=label,
        raw_bytes=array_to_npy_bytes(arr),
        original_filename=f"webcam_{label}_{uuid.uuid4().hex[:8]}.npy",
        source=source,
        session_id=session_id,
        signer_tag=signer_tag,
        notes=notes,
        admin=admin,
    )


def replace_dataset_sample(dataset_type: str, sample, raw_bytes: bytes, original_filename: str = "", admin=None):
    """Safely replace an existing sample's .npy file with rollback on failure."""
    ok, err, arr, digest = validate_npy_bytes(raw_bytes)
    if not ok or arr is None:
        raise ValueError(err)

    abs_path = Path(settings.DATASETS_DIR) / sample.file_path
    backup_path = abs_path.with_suffix(".npy.bak")
    canonical_bytes = array_to_npy_bytes(arr)

    if abs_path.exists():
        shutil.copy2(str(abs_path), str(backup_path))

    try:
        abs_path.parent.mkdir(parents=True, exist_ok=True)
        abs_path.write_bytes(canonical_bytes)
        with transaction.atomic():
            sample.original_filename = original_filename or sample.original_filename
            sample.frames = int(arr.shape[0])
            sample.features = int(arr.shape[1])
            sample.dtype = str(arr.dtype)
            sample.file_size = len(canonical_bytes)
            sample.sha256_hash = digest
            sample.is_valid = True
            sample.save()
            new_count = refresh_vocab_count(dataset_type, sample.vocabulary)
            log_dataset_action(
                dataset_type=dataset_type,
                action="replace",
                admin=admin,
                label=sample.label,
                sample_id=sample.dataset_id,
                file_path=sample.file_path,
                status="success",
                message=f"Replaced sample file for '{sample.label}'.",
            )
        backup_path.unlink(missing_ok=True)
        return sample, new_count
    except Exception as exc:
        if backup_path.exists():
            shutil.move(str(backup_path), str(abs_path))
        log_dataset_action(
            dataset_type=dataset_type,
            action="replace",
            admin=admin,
            label=sample.label,
            sample_id=sample.dataset_id,
            status="failed",
            message=f"Replace failed (original restored): {exc}",
        )
        raise


def delete_dataset_sample(dataset_type: str, sample, admin=None):
    """Safely delete DB record and physical .npy file atomically with backup."""
    abs_path = Path(settings.DATASETS_DIR) / sample.file_path
    backup_path = abs_path.with_suffix(".npy.delbak")
    label = sample.label
    sample_uuid = str(sample.dataset_id)
    rel_path = sample.file_path
    vocab = sample.vocabulary

    moved = False
    if abs_path.exists():
        shutil.move(str(abs_path), str(backup_path))
        moved = True

    try:
        with transaction.atomic():
            sample.delete()
            new_count = refresh_vocab_count(dataset_type, vocab)
            log_dataset_action(
                dataset_type=dataset_type,
                action="delete",
                admin=admin,
                label=label,
                sample_id=sample_uuid,
                file_path=rel_path,
                status="success",
                message=f"Deleted sample for '{label}'. Remaining: {new_count}.",
            )
        if moved:
            backup_path.unlink(missing_ok=True)
        return new_count
    except Exception as exc:
        if moved and backup_path.exists():
            shutil.move(str(backup_path), str(abs_path))
        log_dataset_action(
            dataset_type=dataset_type,
            action="delete",
            admin=admin,
            label=label,
            sample_id=sample_uuid,
            status="failed",
            message=f"Delete failed (file restored): {exc}",
        )
        raise
