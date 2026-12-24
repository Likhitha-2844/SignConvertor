import argparse, shutil
from pathlib import Path
import pandas as pd
from datasets import load_dataset

EXTS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--videos-root", required=True)
    ap.add_argument("--output", required=True)
    ap.add_argument("--dataset-id", default="ai4bharat/INCLUDE")
    a = ap.parse_args()
    ds = load_dataset(a.dataset_id)
    rows = []
    for split, part in ds.items():
        for r in part:
            if bool(r.get("include_50", False)):
                rows.append({"split": split, "label": str(r.get("label","")).strip(),
                             "parent_label": str(r.get("parent_label","")).strip(),
                             "video_path": str(r.get("video_path","")).strip()})
    if not rows:
        raise SystemExit("No INCLUDE-50 rows found in metadata.")
    root, out = Path(a.videos_root), Path(a.output)
    allvid = [p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in EXTS]
    byname = {}
    for p in allvid: byname.setdefault(p.name.lower(), []).append(p)
    copied, missing = [], []
    for r in rows:
        rel = Path(r["video_path"].replace("\\\\","/"))
        candidates = [root / rel] + byname.get(rel.name.lower(), [])
        src = next((p for p in candidates if p.exists() and p.is_file()), None)
        if src is None:
            missing.append(r); continue
        label = r["label"] or r["parent_label"] or "UNLABELLED"
        dest = out / "videos" / r["split"] / label / src.name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.exists(): shutil.copy2(src, dest)
        copied.append({**r, "source_file": str(src), "output_file": str(dest)})
    out.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(copied).to_csv(out / "manifest.csv", index=False)
    pd.DataFrame(missing).to_csv(out / "unmatched.csv", index=False)
    print(f"Metadata rows: {len(rows)} | copied: {len(copied)} | unmatched: {len(missing)}")
    print(f"Review {out/'unmatched.csv'} before training.")

if __name__ == "__main__": main()
