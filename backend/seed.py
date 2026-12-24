"""Idempotent seed script for SignConnect.

Seeds:
1. UserRole rows ('user', 'admin').
2. Default admin account (admin / Admin@123) and demo user (demo / Demo@123).
3. 5 supported Indian languages (English, Hindi, Kannada, Tamil, Telugu).
4. All 26 A-Z AlphabetVocabulary rows and synchronizes all actual extracted .npy
   samples from datasets/alphabet/ into AlphabetDatasetSample.
5. 52 commonly used Indian Sign Language WordVocabulary entries (honestly marked
   with sample_count=0 and gesture_verified=False until genuine gesture recordings
   are collected and reviewed).
"""
import hashlib
import os
import string
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django
django.setup()

import numpy as np
from django.conf import settings
from accounts.models import User, UserRole
from ml.features import validate_landmark_array
from signs.models import (
    AlphabetDatasetSample,
    AlphabetVocabulary,
    DatasetUpdateLog,
    Language,
    WordVocabulary,
)

LANGUAGES = [
    {"code": "en", "name": "English", "native_name": "English", "tts_code": "en-IN"},
    {"code": "hi", "name": "Hindi", "native_name": "हिन्दी", "tts_code": "hi-IN"},
    {"code": "kn", "name": "Kannada", "native_name": "ಕನ್ನಡ", "tts_code": "kn-IN"},
    {"code": "ta", "name": "Tamil", "native_name": "தமிழ்", "tts_code": "ta-IN"},
    {"code": "te", "name": "Telugu", "native_name": "తెలుగు", "tts_code": "te-IN"},
]

INITIAL_ISL_WORDS = [
    ("HELLO", "greeting"),
    ("THANK YOU", "greeting"),
    ("GOOD MORNING", "greeting"),
    ("GOOD NIGHT", "greeting"),
    ("WELCOME", "greeting"),
    ("PLEASE", "greeting"),
    ("SORRY", "greeting"),
    ("THANKS", "greeting"),
    ("EXCUSE ME", "greeting"),
    ("YES", "response"),
    ("NO", "response"),
    ("UNDERSTAND", "response"),
    ("HELP", "daily"),
    ("WATER", "daily"),
    ("FOOD", "daily"),
    ("MONEY", "daily"),
    ("TIME", "daily"),
    ("BOOK", "work"),
    ("WORK", "work"),
    ("HOME", "place"),
    ("SCHOOL", "place"),
    ("COLLEGE", "place"),
    ("HOSPITAL", "place"),
    ("FRIEND", "people"),
    ("FAMILY", "people"),
    ("MOTHER", "people"),
    ("FATHER", "people"),
    ("BROTHER", "people"),
    ("SISTER", "people"),
    ("DOCTOR", "health"),
    ("TEACHER", "people"),
    ("NAME", "question"),
    ("WHAT", "question"),
    ("WHERE", "question"),
    ("WHEN", "question"),
    ("WHY", "question"),
    ("HOW", "question"),
    ("COME", "action"),
    ("GO", "action"),
    ("STOP", "action"),
    ("WAIT", "action"),
    ("SIT", "action"),
    ("STAND", "action"),
    ("EAT", "action"),
    ("DRINK", "action"),
    ("SLEEP", "action"),
    ("LEARN", "work"),
    ("HAPPY", "emotion"),
    ("SAD", "emotion"),
    ("LOVE", "emotion"),
    ("GOOD", "emotion"),
    ("BAD", "emotion"),
]


def seed_roles_and_users():
    user_role, _ = UserRole.objects.get_or_create(
        name="user",
        defaults={
            "display_name": "Standard User",
            "description": "Can use sign recognition, translation, speech, history, and feedback.",
            "can_manage_datasets": False,
            "can_train_models": False,
            "can_manage_users": False,
        },
    )
    admin_role, _ = UserRole.objects.get_or_create(
        name="admin",
        defaults={
            "display_name": "Administrator",
            "description": "Full control over datasets, vocabulary, model training, versions, and feedback.",
            "can_manage_datasets": True,
            "can_train_models": True,
            "can_manage_users": True,
        },
    )

    admin_user, created = User.objects.get_or_create(
        username="admin",
        defaults={
            "email": "admin@signconnect.local",
            "full_name": "SignConnect Administrator",
            "role": "admin",
            "role_ref": admin_role,
            "is_staff": True,
            "is_superuser": True,
        },
    )
    if created:
        admin_user.set_password("Admin@123")
        admin_user.save()
        print("Created admin user: admin / Admin@123")

    demo_user, created = User.objects.get_or_create(
        username="demo",
        defaults={
            "email": "demo@signconnect.local",
            "full_name": "Demo User",
            "role": "user",
            "role_ref": user_role,
            "preferred_language": "en",
        },
    )
    if created:
        demo_user.set_password("Demo@123")
        demo_user.save()
        print("Created demo user: demo / Demo@123")

    return admin_user


def seed_languages():
    for item in LANGUAGES:
        Language.objects.update_or_create(
            code=item["code"],
            defaults={
                "name": item["name"],
                "native_name": item["native_name"],
                "tts_code": item["tts_code"],
                "active": True,
            },
        )
    print(f"Seeded {len(LANGUAGES)} languages.")


def seed_alphabet_and_sync(admin_user):
    alpha_dir = Path(settings.ALPHABET_DATASET_DIR)
    single_hand_letters = {"C", "L", "O", "U", "V", "Y"}
    synced = 0
    invalid = 0

    for letter in string.ascii_uppercase:
        hint = "1 hand (typical)" if letter in single_hand_letters else "1 or 2 hands"
        vocab, _ = AlphabetVocabulary.objects.get_or_create(
            label=letter,
            defaults={
                "description": f"Indian Sign Language manual alphabet letter '{letter}'.",
                "hand_count_hint": hint,
                "active": True,
            },
        )
        folder = alpha_dir / letter
        if folder.exists():
            for npy_file in sorted(folder.glob("*.npy")):
                rel_path = f"alphabet/{letter}/{npy_file.name}"
                if AlphabetDatasetSample.objects.filter(file_path=rel_path).exists():
                    continue
                try:
                    raw = npy_file.read_bytes()
                    arr = np.load(str(npy_file), allow_pickle=False)
                    ok, _, clean = validate_landmark_array(arr, allow_cast=True)
                    if not ok or clean is None:
                        invalid += 1
                        continue
                    AlphabetDatasetSample.objects.create(
                        vocabulary=vocab,
                        label=letter,
                        file_path=rel_path,
                        original_filename=npy_file.name,
                        source="initial_zip",
                        frames=int(clean.shape[0]),
                        features=int(clean.shape[1]),
                        dtype=str(clean.dtype),
                        file_size=len(raw),
                        sha256_hash=hashlib.sha256(raw).hexdigest(),
                        session_id="",
                        is_valid=True,
                        notes="Imported from uploaded dataset.zip",
                        added_by=admin_user,
                    )
                    synced += 1
                except Exception as exc:
                    invalid += 1
                    print(f"Skipped {rel_path}: {exc}")

        vocab.sample_count = AlphabetDatasetSample.objects.filter(vocabulary=vocab, is_valid=True).count()
        vocab.save(update_fields=["sample_count", "updated_at"])

    if synced > 0:
        DatasetUpdateLog.objects.create(
            dataset_type="alphabet",
            action="sync",
            label="A-Z",
            status="success",
            message=f"Synchronized {synced} validated alphabet samples from uploaded dataset.zip ({invalid} invalid skipped).",
            metadata={"synced": synced, "invalid": invalid},
            admin=admin_user,
        )
    total = AlphabetDatasetSample.objects.filter(is_valid=True).count()
    print(f"Alphabet sync complete: {synced} newly added, {total} total valid samples in DB.")


def seed_isl_words(admin_user):
    created_count = 0
    for label, category in INITIAL_ISL_WORDS:
        _, created = WordVocabulary.objects.get_or_create(
            label=label,
            defaults={
                "category": category,
                "description": f"Commonly used Indian Sign Language word: {label}.",
                "isl_reference_notes": "Awaiting verified ISL gesture recording (e.g., ISLRTC dictionary reference).",
                "gesture_verified": False,
                "is_initial_vocab": True,
                "sample_count": 0,
                "active": True,
                "created_by": admin_user,
            },
        )
        if created:
            created_count += 1
    print(f"ISL word vocabulary seeded: {created_count} newly added, {WordVocabulary.objects.count()} total words.")


if __name__ == "__main__":
    admin = seed_roles_and_users()
    seed_languages()
    seed_alphabet_and_sync(admin)
    seed_isl_words(admin)
    print("Seed completed successfully.")
