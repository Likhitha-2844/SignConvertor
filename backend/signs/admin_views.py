"""Secure administrator REST API endpoints for dataset management, model training, and reports."""
from pathlib import Path
from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, F
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from accounts.permissions import IsAdminRole
from ml.inference import get_model_status
from ml.trainer import (
    activate_model_version,
    create_and_run_training,
    is_training_running,
    rollback_model_version,
)
from .models import (
    AlphabetDatasetSample,
    AlphabetVocabulary,
    DatasetUpdateLog,
    Feedback,
    ModelTrainingRecord,
    RecognitionHistory,
    TranslationHistory,
    WordDatasetSample,
    WordVocabulary,
)
from .serializers import (
    AlphabetDatasetSampleSerializer,
    AlphabetVocabularySerializer,
    DatasetUpdateLogSerializer,
    FeedbackSerializer,
    ModelTrainingRecordSerializer,
    WordDatasetSampleSerializer,
    WordVocabularySerializer,
)
from .services import (
    delete_dataset_sample,
    log_dataset_action,
    refresh_vocab_count,
    replace_dataset_sample,
    save_dataset_sample_from_array,
    save_dataset_sample_from_bytes,
)

User = get_user_model()


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_overview_view(request):
    alpha_samples = AlphabetDatasetSample.objects.filter(is_valid=True).count()
    word_samples = WordDatasetSample.objects.filter(is_valid=True).count()
    alpha_vocab = AlphabetVocabulary.objects.filter(active=True).count()
    word_vocab = WordVocabulary.objects.filter(active=True).count()
    words_ready = WordVocabulary.objects.filter(active=True, sample_count__gte=5).count()

    lang_breakdown = list(
        TranslationHistory.objects.values("target_language", "target_language_name")
        .annotate(count=Count("id"))
        .order_by("-count")
    )
    recent_logs = DatasetUpdateLog.objects.select_related("admin")[:15]

    return Response(
        {
            "stats": {
                "users": User.objects.count(),
                "alphabet_classes": alpha_vocab,
                "alphabet_samples": alpha_samples,
                "word_classes": word_vocab,
                "word_samples": word_samples,
                "words_ready_for_training": words_ready,
                "total_recognitions": RecognitionHistory.objects.count(),
                "total_translations": TranslationHistory.objects.count(),
                "feedback_total": Feedback.objects.count(),
                "feedback_pending": Feedback.objects.filter(status="pending").count(),
                "incorrect_predictions": Feedback.objects.exclude(
                    predicted_label=F("suggested_label")
                ).count(),
            },
            "models": {
                "alphabet": get_model_status("alphabet"),
                "word": get_model_status("word"),
            },
            "training_in_progress": {
                "alphabet": is_training_running("alphabet"),
                "word": is_training_running("word"),
            },
            "translations_by_language": lang_breakdown,
            "recent_dataset_logs": DatasetUpdateLogSerializer(recent_logs, many=True).data,
        }
    )


# ------------------------------------------------------------------
# ALPHABET DATASET MANAGEMENT
# ------------------------------------------------------------------

@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_alphabet_classes_view(request):
    classes = AlphabetVocabulary.objects.all().order_by("label")
    return Response(AlphabetVocabularySerializer(classes, many=True).data)


@api_view(["PATCH"])
@permission_classes([IsAdminRole])
def admin_alphabet_class_update_view(request, label: str):
    clean = label.strip().upper()
    vocab = AlphabetVocabulary.objects.filter(label=clean).first()
    if not vocab:
        return Response({"error": f"Alphabet class '{clean}' not found."}, status=status.HTTP_404_NOT_FOUND)
    if "description" in request.data:
        vocab.description = str(request.data["description"]).strip()
    if "hand_count_hint" in request.data:
        vocab.hand_count_hint = str(request.data["hand_count_hint"]).strip()
    if "active" in request.data:
        vocab.active = bool(request.data["active"])
    vocab.save()
    log_dataset_action(
        "alphabet", "update_class", admin=request.user, label=clean, message=f"Updated metadata for alphabet '{clean}'."
    )
    return Response(AlphabetVocabularySerializer(vocab).data)


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_alphabet_samples_view(request):
    label = request.query_params.get("label", "").strip().upper()
    qs = AlphabetDatasetSample.objects.select_related("added_by")
    if label:
        qs = qs.filter(label=label)
    qs = qs.order_by("label", "-created_at")
    return Response(AlphabetDatasetSampleSerializer(qs[:500], many=True).data)


@api_view(["POST"])
@permission_classes([IsAdminRole])
@parser_classes([MultiPartParser, FormParser])
def admin_alphabet_upload_view(request):
    label = str(request.data.get("label", "")).strip().upper()
    session_id = str(request.data.get("session_id", "")).strip()
    signer_tag = str(request.data.get("signer_tag", "")).strip()
    notes = str(request.data.get("notes", "")).strip()

    files = request.FILES.getlist("files") or ([request.FILES["file"]] if "file" in request.FILES else [])
    if not files:
        return Response({"error": "Please select at least one .npy file to upload."}, status=status.HTTP_400_BAD_REQUEST)

    saved, errors = [], []
    for f in files:
        if not f.name.lower().endswith(".npy"):
            errors.append({"filename": f.name, "error": "Only .npy files are allowed."})
            continue
        if f.size > settings.MAX_UPLOAD_SIZE_BYTES:
            errors.append({"filename": f.name, "error": "File exceeds 20 MB limit."})
            continue
        try:
            sample, _ = save_dataset_sample_from_bytes(
                dataset_type="alphabet",
                label=label,
                raw_bytes=f.read(),
                original_filename=f.name,
                source="upload",
                session_id=session_id,
                signer_tag=signer_tag,
                notes=notes,
                admin=request.user,
            )
            saved.append(AlphabetDatasetSampleSerializer(sample).data)
        except Exception as exc:
            errors.append({"filename": f.name, "error": str(exc)})

    vocab = AlphabetVocabulary.objects.filter(label=label).first()
    return Response(
        {
            "saved_count": len(saved),
            "error_count": len(errors),
            "saved": saved,
            "errors": errors,
            "class_sample_count": vocab.sample_count if vocab else 0,
        },
        status=status.HTTP_201_CREATED if saved else status.HTTP_400_BAD_REQUEST,
    )


@api_view(["POST"])
@permission_classes([IsAdminRole])
@parser_classes([JSONParser])
def admin_alphabet_capture_view(request):
    label = str(request.data.get("label", "")).strip().upper()
    landmarks = request.data.get("landmarks")
    session_id = str(request.data.get("session_id", "")).strip()
    signer_tag = str(request.data.get("signer_tag", "")).strip()
    notes = str(request.data.get("notes", "")).strip()
    if landmarks is None:
        return Response({"error": "Missing landmark sequence."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        sample, new_count = save_dataset_sample_from_array(
            dataset_type="alphabet",
            label=label,
            landmarks_list=landmarks,
            source="webcam",
            session_id=session_id,
            signer_tag=signer_tag,
            notes=notes,
            admin=request.user,
        )
        return Response(
            {
                "ok": True,
                "sample": AlphabetDatasetSampleSerializer(sample).data,
                "class_sample_count": new_count,
            },
            status=status.HTTP_201_CREATED,
        )
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAdminRole])
def admin_alphabet_sample_detail_view(request, pk: int):
    sample = AlphabetDatasetSample.objects.filter(id=pk).select_related("vocabulary").first()
    if not sample:
        return Response({"error": "Alphabet sample not found."}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "DELETE":
        try:
            new_count = delete_dataset_sample("alphabet", sample, admin=request.user)
            return Response({"ok": True, "class_sample_count": new_count})
        except Exception as exc:
            return Response({"error": str(exc)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    # PATCH metadata
    for field in ("session_id", "signer_tag", "notes"):
        if field in request.data:
            setattr(sample, field, str(request.data[field]).strip())
    if "is_valid" in request.data:
        sample.is_valid = bool(request.data["is_valid"])
    sample.save()
    new_count = refresh_vocab_count("alphabet", sample.vocabulary)
    log_dataset_action(
        "alphabet",
        "update",
        admin=request.user,
        label=sample.label,
        sample_id=sample.dataset_id,
        file_path=sample.file_path,
        message=f"Updated sample metadata for '{sample.label}'.",
    )
    return Response({"ok": True, "sample": AlphabetDatasetSampleSerializer(sample).data, "class_sample_count": new_count})


@api_view(["POST"])
@permission_classes([IsAdminRole])
@parser_classes([MultiPartParser, FormParser])
def admin_alphabet_sample_replace_view(request, pk: int):
    sample = AlphabetDatasetSample.objects.filter(id=pk).select_related("vocabulary").first()
    if not sample:
        return Response({"error": "Alphabet sample not found."}, status=status.HTTP_404_NOT_FOUND)
    f = request.FILES.get("file")
    if not f or not f.name.lower().endswith(".npy"):
        return Response({"error": "Upload a valid .npy replacement file."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        updated, new_count = replace_dataset_sample("alphabet", sample, f.read(), f.name, admin=request.user)
        return Response({"ok": True, "sample": AlphabetDatasetSampleSerializer(updated).data, "class_sample_count": new_count})
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


# ------------------------------------------------------------------
# ISL WORD VOCABULARY & DATASET MANAGEMENT
# ------------------------------------------------------------------

@api_view(["GET", "POST"])
@permission_classes([IsAdminRole])
def admin_words_view(request):
    if request.method == "GET":
        search = request.query_params.get("search", "").strip()
        category = request.query_params.get("category", "").strip()
        qs = WordVocabulary.objects.all()
        if search:
            qs = qs.filter(label__icontains=search)
        if category:
            qs = qs.filter(category=category)
        return Response(WordVocabularySerializer(qs.order_by("label"), many=True).data)

    label = str(request.data.get("label", "")).strip().upper()
    if not label:
        return Response({"error": "Word label is required."}, status=status.HTTP_400_BAD_REQUEST)
    if WordVocabulary.objects.filter(label__iexact=label).exists():
        return Response({"error": f"Word '{label}' already exists."}, status=status.HTTP_400_BAD_REQUEST)

    word = WordVocabulary.objects.create(
        label=label,
        category=str(request.data.get("category", "other")).strip() or "other",
        description=str(request.data.get("description", "")).strip(),
        isl_reference_notes=str(request.data.get("isl_reference_notes", "")).strip(),
        gesture_verified=bool(request.data.get("gesture_verified", False)),
        is_initial_vocab=False,
        created_by=request.user,
    )
    log_dataset_action(
        "word", "add_word", admin=request.user, label=word.label, message=f"Added new ISL word '{word.label}' to vocabulary."
    )
    return Response(WordVocabularySerializer(word).data, status=status.HTTP_201_CREATED)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAdminRole])
def admin_word_detail_view(request, pk: int):
    word = WordVocabulary.objects.filter(id=pk).first()
    if not word:
        return Response({"error": "ISL word not found."}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "GET":
        return Response(WordVocabularySerializer(word).data)

    if request.method == "DELETE":
        label = word.label
        samples = list(word.samples.all())
        try:
            with transaction.atomic():
                for s in samples:
                    (Path(settings.DATASETS_DIR) / s.file_path).unlink(missing_ok=True)
                word.delete()
                log_dataset_action(
                    "word",
                    "delete_word",
                    admin=request.user,
                    label=label,
                    message=f"Deleted word '{label}' and {len(samples)} sample record(s).",
                )
            return Response({"ok": True})
        except Exception as exc:
            return Response({"error": str(exc)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    old_label = word.label
    new_label = request.data.get("label")
    if new_label is not None:
        clean = str(new_label).strip().upper()
        if not clean:
            return Response({"error": "Word label cannot be empty."}, status=status.HTTP_400_BAD_REQUEST)
        if WordVocabulary.objects.filter(label__iexact=clean).exclude(id=word.id).exists():
            return Response({"error": f"Word '{clean}' already exists."}, status=status.HTTP_400_BAD_REQUEST)
        word.label = clean

    for field in ("category", "description", "isl_reference_notes"):
        if field in request.data:
            setattr(word, field, str(request.data[field]).strip())
    if "gesture_verified" in request.data:
        word.gesture_verified = bool(request.data["gesture_verified"])
    if "active" in request.data:
        word.active = bool(request.data["active"])

    with transaction.atomic():
        word.save()
        if old_label != word.label:
            word.samples.update(label=word.label)
        log_dataset_action(
            "word",
            "update_word",
            admin=request.user,
            label=word.label,
            message=f"Updated word '{old_label}' -> '{word.label}'.",
        )
    return Response(WordVocabularySerializer(word).data)


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_word_samples_view(request):
    label = request.query_params.get("label", "").strip().upper()
    qs = WordDatasetSample.objects.select_related("added_by")
    if label:
        qs = qs.filter(label__iexact=label)
    return Response(WordDatasetSampleSerializer(qs.order_by("label", "-created_at")[:500], many=True).data)


@api_view(["POST"])
@permission_classes([IsAdminRole])
@parser_classes([MultiPartParser, FormParser])
def admin_word_upload_view(request):
    label = str(request.data.get("label", "")).strip().upper()
    session_id = str(request.data.get("session_id", "")).strip()
    signer_tag = str(request.data.get("signer_tag", "")).strip()
    notes = str(request.data.get("notes", "")).strip()
    files = request.FILES.getlist("files") or ([request.FILES["file"]] if "file" in request.FILES else [])
    if not files:
        return Response({"error": "Please select at least one .npy file to upload."}, status=status.HTTP_400_BAD_REQUEST)

    saved, errors = [], []
    for f in files:
        if not f.name.lower().endswith(".npy"):
            errors.append({"filename": f.name, "error": "Only .npy files are allowed."})
            continue
        if f.size > settings.MAX_UPLOAD_SIZE_BYTES:
            errors.append({"filename": f.name, "error": "File exceeds 20 MB limit."})
            continue
        try:
            sample, _ = save_dataset_sample_from_bytes(
                dataset_type="word",
                label=label,
                raw_bytes=f.read(),
                original_filename=f.name,
                source="upload",
                session_id=session_id,
                signer_tag=signer_tag,
                notes=notes,
                admin=request.user,
            )
            saved.append(WordDatasetSampleSerializer(sample).data)
        except Exception as exc:
            errors.append({"filename": f.name, "error": str(exc)})

    vocab = WordVocabulary.objects.filter(label__iexact=label).first()
    return Response(
        {
            "saved_count": len(saved),
            "error_count": len(errors),
            "saved": saved,
            "errors": errors,
            "class_sample_count": vocab.sample_count if vocab else 0,
        },
        status=status.HTTP_201_CREATED if saved else status.HTTP_400_BAD_REQUEST,
    )


@api_view(["POST"])
@permission_classes([IsAdminRole])
@parser_classes([JSONParser])
def admin_word_capture_view(request):
    label = str(request.data.get("label", "")).strip().upper()
    landmarks = request.data.get("landmarks")
    session_id = str(request.data.get("session_id", "")).strip()
    signer_tag = str(request.data.get("signer_tag", "")).strip()
    notes = str(request.data.get("notes", "")).strip()
    if landmarks is None:
        return Response({"error": "Missing landmark sequence."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        sample, new_count = save_dataset_sample_from_array(
            dataset_type="word",
            label=label,
            landmarks_list=landmarks,
            source="webcam",
            session_id=session_id,
            signer_tag=signer_tag,
            notes=notes,
            admin=request.user,
        )
        return Response(
            {
                "ok": True,
                "sample": WordDatasetSampleSerializer(sample).data,
                "class_sample_count": new_count,
            },
            status=status.HTTP_201_CREATED,
        )
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(["PATCH", "DELETE"])
@permission_classes([IsAdminRole])
def admin_word_sample_detail_view(request, pk: int):
    sample = WordDatasetSample.objects.filter(id=pk).select_related("vocabulary").first()
    if not sample:
        return Response({"error": "Word sample not found."}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "DELETE":
        try:
            new_count = delete_dataset_sample("word", sample, admin=request.user)
            return Response({"ok": True, "class_sample_count": new_count})
        except Exception as exc:
            return Response({"error": str(exc)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    for field in ("session_id", "signer_tag", "notes"):
        if field in request.data:
            setattr(sample, field, str(request.data[field]).strip())
    if "is_valid" in request.data:
        sample.is_valid = bool(request.data["is_valid"])
    sample.save()
    new_count = refresh_vocab_count("word", sample.vocabulary)
    log_dataset_action(
        "word",
        "update",
        admin=request.user,
        label=sample.label,
        sample_id=sample.dataset_id,
        file_path=sample.file_path,
        message=f"Updated word sample metadata for '{sample.label}'.",
    )
    return Response({"ok": True, "sample": WordDatasetSampleSerializer(sample).data, "class_sample_count": new_count})


@api_view(["POST"])
@permission_classes([IsAdminRole])
@parser_classes([MultiPartParser, FormParser])
def admin_word_sample_replace_view(request, pk: int):
    sample = WordDatasetSample.objects.filter(id=pk).select_related("vocabulary").first()
    if not sample:
        return Response({"error": "Word sample not found."}, status=status.HTTP_404_NOT_FOUND)
    f = request.FILES.get("file")
    if not f or not f.name.lower().endswith(".npy"):
        return Response({"error": "Upload a valid .npy replacement file."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        updated, new_count = replace_dataset_sample("word", sample, f.read(), f.name, admin=request.user)
        return Response({"ok": True, "sample": WordDatasetSampleSerializer(updated).data, "class_sample_count": new_count})
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


# ------------------------------------------------------------------
# MODEL TRAINING, VERSIONING, ACTIVATION, ROLLBACK & REPORTS
# ------------------------------------------------------------------

@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_models_list_view(request):
    model_type = request.query_params.get("model_type", "").strip().lower()
    qs = ModelTrainingRecord.objects.select_related("started_by")
    if model_type in ("alphabet", "word"):
        qs = qs.filter(model_type=model_type)
    return Response(
        {
            "active_status": {
                "alphabet": get_model_status("alphabet"),
                "word": get_model_status("word"),
            },
            "training_in_progress": {
                "alphabet": is_training_running("alphabet"),
                "word": is_training_running("word"),
            },
            "records": ModelTrainingRecordSerializer(qs[:40], many=True).data,
        }
    )


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_train_model_view(request):
    model_type = str(request.data.get("model_type", "alphabet")).strip().lower()
    epochs = int(request.data.get("epochs", 80))
    batch_size = int(request.data.get("batch_size", 16))
    auto_activate = bool(request.data.get("auto_activate", True))
    use_augmentation = bool(request.data.get("use_augmentation", True))

    try:
        record = create_and_run_training(
            model_type=model_type,
            started_by=request.user,
            epochs=epochs,
            batch_size=batch_size,
            auto_activate=auto_activate,
            use_augmentation=use_augmentation,
            background=True,
        )
        return Response(
            {
                "ok": True,
                "message": f"Started {model_type} BiLSTM training ({record.version}).",
                "record": ModelTrainingRecordSerializer(record).data,
            },
            status=status.HTTP_202_ACCEPTED,
        )
    except ValueError as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
    except RuntimeError as exc:
        return Response({"error": str(exc)}, status=status.HTTP_409_CONFLICT)
    except Exception as exc:
        return Response({"error": f"Could not start training: {exc}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_training_record_detail_view(request, pk: int):
    record = ModelTrainingRecord.objects.filter(id=pk).select_related("started_by").first()
    if not record:
        return Response({"error": "Training record not found."}, status=status.HTTP_404_NOT_FOUND)
    return Response(ModelTrainingRecordSerializer(record).data)


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_activate_model_view(request, pk: int):
    record = ModelTrainingRecord.objects.filter(id=pk).first()
    if not record:
        return Response({"error": "Training record not found."}, status=status.HTTP_404_NOT_FOUND)
    try:
        activated = activate_model_version(record)
        return Response(
            {
                "ok": True,
                "message": f"Activated {activated.model_type} model {activated.version}.",
                "record": ModelTrainingRecordSerializer(activated).data,
            }
        )
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(["POST"])
@permission_classes([IsAdminRole])
def admin_rollback_model_view(request):
    model_type = str(request.data.get("model_type", "alphabet")).strip().lower()
    target_id = request.data.get("record_id")
    if model_type not in ("alphabet", "word"):
        return Response({"error": "Invalid model_type."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        rolled = rollback_model_version(model_type, target_record_id=target_id)
        return Response(
            {
                "ok": True,
                "message": f"Rolled back {model_type} model to {rolled.version}.",
                "record": ModelTrainingRecordSerializer(rolled).data,
            }
        )
    except Exception as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)


# ------------------------------------------------------------------
# FEEDBACK & AUDIT LOGS
# ------------------------------------------------------------------

@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_feedback_list_view(request):
    qs = Feedback.objects.select_related("user")[:200]
    return Response(FeedbackSerializer(qs, many=True).data)


@api_view(["PATCH"])
@permission_classes([IsAdminRole])
def admin_feedback_update_view(request, pk: int):
    fb = Feedback.objects.filter(id=pk).first()
    if not fb:
        return Response({"error": "Feedback entry not found."}, status=status.HTTP_404_NOT_FOUND)
    new_status = str(request.data.get("status", "")).strip().lower()
    if new_status not in ("pending", "reviewed", "resolved"):
        return Response({"error": "Status must be pending, reviewed, or resolved."}, status=status.HTTP_400_BAD_REQUEST)
    fb.status = new_status
    fb.reviewed_by = request.user
    fb.save(update_fields=["status", "reviewed_by", "updated_at"])
    return Response(FeedbackSerializer(fb).data)


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_dataset_logs_view(request):
    dataset_type = request.query_params.get("dataset_type", "").strip().lower()
    qs = DatasetUpdateLog.objects.select_related("admin")
    if dataset_type in ("alphabet", "word"):
        qs = qs.filter(dataset_type=dataset_type)
    return Response(DatasetUpdateLogSerializer(qs[:200], many=True).data)
