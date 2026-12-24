"""User-facing REST API endpoints for SignConnect."""
import io
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from ml.features import N_FEATURES, SEQ_LEN, validate_landmark_array
from ml.inference import get_model_status, predict_sequence
from .models import (
    AlphabetVocabulary,
    Feedback,
    Language,
    RecognitionHistory,
    TranslationHistory,
    WordVocabulary,
)
from .serializers import (
    AlphabetVocabularySerializer,
    FeedbackSerializer,
    LanguageSerializer,
    RecognitionHistorySerializer,
    TranslationHistorySerializer,
    WordVocabularySerializer,
)

SUPPORTED_LANG_MAP = {
    "en": ("English", "en-IN"),
    "hi": ("Hindi", "hi-IN"),
    "kn": ("Kannada", "kn-IN"),
    "ta": ("Tamil", "ta-IN"),
    "te": ("Telugu", "te-IN"),
}


@api_view(["GET"])
@permission_classes([AllowAny])
def health_check(request):
    """Public health & model readiness endpoint."""
    return Response(
        {
            "status": "ok",
            "app": "SignConnect",
            "tagline": "Communication Without Barriers.",
            "timestamp": timezone.now().isoformat(),
            "models": {
                "alphabet": get_model_status("alphabet"),
                "word": get_model_status("word"),
            },
        }
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def languages_list(request):
    langs = Language.objects.filter(active=True).order_by("id")
    if langs.exists():
        return Response(LanguageSerializer(langs, many=True).data)
    return Response(
        [
            {"code": "en", "name": "English", "native_name": "English", "tts_code": "en-IN", "active": True},
            {"code": "hi", "name": "Hindi", "native_name": "हिन्दी", "tts_code": "hi-IN", "active": True},
            {"code": "kn", "name": "Kannada", "native_name": "ಕನ್ನಡ", "tts_code": "kn-IN", "active": True},
            {"code": "ta", "name": "Tamil", "native_name": "தமிழ்", "tts_code": "ta-IN", "active": True},
            {"code": "te", "name": "Telugu", "native_name": "తెలుగు", "tts_code": "te-IN", "active": True},
        ]
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def model_status_view(request, model_type=None):
    if model_type in ("alphabet", "word"):
        return Response(get_model_status(model_type))
    return Response(
        {
            "alphabet": get_model_status("alphabet"),
            "word": get_model_status("word"),
        }
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def vocabulary_view(request):
    vtype = request.query_params.get("type", "all").lower()
    data = {}
    if vtype in ("all", "alphabet"):
        alpha = AlphabetVocabulary.objects.filter(active=True).order_by("label")
        data["alphabet"] = AlphabetVocabularySerializer(alpha, many=True).data
    if vtype in ("all", "word", "words"):
        words = WordVocabulary.objects.filter(active=True).order_by("label")
        data["words"] = WordVocabularySerializer(words, many=True).data
    return Response(data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def recognize_sign(request):
    """Run BiLSTM sign recognition for either 'alphabet' or 'word' mode."""
    mode = str(request.data.get("mode", "alphabet")).strip().lower()
    if mode not in ("alphabet", "word"):
        return Response({"error": "Invalid mode. Choose 'alphabet' or 'word'."}, status=status.HTTP_400_BAD_REQUEST)

    landmarks = request.data.get("landmarks")
    if landmarks is None:
        return Response(
            {"error": f"Missing 'landmarks' array of shape ({SEQ_LEN}, {N_FEATURES})."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    ok, err, clean_arr = validate_landmark_array(landmarks, allow_cast=True)
    if not ok or clean_arr is None:
        return Response({"error": err}, status=status.HTTP_400_BAD_REQUEST)

    threshold = request.data.get("threshold")
    if threshold is not None:
        try:
            threshold = max(0.1, min(0.99, float(threshold)))
        except (TypeError, ValueError):
            threshold = None

    try:
        result = predict_sequence(mode, clean_arr, threshold=threshold)
        return Response(result)
    except FileNotFoundError as exc:
        return Response(
            {
                "error": str(exc),
                "status": "awaiting_training",
                "mode": mode,
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    except RuntimeError as exc:
        return Response({"error": str(exc), "status": "runtime_unavailable"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    except Exception as exc:
        return Response({"error": f"Recognition failed: {exc}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


def _translate_text(text: str, target: str) -> tuple[str, str]:
    if target == "en":
        return text, "identity"

    # Attempt 1: GoogleTranslator via deep-translator
    try:
        from deep_translator import GoogleTranslator
        translated = GoogleTranslator(source="en", target=target).translate(text)
        if translated:
            return translated, "GoogleTranslator"
    except Exception:
        pass

    # Attempt 2: MyMemoryTranslator fallback
    try:
        from deep_translator import MyMemoryTranslator
        locale_map = {"hi": "hi-IN", "kn": "kn-IN", "ta": "ta-IN", "te": "te-IN"}
        translated = MyMemoryTranslator(source="en-GB", target=locale_map.get(target, target)).translate(text)
        if translated:
            return translated, "MyMemoryTranslator"
    except Exception as exc:
        raise RuntimeError(f"Translation services are currently unreachable: {exc}") from exc

    raise RuntimeError("Translation returned an empty result.")


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def translate_text_view(request):
    text = str(request.data.get("text", "")).strip()
    target = str(request.data.get("target", "en")).strip().lower()
    save_history = bool(request.data.get("save_history", True))
    recognition_id = request.data.get("recognition_id")

    if not text:
        return Response({"error": "Please provide text to translate."}, status=status.HTTP_400_BAD_REQUEST)
    if target not in SUPPORTED_LANG_MAP:
        return Response(
            {"error": f"Unsupported language code '{target}'. Supported: en, hi, kn, ta, te."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    lang_obj = Language.objects.filter(code=target).first()
    lang_name = lang_obj.name if lang_obj else SUPPORTED_LANG_MAP[target][0]

    try:
        translated, provider = _translate_text(text, target)
    except Exception as exc:
        return Response(
            {
                "error": str(exc),
                "original_text": text,
                "target_language": target,
                "target_language_name": lang_name,
            },
            status=status.HTTP_502_BAD_GATEWAY,
        )

    history_record = None
    if save_history:
        rec_obj = None
        if recognition_id:
            rec_obj = RecognitionHistory.objects.filter(id=recognition_id, user=request.user).first()
            if rec_obj:
                rec_obj.translated_text = translated
                rec_obj.language = target
                rec_obj.save(update_fields=["translated_text", "language"])
        history_record = TranslationHistory.objects.create(
            user=request.user,
            recognition=rec_obj,
            original_text=text,
            translated_text=translated,
            source_language="en",
            target_language=target,
            target_language_name=lang_name,
            provider=provider,
        )

    return Response(
        {
            "original_text": text,
            "translated_text": translated,
            "target_language": target,
            "target_language_name": lang_name,
            "provider": provider,
            "history_id": history_record.id if history_record else None,
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def tts_audio_view(request):
    """Server-side gTTS audio fallback when browser lacks a native regional voice."""
    text = str(request.data.get("text", "")).strip()
    lang = str(request.data.get("lang", "en")).strip().lower()
    if not text:
        return Response({"error": "No text provided for speech synthesis."}, status=status.HTTP_400_BAD_REQUEST)
    if lang not in SUPPORTED_LANG_MAP:
        lang = "en"
    try:
        from gtts import gTTS
        mp3_fp = io.BytesIO()
        tts = gTTS(text=text, lang=lang, slow=False)
        tts.write_to_fp(mp3_fp)
        mp3_fp.seek(0)
        resp = HttpResponse(mp3_fp.read(), content_type="audio/mpeg")
        resp["Content-Disposition"] = 'inline; filename="speech.mp3"'
        return resp
    except Exception as exc:
        return Response(
            {"error": f"Server TTS unavailable (use browser Web Speech API): {exc}"},
            status=status.HTTP_502_BAD_GATEWAY,
        )


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def recognition_history_view(request):
    if request.method == "GET":
        rec_qs = RecognitionHistory.objects.filter(user=request.user)[:100]
        trans_qs = TranslationHistory.objects.filter(user=request.user)[:100]
        return Response(
            {
                "recognitions": RecognitionHistorySerializer(rec_qs, many=True).data,
                "translations": TranslationHistorySerializer(trans_qs, many=True).data,
            }
        )

    final_text = str(request.data.get("final_text", "")).strip()
    if not final_text:
        return Response({"error": "final_text is required."}, status=status.HTTP_400_BAD_REQUEST)
    mode = str(request.data.get("mode", "alphabet")).lower()
    if mode not in ("alphabet", "word"):
        mode = "alphabet"
    tokens = request.data.get("recognized_tokens", [])
    if not isinstance(tokens, list):
        tokens = []
    try:
        avg_conf = float(request.data.get("avg_confidence", 0.0))
    except (TypeError, ValueError):
        avg_conf = 0.0

    rec = RecognitionHistory.objects.create(
        user=request.user,
        mode=mode,
        recognized_tokens=tokens,
        final_text=final_text,
        avg_confidence=round(avg_conf, 4),
        translated_text=str(request.data.get("translated_text", "")).strip(),
        language=str(request.data.get("language", "en")).strip() or "en",
    )
    return Response(RecognitionHistorySerializer(rec).data, status=status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def delete_recognition_history_view(request, pk: int):
    rec = RecognitionHistory.objects.filter(id=pk, user=request.user).first()
    if not rec:
        return Response({"error": "History entry not found."}, status=status.HTTP_404_NOT_FOUND)
    rec.delete()
    return Response({"ok": True})


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def delete_translation_history_view(request, pk: int):
    rec = TranslationHistory.objects.filter(id=pk, user=request.user).first()
    if not rec:
        return Response({"error": "Translation entry not found."}, status=status.HTTP_404_NOT_FOUND)
    rec.delete()
    return Response({"ok": True})


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def feedback_view(request):
    if request.method == "GET":
        qs = Feedback.objects.filter(user=request.user)
        return Response(FeedbackSerializer(qs, many=True).data)

    predicted = str(request.data.get("predicted_label", "")).strip()
    suggested = str(request.data.get("suggested_label", "")).strip()
    if not predicted or not suggested:
        return Response(
            {"error": "Both predicted_label and suggested_label are required."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    mode = str(request.data.get("mode", "alphabet")).strip().lower()
    if mode not in ("alphabet", "word"):
        mode = "alphabet"
    try:
        conf = float(request.data.get("confidence", 0.0))
    except (TypeError, ValueError):
        conf = 0.0

    fb = Feedback.objects.create(
        user=request.user,
        mode=mode,
        predicted_label=predicted,
        suggested_label=suggested,
        confidence=round(conf, 4),
        sentence_context=str(request.data.get("sentence_context", "")).strip(),
        comment=str(request.data.get("comment", "")).strip(),
    )
    return Response(FeedbackSerializer(fb).data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def user_dashboard_summary_view(request):
    rec_count = RecognitionHistory.objects.filter(user=request.user).count()
    trans_count = TranslationHistory.objects.filter(user=request.user).count()
    fb_count = Feedback.objects.filter(user=request.user).count()
    recent_rec = RecognitionHistory.objects.filter(user=request.user)[:5]
    return Response(
        {
            "stats": {
                "recognitions": rec_count,
                "translations": trans_count,
                "feedback_submitted": fb_count,
                "alphabet_classes": AlphabetVocabulary.objects.filter(active=True).count(),
                "word_vocabulary": WordVocabulary.objects.filter(active=True).count(),
            },
            "recent_recognitions": RecognitionHistorySerializer(recent_rec, many=True).data,
            "models": {
                "alphabet": get_model_status("alphabet"),
                "word": get_model_status("word"),
            },
        }
    )
