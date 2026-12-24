# SignConnect INCLUDE-50 preparation kit

**This is a preparation toolkit, not the original video dataset.** The original videos are hosted separately by the INCLUDE project and must be downloaded from Zenodo. The Hugging Face repository provides metadata, including `include_50` and `video_path`.

Official sources:
- Metadata and download instructions: https://huggingface.co/datasets/ai4bharat/INCLUDE
- Original video archives: https://zenodo.org/records/4010759
- Official code: https://github.com/AI4Bharat/INCLUDE
- Paper: https://doi.org/10.1145/3394171.3413528

## Install (Windows PowerShell)

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Download videos

Follow the official Hugging Face dataset card's Zenodo download instructions. It downloads archive files from the original INCLUDE record. The full collection is larger than the 50-class subset, so check disk space first.

## Filter INCLUDE-50 videos

After extracting the official archives:

```powershell
python scripts/filter_include50.py --videos-root "D:\datasets\INCLUDE_extracted" --output "data\include50"
```

The script selects only metadata rows with `include_50 == True`, copies matching videos into split/class folders and writes `manifest.csv` and `unmatched.csv`. Review unmatched files before training.

## Extract 30 x 126 features

```powershell
python scripts/extract_landmarks_30x126.py --input "data\include50" --output "data\include50_landmarks"
```

It samples 30 frames per video and uses MediaPipe Hands to create 126 float32 values per frame: 21 landmarks x (x,y,z) for each of two hands. Missing hands are zero-filled. Output `.npy` shape is `(30, 126)`.

**Compatibility warning:** this is a SignConnect-specific conversion, not the official INCLUDE feature format. Verify left/right handedness, mirroring, normalization and landmark ordering against your own alphabet model. The official INCLUDE research code uses MediaPipe Hands + BlazePose and gives a Transformer training example; it does not promise this exact 30x126 BiLSTM representation.

Keep the original train/validation/test splits. Do not mix clips across splits. Do not fabricate samples or report accuracy before evaluation.

## Citation and responsible use

Advaith Sridhar, Rohith Gandhi Ganesan, Pratyush Kumar, and Mitesh Khapra. “INCLUDE: A Large Scale Dataset for Indian Sign Language Recognition.” ACM Multimedia, 2020. https://doi.org/10.1145/3394171.3413528

The dataset card lists CC-BY-4.0. Retain attribution and review the source terms before redistribution. The videos depict real signers; respect their privacy and dignity. The dataset was recorded in Chennai and may not represent all regional ISL varieties.
