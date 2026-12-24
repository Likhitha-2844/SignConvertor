from django.contrib import admin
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

admin.site.register(Language)
admin.site.register(AlphabetVocabulary)
admin.site.register(WordVocabulary)
admin.site.register(AlphabetDatasetSample)
admin.site.register(WordDatasetSample)
admin.site.register(ModelTrainingRecord)
admin.site.register(RecognitionHistory)
admin.site.register(TranslationHistory)
admin.site.register(Feedback)
admin.site.register(DatasetUpdateLog)
