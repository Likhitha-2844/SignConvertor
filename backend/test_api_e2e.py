"""End-to-end API verification suite for SignConnect backend."""
import io
import os
import sys
from pathlib import Path

import numpy as np

BASE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django
django.setup()

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from signs.models import AlphabetVocabulary, DatasetUpdateLog, WordVocabulary


def assert_status(resp, expected, label):
    assert resp.status_code == expected, f"[{label}] Expected {expected}, got {resp.status_code}: {resp.data}"
    print(f"PASS  {label} ({resp.status_code})")


def run():
    client = APIClient()

    # 1. Public endpoints
    r = client.get("/api/health/")
    assert_status(r, 200, "GET /api/health/")
    assert r.data["models"]["word"]["status"] == "awaiting_training"

    r = client.get("/api/languages/")
    assert_status(r, 200, "GET /api/languages/")
    assert len(r.data) == 5

    # 2. Register & login user
    r = client.post(
        "/api/auth/register/",
        {"username": "e2e_user", "password": "Password123", "confirm_password": "Password123", "full_name": "E2E Tester"},
        format="json",
    )
    if r.status_code == 201:
        print("PASS  POST /api/auth/register/ (201)")
    else:
        print(f"INFO  register status {r.status_code} (may already exist)")

    r = client.post("/api/auth/login/", {"username": "demo", "password": "Demo@123"}, format="json")
    assert_status(r, 200, "POST /api/auth/login/ (demo)")
    demo_token = r.data["access"]

    r = client.post("/api/auth/login/", {"username": "admin", "password": "Admin@123"}, format="json")
    assert_status(r, 200, "POST /api/auth/login/ (admin)")
    admin_token = r.data["access"]

    # 3. Verify RBAC blocks non-admin from admin endpoints
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {demo_token}")
    r = client.get("/api/admin/overview/")
    assert_status(r, 403, "RBAC blocks demo user on /api/admin/overview/")

    r = client.get("/api/dashboard/summary/")
    assert_status(r, 200, "GET /api/dashboard/summary/ (demo)")

    # 4. Honest word model check (returns 503 awaiting_training, never fakes predictions)
    dummy_valid = np.random.uniform(0.1, 0.9, (30, 126)).astype(np.float32)
    r = client.post("/api/recognize/", {"mode": "word", "landmarks": dummy_valid.tolist()}, format="json")
    assert_status(r, 503, "POST /api/recognize/ word returns honest 503 awaiting_training")

    # 5. History create, list, delete
    r = client.post(
        "/api/history/",
        {"mode": "alphabet", "final_text": "HELLO WORLD", "recognized_tokens": [{"label": "H", "confidence": 0.95}], "avg_confidence": 0.95},
        format="json",
    )
    assert_status(r, 201, "POST /api/history/")
    hid = r.data["id"]
    r = client.delete(f"/api/history/recognition/{hid}/")
    assert_status(r, 200, "DELETE /api/history/recognition/<id>/")

    # 6. Feedback submit
    r = client.post(
        "/api/feedback/",
        {"mode": "alphabet", "predicted_label": "M", "suggested_label": "N", "confidence": 0.72, "comment": "E2E test"},
        format="json",
    )
    assert_status(r, 201, "POST /api/feedback/")
    fb_id = r.data["id"]

    # 7. Admin dataset CRUD + validation + transaction integrity
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
    r = client.get("/api/admin/overview/")
    assert_status(r, 200, "GET /api/admin/overview/ (admin)")
    assert r.data["stats"]["alphabet_samples"] == 519, f"Expected 519 samples, got {r.data['stats']['alphabet_samples']}"
    assert r.data["stats"]["word_classes"] >= 50

    # Reject invalid .npy shape
    bad_buf = io.BytesIO()
    np.save(bad_buf, np.zeros((10, 50), dtype=np.float32))
    bad_file = SimpleUploadedFile("bad.npy", bad_buf.getvalue(), content_type="application/octet-stream")
    r = client.post("/api/admin/alphabet/upload/", {"label": "Z", "files": bad_file}, format="multipart")
    assert_status(r, 400, "Reject invalid .npy shape (10,50)")

    # Upload valid .npy sample for Z (19 -> 20)
    z_before = AlphabetVocabulary.objects.get(label="Z").sample_count
    good_buf = io.BytesIO()
    np.save(good_buf, dummy_valid)
    good_file = SimpleUploadedFile("valid_z.npy", good_buf.getvalue(), content_type="application/octet-stream")
    r = client.post("/api/admin/alphabet/upload/", {"label": "Z", "session_id": "e2e_sess", "files": good_file}, format="multipart")
    assert_status(r, 201, "Upload valid .npy sample for Z")
    sample_id = r.data["saved"][0]["id"]
    assert AlphabetVocabulary.objects.get(label="Z").sample_count == z_before + 1

    # Delete uploaded test sample (20 -> 19)
    r = client.delete(f"/api/admin/alphabet/samples/{sample_id}/")
    assert_status(r, 200, "Delete uploaded Z test sample")
    assert AlphabetVocabulary.objects.get(label="Z").sample_count == z_before

    # Word CRUD: add, update, delete
    r = client.post("/api/admin/words/", {"label": "E2E_TEST_WORD", "category": "other"}, format="json")
    assert_status(r, 201, "POST /api/admin/words/")
    wid = r.data["id"]
    r = client.patch(f"/api/admin/words/{wid}/", {"gesture_verified": True, "isl_reference_notes": "Verified"}, format="json")
    assert_status(r, 200, "PATCH /api/admin/words/<id>/")
    assert r.data["gesture_verified"] is True
    r = client.delete(f"/api/admin/words/{wid}/")
    assert_status(r, 200, "DELETE /api/admin/words/<id>/")
    assert not WordVocabulary.objects.filter(id=wid).exists()

    # Clean up test feedback and confirm logs recorded
    r = client.patch(f"/api/admin/feedback/{fb_id}/", {"status": "resolved"}, format="json")
    assert_status(r, 200, "PATCH /api/admin/feedback/<id>/")

    assert DatasetUpdateLog.objects.filter(dataset_type="alphabet").exists()
    print("PASS  DatasetUpdateLog audit trail verified")
    print("\nALL E2E API CHECKS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    run()
