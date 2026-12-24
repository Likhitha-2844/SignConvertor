import uuid
from django.conf import settings
from django.db import models


class Language(models.Model):
    code = models.CharField(max_length=10, unique=True)       # en, hi, kn, ta, te
    name = models.CharField(max_length=40)
    native_name = models.CharField(max_length=60, blank=True)
    tts_code = models.CharField(max_length=15)                # en-IN, hi-IN, kn-IN, ta-IN, te-IN
    active = models.BooleanField(default=True)

    class Meta:
        db_table = "languages"
        ordering = ["id"]

    def __str__(self):
        return f"{self.name} ({self.code})"


class AlphabetVocabulary(models.Model):
    label = models.CharField(max_length=5, unique=True)       # A..Z
    description = models.TextField(blank=True)
    hand_count_hint = models.CharField(max_length=30, default="1 or 2 hands")
    sample_count = models.PositiveIntegerField(default=0)
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "alphabet_vocabulary"
        ordering = ["label"]

    def __str__(self):
        return self.label


class WordVocabulary(models.Model):
    CATEGORY_CHOICES = [
        ("greeting", "Greetings & Politeness"),
        ("response", "Responses"),
        ("daily", "Daily Needs"),
        ("place", "Places"),
        ("people", "People & Family"),
        ("question", "Questions"),
        ("action", "Actions & Verbs"),
        ("emotion", "Emotions & Descriptions"),
        ("health", "Health & Emergency"),
        ("work", "Work & Study"),
        ("other", "Other"),
    ]
    label = models.CharField(max_length=80, unique=True)      # HELLO, THANK YOU, ...
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default="other")
    description = models.TextField(blank=True)
    isl_reference_notes = models.TextField(
        blank=True,
        help_text="Reference notes for verifying the genuine ISL gesture (e.g., ISLRTC dictionary).",
    )
    gesture_verified = models.BooleanField(default=False)
    is_initial_vocab = models.BooleanField(default=False)
    sample_count = models.PositiveIntegerField(default=0)
    active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_words",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "word_vocabulary"
        ordering = ["label"]

    def __str__(self):
        return self.label


class BaseDatasetSample(models.Model):
    SOURCE_CHOICES = [
        ("initial_zip", "Initial Dataset ZIP"),
        ("upload", "File Upload (.npy)"),
        ("webcam", "Webcam Capture"),
    ]

    dataset_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    label = models.CharField(max_length=80, db_index=True)
    file_path = models.CharField(max_length=500, unique=True)  # relative to settings.DATASETS_DIR
    original_filename = models.CharField(max_length=255, blank=True)
    source = models.CharField(max_length=20, choices=SOURCE_CHOICES, default="upload")
    frames = models.PositiveIntegerField(default=30)
    features = models.PositiveIntegerField(default=126)
    dtype = models.CharField(max_length=20, default="float32")
    file_size = models.PositiveIntegerField(default=0)
    sha256_hash = models.CharField(max_length=64, blank=True, db_index=True)
    session_id = models.CharField(
        max_length=80,
        blank=True,
        db_index=True,
        help_text="Recording session ID used to avoid train/val/test leakage.",
    )
    signer_tag = models.CharField(max_length=60, blank=True)
    is_valid = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class AlphabetDatasetSample(BaseDatasetSample):
    vocabulary = models.ForeignKey(
        AlphabetVocabulary,
        on_delete=models.CASCADE,
        related_name="samples",
    )

    class Meta:
        db_table = "alphabet_dataset_samples"
        ordering = ["label", "-created_at"]

    def __str__(self):
        return f"Alphabet {self.label} - {self.dataset_id}"


class WordDatasetSample(BaseDatasetSample):
    vocabulary = models.ForeignKey(
        WordVocabulary,
        on_delete=models.CASCADE,
        related_name="samples",
    )

    class Meta:
        db_table = "word_dataset_samples"
        ordering = ["label", "-created_at"]

    def __str__(self):
        return f"Word {self.label} - {self.dataset_id}"


class ModelTrainingRecord(models.Model):
    MODEL_TYPES = [
        ("alphabet", "Alphabet BiLSTM Model"),
        ("word", "ISL Word BiLSTM Model"),
    ]
    STATUS_CHOICES = [
        ("queued", "Queued"),
        ("running", "Running"),
        ("completed", "Completed"),
        ("failed", "Failed"),
        ("rolled_back", "Rolled Back"),
    ]

    model_type = models.CharField(max_length=20, choices=MODEL_TYPES, db_index=True)
    version = models.CharField(max_length=40)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="queued")
    is_active = models.BooleanField(default=False, db_index=True)

    model_path = models.CharField(max_length=500, blank=True)
    labels_path = models.CharField(max_length=500, blank=True)
    metrics_path = models.CharField(max_length=500, blank=True)

    epochs_requested = models.PositiveIntegerField(default=80)
    epochs_completed = models.PositiveIntegerField(default=0)
    batch_size = models.PositiveIntegerField(default=16)

    total_samples = models.PositiveIntegerField(default=0)
    train_count = models.PositiveIntegerField(default=0)
    val_count = models.PositiveIntegerField(default=0)
    test_count = models.PositiveIntegerField(default=0)
    num_classes = models.PositiveIntegerField(default=0)

    train_accuracy = models.FloatField(null=True, blank=True)
    val_accuracy = models.FloatField(null=True, blank=True)
    test_accuracy = models.FloatField(null=True, blank=True)
    train_loss = models.FloatField(null=True, blank=True)
    val_loss = models.FloatField(null=True, blank=True)
    test_loss = models.FloatField(null=True, blank=True)
    macro_f1 = models.FloatField(null=True, blank=True)
    weighted_f1 = models.FloatField(null=True, blank=True)

    split_strategy = models.CharField(max_length=120, blank=True)
    architecture = models.CharField(max_length=160, default="BiLSTM(64) -> Dropout(0.3) -> BiLSTM(64) -> Dense(64) -> Softmax")
    preprocessing_version = models.CharField(max_length=40, default="wrist_x_sorted_centered_scaled_v1")

    loss_history = models.JSONField(default=list, blank=True)
    accuracy_history = models.JSONField(default=list, blank=True)
    class_labels = models.JSONField(default=list, blank=True)
    class_report = models.JSONField(default=dict, blank=True)
    confusion_matrix = models.JSONField(default=list, blank=True)
    class_distribution = models.JSONField(default=dict, blank=True)

    notes = models.TextField(blank=True)
    error_message = models.TextField(blank=True)

    started_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="training_runs",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    activated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "model_training_records"
        ordering = ["-created_at"]
        unique_together = ("model_type", "version")

    def __str__(self):
        return f"{self.model_type} {self.version} ({self.status})"


class RecognitionHistory(models.Model):
    MODE_CHOICES = [
        ("alphabet", "Alphabet Recognition"),
        ("word", "ISL Word Recognition"),
    ]
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="recognition_history",
    )
    mode = models.CharField(max_length=20, choices=MODE_CHOICES, default="alphabet")
    recognized_tokens = models.JSONField(default=list, blank=True)
    final_text = models.TextField()
    avg_confidence = models.FloatField(default=0.0)
    translated_text = models.TextField(blank=True)
    language = models.CharField(max_length=10, default="en")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "recognition_history"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user.username} [{self.mode}]: {self.final_text[:40]}"


class TranslationHistory(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="translation_history",
    )
    recognition = models.ForeignKey(
        RecognitionHistory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="translations",
    )
    original_text = models.TextField()
    translated_text = models.TextField()
    source_language = models.CharField(max_length=10, default="en")
    target_language = models.CharField(max_length=10, default="en")
    target_language_name = models.CharField(max_length=40, default="English")
    provider = models.CharField(max_length=50, default="deep_translator")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "translation_history"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.source_language}->{self.target_language}: {self.original_text[:30]}"


class Feedback(models.Model):
    MODE_CHOICES = [
        ("alphabet", "Alphabet"),
        ("word", "ISL Word"),
    ]
    STATUS_CHOICES = [
        ("pending", "Pending Review"),
        ("reviewed", "Reviewed"),
        ("resolved", "Resolved"),
    ]
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="feedbacks",
    )
    mode = models.CharField(max_length=20, choices=MODE_CHOICES, default="alphabet")
    predicted_label = models.CharField(max_length=80)
    suggested_label = models.CharField(max_length=80)
    confidence = models.FloatField(default=0.0)
    sentence_context = models.TextField(blank=True)
    comment = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_feedbacks",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "feedback"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.predicted_label} -> {self.suggested_label} ({self.mode})"


class DatasetUpdateLog(models.Model):
    DATASET_TYPES = [
        ("alphabet", "Alphabet"),
        ("word", "ISL Word"),
    ]
    dataset_type = models.CharField(max_length=20, choices=DATASET_TYPES, db_index=True)
    action = models.CharField(max_length=40)
    label = models.CharField(max_length=80, blank=True)
    sample_id = models.CharField(max_length=64, blank=True)
    file_path = models.CharField(max_length=500, blank=True)
    status = models.CharField(max_length=20, default="success")
    message = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    admin = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="dataset_logs",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dataset_update_logs"
        ordering = ["-created_at"]

    def __str__(self):
        return f"[{self.dataset_type}] {self.action} {self.label} ({self.status})"
