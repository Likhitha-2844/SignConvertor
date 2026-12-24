from rest_framework import serializers
from .models import (
    AlphabetDatasetSample,
    AlphabetVocabulary,
    DatasetUpdateLog,
    Feedback,
    Language,
    ModelTrainingRecord,
    RecognitionHistory,
    TranslationHistory,
    WordDatasetSample,
    WordVocabulary,
)


class LanguageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Language
        fields = ["code", "name", "native_name", "tts_code", "active"]


class AlphabetVocabularySerializer(serializers.ModelSerializer):
    class Meta:
        model = AlphabetVocabulary
        fields = ["id", "label", "description", "hand_count_hint", "sample_count", "active", "created_at", "updated_at"]


class WordVocabularySerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    ready_for_training = serializers.SerializerMethodField()

    class Meta:
        model = WordVocabulary
        fields = [
            "id",
            "label",
            "category",
            "category_display",
            "description",
            "isl_reference_notes",
            "gesture_verified",
            "is_initial_vocab",
            "sample_count",
            "ready_for_training",
            "active",
            "created_at",
            "updated_at",
        ]

    def get_ready_for_training(self, obj):
        return obj.sample_count >= 5


class AlphabetDatasetSampleSerializer(serializers.ModelSerializer):
    added_by_username = serializers.CharField(source="added_by.username", read_only=True, default=None)

    class Meta:
        model = AlphabetDatasetSample
        fields = [
            "id",
            "dataset_id",
            "label",
            "file_path",
            "original_filename",
            "source",
            "frames",
            "features",
            "dtype",
            "file_size",
            "sha256_hash",
            "session_id",
            "signer_tag",
            "is_valid",
            "notes",
            "added_by_username",
            "created_at",
            "updated_at",
        ]


class WordDatasetSampleSerializer(serializers.ModelSerializer):
    added_by_username = serializers.CharField(source="added_by.username", read_only=True, default=None)

    class Meta:
        model = WordDatasetSample
        fields = [
            "id",
            "dataset_id",
            "label",
            "file_path",
            "original_filename",
            "source",
            "frames",
            "features",
            "dtype",
            "file_size",
            "sha256_hash",
            "session_id",
            "signer_tag",
            "is_valid",
            "notes",
            "added_by_username",
            "created_at",
            "updated_at",
        ]


class ModelTrainingRecordSerializer(serializers.ModelSerializer):
    started_by_username = serializers.CharField(source="started_by.username", read_only=True, default=None)

    class Meta:
        model = ModelTrainingRecord
        fields = [
            "id",
            "model_type",
            "version",
            "status",
            "is_active",
            "model_path",
            "labels_path",
            "epochs_requested",
            "epochs_completed",
            "batch_size",
            "total_samples",
            "train_count",
            "val_count",
            "test_count",
            "num_classes",
            "train_accuracy",
            "val_accuracy",
            "test_accuracy",
            "train_loss",
            "val_loss",
            "test_loss",
            "macro_f1",
            "weighted_f1",
            "split_strategy",
            "architecture",
            "preprocessing_version",
            "loss_history",
            "accuracy_history",
            "class_labels",
            "class_report",
            "confusion_matrix",
            "class_distribution",
            "notes",
            "error_message",
            "started_by_username",
            "created_at",
            "completed_at",
            "activated_at",
        ]


class RecognitionHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = RecognitionHistory
        fields = [
            "id",
            "mode",
            "recognized_tokens",
            "final_text",
            "avg_confidence",
            "translated_text",
            "language",
            "created_at",
        ]


class TranslationHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = TranslationHistory
        fields = [
            "id",
            "recognition",
            "original_text",
            "translated_text",
            "source_language",
            "target_language",
            "target_language_name",
            "provider",
            "created_at",
        ]


class FeedbackSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = Feedback
        fields = [
            "id",
            "username",
            "mode",
            "predicted_label",
            "suggested_label",
            "confidence",
            "sentence_context",
            "comment",
            "status",
            "created_at",
            "updated_at",
        ]


class DatasetUpdateLogSerializer(serializers.ModelSerializer):
    admin_username = serializers.CharField(source="admin.username", read_only=True, default=None)

    class Meta:
        model = DatasetUpdateLog
        fields = [
            "id",
            "dataset_type",
            "action",
            "label",
            "sample_id",
            "file_path",
            "status",
            "message",
            "metadata",
            "admin_username",
            "created_at",
        ]
