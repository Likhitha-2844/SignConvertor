import argparse, csv
from pathlib import Path
import cv2, mediapipe as mp, numpy as np
from tqdm import tqdm

EXTS = {".mp4", ".mov", ".avi", ".mkv", ".webm"}

def indices(n):
    return np.linspace(0, max(0,n-1), 30).round().astype(int).tolist()

def features(result):
    hands = np.zeros((2,21,3), dtype=np.float32)
    if result.multi_hand_landmarks and result.multi_handedness:
        for landmarks, handed in zip(result.multi_hand_landmarks, result.multi_handedness):
            side = handed.classification[0].label.lower()
            idx = 0 if side == "left" else 1
            for j, lm in enumerate(landmarks.landmark):
                hands[idx,j] = [lm.x,lm.y,lm.z]
    return hands.reshape(126)

def convert(path, detector):
    cap = cv2.VideoCapture(str(path))
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    if not cap.isOpened() or n <= 0:
        cap.release(); return None, "cannot_open"
    wanted, seq, i = set(indices(n)), [], 0
    while True:
        ok, frame = cap.read()
        if not ok: break
        if i in wanted:
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            seq.append(features(detector.process(rgb)))
        i += 1
    cap.release()
    if len(seq) != 30: return None, f"only_{len(seq)}_frames"
    arr = np.asarray(seq, dtype=np.float32)
    if not np.any(arr): return None, "no_hands_detected"
    return arr, "ok"

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--input",required=True); ap.add_argument("--output",required=True)
    a=ap.parse_args()
    src=Path(a.input); root=src/"videos"
    if not root.exists(): root=src
    out=Path(a.output)
    vids=[p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in EXTS]
    report=[]
    with mp.solutions.hands.Hands(static_image_mode=False,max_num_hands=2,
        model_complexity=1,min_detection_confidence=0.5,min_tracking_confidence=0.5) as detector:
        for p in tqdm(vids):
            rel=p.relative_to(root)
            split=rel.parts[0] if len(rel.parts)>=3 else "unspecified"
            label=rel.parts[1] if len(rel.parts)>=3 else p.parent.name
            arr,status=convert(p,detector)
            row={"video":str(p),"split":split,"label":label,"status":status}
            if arr is not None:
                dest=out/"landmarks"/split/label/(p.stem+".npy")
                dest.parent.mkdir(parents=True,exist_ok=True); np.save(dest,arr)
                row["npy_file"]=str(dest); row["shape"]=str(arr.shape)
            report.append(row)
    out.mkdir(parents=True,exist_ok=True)
    with open(out/"extraction_report.csv","w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=sorted({k for r in report for k in r}))
        w.writeheader(); w.writerows(report)
    print("Processed:",len(report),"Valid:",sum(x["status"]=="ok" for x in report))
    print("Review extraction_report.csv before training.")

if __name__=="__main__": main()
