"""SignConnect-compatible INCLUDE-50 video -> (30, 126) extractor & DB importer.

Improvements over the raw extract_landmarks_30x126.py:
1. Uses SignConnect's exact wrist-x-sorted hand ordering (`backend/ml/features.py`)
   instead of raw left/right handedness labels, so extracted samples match live
   webcam recognition and the uploaded A-Z dataset convention identically.
2. Properly samples exactly 30 frames even on short clips (< 30 frames).
3. Validates every array with `validate_landmark_array()`.
4. With `--import-to-db`, saves validated .npy samples into SignConnect's
   `backend/datasets/words/` folder, creates `WordVocabulary` entries as needed,
   updates sample counts transactionally, and records `DatasetUpdateLog` rows.
   Never deletes or overwrites existing recorded samples.

Usage (from SignConnect root):
    # Extract .npy files AND import directly into SignConnect DB (preserving existing samples):
    python tools/SignConnect_INCLUDE50_Preparation_Kit/scripts/import_include50_to_signconnect.py ^
        --videos "D:\\datasets\\include50\\videos" ^
        --output "D:\\datasets\\include50_landmarks" ^
        --import-to-db

    # Or import already-extracted (30, 126) .npy files organized as <root>/<split>/<LABEL>/*.npy:
    python tools/SignConnect_INCLUDE50_Preparation_Kit/scripts/import_include50_to_signconnect.py ^
        --npy-root "D:\\datasets\\include50_landmarks\\landmarks" ^
        --import-to-db
"""
import argparse
import csv
import os
import sys
from pathlib import Path

import numpy as np

BACKEND_DIR = Path(__file__).resolve().parents[3] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from ml.features import SEQ_LEN, array_to_npy_bytes, extract_frame, validate_landmark_array

VIDEO_EXTS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}


def sample_frame_indices(total_frames: int, target: int = SEQ_LEN) -> list[int]:
    """Return `target` evenly-spaced frame indices (duplicates allowed when video < target)."""
    if total_frames <= 0:
        return []
    return np.linspace(0, total_frames - 1, target).round().astype(int).tolist()


def extract_video_30x126(video_path: Path, detector, mirror: bool = False):
    import cv2

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        cap.release()
        return None, "cannot_open"

    raw_frames = []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        raw_frames.append(frame)
    cap.release()

    if not raw_frames:
        return None, "no_frames"

    idxs = sample_frame_indices(len(raw_frames), SEQ_LEN)
    seq = []
    cache = {}
    for idx in idxs:
        if idx not in cache:
            frame = raw_frames[idx]
            if mirror:
                frame = cv2.flip(frame, 1)
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            res = detector.process(rgb)
            cache[idx] = extract_frame(res)
        seq.append(cache[idx])

    arr = np.asarray(seq, dtype=np.float32)
    ok, err, clean = validate_landmark_array(arr, allow_cast=True)
    if not ok or clean is None:
        return None, f"invalid: {err}"
    return clean, "ok"


def setup_django():
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    if "DB_ENGINE" not in os.environ:
        os.environ["DB_ENGINE"] = "sqlite"
    import django
    django.setup()


def import_sample_to_db(label: str, raw_bytes: bytes, orig_name: str, split: str, admin_user):
    from signs.models import WordVocabulary
    from signs.services import save_dataset_sample_from_bytes

    clean_label = label.strip().upper().replace("_", " ")
    WordVocabulary.objects.get_or_create(
        label=clean_label,
        defaults={
            "category": "other",
            "description": f"Imported INCLUDE-50 ISL word: {clean_label}.",
            "isl_reference_notes": "Source: ai4bharat/INCLUDE (Zenodo 4010759, CC-BY-4.0).",
            "gesture_verified": True,
            "is_initial_vocab": False,
            "created_by": admin_user,
        },
    )
    session_id = f"include50_{split}" if split else "include50"
    sample, _ = save_dataset_sample_from_bytes(
        dataset_type="word",
        label=clean_label,
        raw_bytes=raw_bytes,
        original_filename=orig_name,
        source="upload",
        session_id=session_id,
        signer_tag="include50",
        notes=f"Extracted with SignConnect wrist-x-sorted MediaPipe pipeline (split={split}).",
        admin=admin_user,
    )
    return sample


def main():
    ap = argparse.ArgumentParser(description="Extract INCLUDE-50 landmarks compatible with SignConnect.")
    ap.add_argument("--videos", help="Root directory of extracted INCLUDE-50 videos.")
    ap.add_argument("--output", help="Output folder for extracted .npy landmarks & CSV report.")
    ap.add_argument("--npy-root", help="Import already-extracted .npy files instead of running video extraction.")
    ap.add_argument("--mirror", action="store_true", help="Horizontally flip frames to match mirrored webcam previews.")
    ap.add_argument("--import-to-db", action="store_true", help="Register words and save valid samples into SignConnect DB.")
    args = ap.parse_args()

    if not args.videos and not args.npy_root:
        raise SystemExit("Provide either --videos <path> or --npy-root <path>.")

    admin_user = None
    if args.import_to_db:
        setup_django()
        from accounts.models import User
        admin_user = User.objects.filter(role="admin").first() or User.objects.filter(is_superuser=True).first()

    if args.npy_root:
        root = Path(args.npy_root)
        files = sorted(root.rglob("*.npy"))
        imported, failed = 0, 0
        for p in files:
            rel = p.relative_to(root)
            split = rel.parts[0] if len(rel.parts) >= 3 else "unspecified"
            label = rel.parts[1] if len(rel.parts) >= 3 else p.parent.name
            try:
                import_sample_to_db(label, p.read_bytes(), p.name, split, admin_user)
                imported += 1
            except Exception as exc:
                failed += 1
                print(f"SKIP {p}: {exc}")
        print(f"NPY import done: imported={imported}, skipped/failed={failed}")
        return

    import mediapipe as mp

    vroot = Path(args.videos)
    out = Path(args.output or (vroot.parent / "include50_landmarks"))
    vids = sorted([p for p in vroot.rglob("*") if p.is_file() and p.suffix.lower() in VIDEO_EXTS])
    if not vids:
        raise SystemExit(f"No video files found under {vroot}")

    report = []
    imported = 0
    with mp.solutions.hands.Hands(
        static_image_mode=False,
        max_num_hands=2,
        model_complexity=1,
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    ) as detector:
        for idx, p in enumerate(vids, 1):
            rel = p.relative_to(vroot)
            split = rel.parts[0] if len(rel.parts) >= 3 else "unspecified"
            label = rel.parts[1] if len(rel.parts) >= 3 else p.parent.name
            arr, status = extract_video_30x126(p, detector, mirror=args.mirror)
            row = {"video": str(p), "split": split, "label": label, "status": status}
            if arr is not None:
                dest = out / "landmarks" / split / label / f"{p.stem}.npy"
                dest.parent.mkdir(parents=True, exist_ok=True)
                raw_bytes = array_to_npy_bytes(arr)
                dest.write_bytes(raw_bytes)
                row["npy_file"] = str(dest)
                if args.import_to_db:
                    try:
                        import_sample_to_db(label, raw_bytes, f"{p.stem}.npy", split, admin_user)
                        imported += 1
                    except Exception as exc:
                        row["import_error"] = str(exc)
            report.append(row)
            if idx % 25 == 0 or idx == len(vids):
                print(f"[{idx}/{len(vids)}] valid={sum(r['status'] == 'ok' for r in report)} imported={imported}")

    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "extraction_report.csv"
    with open(report_path, "w", newline="", encoding="utf-8") as f:
        fieldnames = sorted({k for r in report for k in r})
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(report)
    print(f"Done. Report written to {report_path}")


if __name__ == "__main__":
    main()
