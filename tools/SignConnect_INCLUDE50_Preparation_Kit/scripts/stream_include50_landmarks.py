"""Stream genuine INCLUDE-50 MediaPipe hand landmarks into SignConnect.

Source: https://huggingface.co/datasets/danielelvs/multilingual-islr-mediapipe
(derived directly from the official AI4Bharat INCLUDE-50 Indian Sign Language
dataset, Zenodo 4010759).

Why stream `frames.csv` instead of downloading 56.75 GB of raw Zenodo videos?
- `manifest.json` confirms the first ~1.87 GB of `frames.csv` contains ALL
  958 genuine INCLUDE-50 samples (60,897 frames across all 50 official ISL classes).
- We stream only those ~1.87 GB, extract the 126 hand landmarks (`hand_0` + `hand_1`),
  and stop the moment `dataset != "include50"`.
- Every sequence is resampled to 30 frames, ordered identically to SignConnect's
  `backend/ml/features.py` (wrist-x ascending, single hand in slot 0), validated,
  and saved transactionally into `WordVocabulary` and `WordDatasetSample`.
- Existing user-recorded webcam word samples are preserved untouched.
"""
import csv
import io
import os
import sys
import time
import urllib.request
from collections import defaultdict
from pathlib import Path

import numpy as np

BACKEND_DIR = Path(__file__).resolve().parents[3] / "backend"
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
os.environ.setdefault("DB_ENGINE", "sqlite")

import django
django.setup()

from accounts.models import User
from ml.features import N_HAND, SEQ_LEN, array_to_npy_bytes, extract_frame_from_hands, validate_landmark_array
from signs.models import DatasetUpdateLog, WordDatasetSample, WordVocabulary
from signs.services import save_dataset_sample_from_bytes

BASE_URL = "https://huggingface.co/datasets/danielelvs/multilingual-islr-mediapipe/resolve/main/"
UA = {"User-Agent": "SignConnect/1.0"}


def fetch_include50_classes() -> dict[str, tuple[str, str]]:
    """Map class_id (e.g., 'include50::18') -> (LABEL, category_name)."""
    txt = urllib.request.urlopen(
        urllib.request.Request(BASE_URL + "classes.csv", headers=UA), timeout=20
    ).read().decode("utf-8")
    mapping = {}
    for row in csv.DictReader(io.StringIO(txt)):
        cid = row["class_id"].strip()
        if cid.startswith("include50::"):
            label = row["label"].strip().upper()
            category = row.get("category_name", "other").strip()
            mapping[cid] = (label, category)
    return mapping


def map_category(raw_cat: str) -> str:
    low = (raw_cat or "").lower()
    if "greet" in low:
        return "greeting"
    if "place" in low:
        return "place"
    if "people" in low or "job" in low:
        return "people"
    if "time" in low or "day" in low or "season" in low:
        return "daily"
    if "adj" in low:
        return "emotion"
    if "home" in low or "cloth" in low or "electron" in low:
        return "daily"
    return "other"


def parse_hand_63(cols: list[str], start: int) -> np.ndarray | None:
    vals = []
    for v in cols[start : start + 63]:
        if not v:
            return None
        try:
            vals.append(float(v))
        except ValueError:
            return None
    if len(vals) != 63:
        return None
    arr = np.asarray(vals, dtype=np.float32).reshape(N_HAND, 3)
    if not np.any(arr != 0):
        return None
    return arr


def main():
    t_start = time.time()
    print("1) Fetching INCLUDE-50 class map from Hugging Face...")
    class_map = fetch_include50_classes()
    print(f"   Loaded {len(class_map)} official INCLUDE-50 classes.")

    admin_user = User.objects.filter(role="admin").first() or User.objects.filter(is_superuser=True).first()

    # Track per-sample frames: sample_id -> (class_id, split, list[(frame_id, vec126)])
    samples_meta: dict[str, tuple[str, str]] = {}
    samples_frames: dict[str, list[tuple[int, np.ndarray]]] = defaultdict(list)

    print("2) Streaming INCLUDE-50 frames from frames.csv (auto-resuming on hiccups)...")
    byte_pos = 0
    header = None
    h0_start = None
    h1_start = None
    carry = b""
    seen_include50 = False
    done_include50 = False
    frames_parsed = 0
    last_log = time.time()
    retries = 0
    max_retries = 12

    while not done_include50:
        headers = dict(UA)
        if byte_pos > 0:
            headers["Range"] = f"bytes={byte_pos}-"
        try:
            req = urllib.request.Request(BASE_URL + "frames.csv", headers=headers)
            with urllib.request.urlopen(req, timeout=60) as resp:
                while not done_include50:
                    chunk = resp.read(524288)  # 512 KB chunks
                    if not chunk:
                        done_include50 = True
                        break
                    byte_pos += len(chunk)
                    retries = 0
                    data = carry + chunk
                    lines = data.split(b"\n")
                    carry = lines.pop()  # incomplete trailing line

                    for raw_line in lines:
                        if not raw_line:
                            continue
                        if header is None:
                            header = raw_line.decode("utf-8").strip().split(",")
                            h0_start = header.index("hand_0_0_x")
                            h1_start = header.index("hand_1_0_x")
                            print(f"   Schema verified: {len(header)} cols, hand_0@{h0_start}, hand_1@{h1_start}")
                            continue

                        # Fast prefix check before decoding full 1641-column line
                        if raw_line.startswith(b"include50,"):
                            seen_include50 = True
                        elif seen_include50:
                            # We passed the entire include50 block!
                            print(f"   Reached end of INCLUDE-50 block at {byte_pos/1e6:.1f} MB ({frames_parsed} frames).")
                            done_include50 = True
                            break
                        else:
                            continue

                        cols = raw_line.decode("utf-8", errors="ignore").rstrip("\r").split(",")
                        if len(cols) < h1_start + 63:
                            continue

                        class_id = cols[1]
                        sample_id = cols[2]
                        frame_id_str = cols[5]
                        split = cols[7] or "unspecified"
                        try:
                            frame_id = int(frame_id_str)
                        except ValueError:
                            frame_id = len(samples_frames[sample_id])

                        hands = []
                        if cols[8] != "True":
                            h0 = parse_hand_63(cols, h0_start)
                            if h0 is not None:
                                hands.append(h0)
                        if cols[9] != "True":
                            h1 = parse_hand_63(cols, h1_start)
                            if h1 is not None:
                                hands.append(h1)

                        vec126 = extract_frame_from_hands(hands)
                        samples_meta[sample_id] = (class_id, split)
                        samples_frames[sample_id].append((frame_id, vec126))
                        frames_parsed += 1

                    now = time.time()
                    if now - last_log >= 10.0:
                        elapsed = now - t_start
                        rate = (byte_pos / 1e6) / max(elapsed, 1e-3)
                        print(
                            f"   Progress: {byte_pos/1e6:7.1f} MB | {frames_parsed:6d} frames | "
                            f"{len(samples_frames):3d} clips | {rate:.2f} MB/s | {elapsed:.0f}s",
                            flush=True,
                        )
                        last_log = now
        except Exception as exc:
            retries += 1
            print(f"   Stream interrupted at {byte_pos/1e6:.1f} MB ({exc}); retry {retries}/{max_retries}...", flush=True)
            if retries >= max_retries:
                raise
            time.sleep(3)

    print(f"3) Parsed {frames_parsed} INCLUDE-50 frames across {len(samples_frames)} clips. Importing into SignConnect DB...")

    # Pre-register any missing vocabulary words cleanly
    for cid, (label, raw_cat) in sorted(class_map.items()):
        WordVocabulary.objects.get_or_create(
            label=label,
            defaults={
                "category": map_category(raw_cat),
                "description": f"Official INCLUDE-50 Indian Sign Language word ({raw_cat}).",
                "isl_reference_notes": "Source: AI4Bharat INCLUDE-50 (Zenodo 4010759, CC-BY-4.0) via danielelvs/multilingual-islr-mediapipe (MIT).",
                "gesture_verified": True,
                "is_initial_vocab": False,
                "created_by": admin_user,
            },
        )

    imported = 0
    skipped_existing = 0
    skipped_invalid = 0
    per_class = defaultdict(int)

    for sample_id, frames in sorted(samples_frames.items()):
        class_id, split = samples_meta[sample_id]
        if class_id not in class_map:
            skipped_invalid += 1
            continue
        label, _ = class_map[class_id]
        orig_name = f"include50_{sample_id.split('::')[-1]}.npy"

        # Skip if already imported on a previous run
        if WordDatasetSample.objects.filter(original_filename=orig_name).exists():
            skipped_existing += 1
            continue

        frames.sort(key=lambda x: x[0])
        idxs = np.linspace(0, len(frames) - 1, SEQ_LEN).round().astype(int)
        seq = np.asarray([frames[i][1] for i in idxs], dtype=np.float32)

        ok, err, clean = validate_landmark_array(seq, allow_cast=True)
        if not ok or clean is None:
            skipped_invalid += 1
            continue

        try:
            save_dataset_sample_from_bytes(
                dataset_type="word",
                label=label,
                raw_bytes=array_to_npy_bytes(clean),
                original_filename=orig_name,
                source="upload",
                session_id=f"include50_{split}",
                signer_tag="include50",
                notes=f"Official INCLUDE-50 genuine MediaPipe hand landmarks (split={split}).",
                admin=admin_user,
            )
            imported += 1
            per_class[label] += 1
        except Exception as exc:
            skipped_invalid += 1
            if skipped_invalid <= 10:
                print(f"   SKIP {sample_id} ({label}): {exc}")

    DatasetUpdateLog.objects.create(
        dataset_type="word",
        action="import_include50",
        label="INCLUDE-50",
        status="success",
        message=(
            f"Imported {imported} genuine INCLUDE-50 samples across {len(per_class)} classes "
            f"(skipped existing={skipped_existing}, invalid={skipped_invalid})."
        ),
        metadata={"imported": imported, "classes": len(per_class), "skipped_existing": skipped_existing, "skipped_invalid": skipped_invalid},
        admin=admin_user,
    )

    total_words = WordVocabulary.objects.count()
    total_samples = WordDatasetSample.objects.filter(is_valid=True).count()
    ready_words = WordVocabulary.objects.filter(sample_count__gte=5).count()
    elapsed = time.time() - t_start
    print("=" * 60)
    print(f"DONE in {elapsed/60:.1f} min!")
    print(f"Imported now:       {imported} samples across {len(per_class)} INCLUDE-50 classes")
    print(f"Skipped existing:   {skipped_existing}")
    print(f"Skipped invalid:    {skipped_invalid}")
    print(f"DB Total words:     {total_words}")
    print(f"DB Total samples:   {total_samples}")
    print(f"Words ready (5+):   {ready_words}")
    print("=" * 60)


if __name__ == "__main__":
    main()
