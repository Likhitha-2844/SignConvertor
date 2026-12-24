from django.contrib import admin
from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from accounts import views as account_views
from signs import admin_views, views as sign_views

urlpatterns = [
    path("admin/", admin.site.urls),

    # Health & public metadata
    path("api/health/", sign_views.health_check),
    path("api/languages/", sign_views.languages_list),

    # Authentication & user profile
    path("api/auth/register/", account_views.register_view),
    path("api/auth/login/", account_views.SignConnectLoginView.as_view()),
    path("api/auth/token/refresh/", TokenRefreshView.as_view()),
    path("api/auth/profile/", account_views.profile_view),
    path("api/auth/change-password/", account_views.change_password_view),

    # User dashboard & recognition
    path("api/dashboard/summary/", sign_views.user_dashboard_summary_view),
    path("api/models/status/", sign_views.model_status_view),
    path("api/models/status/<str:model_type>/", sign_views.model_status_view),
    path("api/vocabulary/", sign_views.vocabulary_view),
    path("api/recognize/", sign_views.recognize_sign),
    path("api/translate/", sign_views.translate_text_view),
    path("api/tts/", sign_views.tts_audio_view),

    # History & feedback
    path("api/history/", sign_views.recognition_history_view),
    path("api/history/recognition/<int:pk>/", sign_views.delete_recognition_history_view),
    path("api/history/translation/<int:pk>/", sign_views.delete_translation_history_view),
    path("api/feedback/", sign_views.feedback_view),

    # Admin overview & users
    path("api/admin/overview/", admin_views.admin_overview_view),
    path("api/admin/users/", account_views.admin_users_list_view),
    path("api/admin/feedback/", admin_views.admin_feedback_list_view),
    path("api/admin/feedback/<int:pk>/", admin_views.admin_feedback_update_view),
    path("api/admin/logs/", admin_views.admin_dataset_logs_view),

    # Admin alphabet dataset management
    path("api/admin/alphabet/classes/", admin_views.admin_alphabet_classes_view),
    path("api/admin/alphabet/classes/<str:label>/", admin_views.admin_alphabet_class_update_view),
    path("api/admin/alphabet/samples/", admin_views.admin_alphabet_samples_view),
    path("api/admin/alphabet/upload/", admin_views.admin_alphabet_upload_view),
    path("api/admin/alphabet/capture/", admin_views.admin_alphabet_capture_view),
    path("api/admin/alphabet/samples/<int:pk>/", admin_views.admin_alphabet_sample_detail_view),
    path("api/admin/alphabet/samples/<int:pk>/replace/", admin_views.admin_alphabet_sample_replace_view),

    # Admin ISL word vocabulary & dataset management
    path("api/admin/words/", admin_views.admin_words_view),
    path("api/admin/words/<int:pk>/", admin_views.admin_word_detail_view),
    path("api/admin/words/samples/", admin_views.admin_word_samples_view),
    path("api/admin/words/upload/", admin_views.admin_word_upload_view),
    path("api/admin/words/capture/", admin_views.admin_word_capture_view),
    path("api/admin/words/samples/<int:pk>/", admin_views.admin_word_sample_detail_view),
    path("api/admin/words/samples/<int:pk>/replace/", admin_views.admin_word_sample_replace_view),

    # Admin model training, versioning & reports
    path("api/admin/models/", admin_views.admin_models_list_view),
    path("api/admin/models/train/", admin_views.admin_train_model_view),
    path("api/admin/models/<int:pk>/", admin_views.admin_training_record_detail_view),
    path("api/admin/models/<int:pk>/activate/", admin_views.admin_activate_model_view),
    path("api/admin/models/rollback/", admin_views.admin_rollback_model_view),
]
