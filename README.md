# SignConnect – Multilingual Sign Language Recognition & Speech Conversion System

**Tagline:** *Communication Without Barriers.*

SignConnect is a full-stack AI/ML web application that recognizes **Indian Sign Language (ISL)** through a live webcam, forms meaningful words and sentences, translates English output into **English, Hindi, Kannada, Tamil, and Telugu**, and converts the result into speech.

---

## Key Features

1. **Mode 1: Alphabet Recognition (A–Z)**
   - Uses the actual uploaded `dataset.zip` (**519 `.npy` samples**, shape `(30, 126)`, `float32`, 26 classes A–Z).
   - Shared preprocessing (`backend/ml/features.py` & `frontend/src/utils/handFeatures.js`): dual hands canonically ordered left-to-right by wrist `x` (verified on 100% of dual-hand frames in the dataset), centered on mean hand position, scaled by mean palm size.
   - Bidirectional LSTM (BiLSTM) sequence model with confidence threshold slider, consecutive stability requirement, duplicate prediction prevention, low-confidence warning, and manual correction.
   - **Automatic Word Formation**: Combines recognized letters (`H+E+L+L+O` → `HELLO`) with dictionary completion/correction suggestions that require explicit user confirmation (never silently replacing text).

2. **Mode 2: ISL Word Recognition (50+ Vocabulary)**
   - Completely separate vocabulary, dataset folder (`backend/datasets/words/`), database tables, and BiLSTM training pipeline.
   - Pre-seeded with **52 commonly used ISL words** (`HELLO`, `THANK YOU`, `GOOD MORNING`, `GOOD NIGHT`, `YES`, `NO`, `PLEASE`, `SORRY`, `HELP`, `WATER`, `FOOD`, etc.).
   - **Honest ML integrity**: Zero fake landmark samples are generated and alphabet data is never reused for words. The word model clearly shows *Awaiting Training* until genuine verified ISL gesture recordings are collected.

3. **Multilingual Translation & Text-to-Speech**
   - Translates into **English (`en`), Hindi (`hi`), Kannada (`kn`), Tamil (`ta`), Telugu (`te`)** with `GoogleTranslator` + `MyMemoryTranslator` fallback.
   - Browser Web Speech API playback with **Play, Pause, Resume, Stop**, voice selector, rate slider, original vs translated toggle, and server-side `gTTS` audio fallback.

4. **Secure Admin Dashboard**
   - Separate **Alphabet Dataset Management** (A–Z) and **Word Dataset Management** (50+ & add new words).
   - Upload validated `.npy` files, capture genuine 30-frame gestures via webcam, replace samples, delete samples, and view synchronized `DatasetUpdateLog` audit trails.
   - **Model Training & Reports**: Retrain Alphabet or Word BiLSTM models, track live epoch progress, inspect accuracy/loss curves, interactive confusion matrix heatmaps, class-wise precision/recall/F1 metrics, activate new versions, or **roll back** to a previous working model.

---

## Project Structure

```text
SignConnect/
├── backend/
│   ├── config/          # Django settings (MySQL primary), URLs, WSGI/ASGI
│   ├── accounts/        # Custom User, UserRole, JWT auth, profile, RBAC
│   ├── signs/           # Vocab, Dataset Samples, Training Records, History, Feedback, Logs, APIs
│   ├── ml/              # features.py (shared), trainer.py (BiLSTM), inference.py (hot reload)
│   ├── datasets/
│   │   ├── alphabet/    # 519 extracted A-Z .npy files
│   │   └── words/       # Separate genuine ISL word gesture storage
│   ├── models_store/    # Versioned .keras models, labels.json, metrics.json
│   ├── seed.py          # Seeds roles, users, languages, A-Z samples, 52 ISL words
│   ├── train_alphabet.py# CLI trainer for Alphabet/Word BiLSTM models
│   └── requirements.txt
└── frontend/
    └── src/             # React + Vite + Tailwind CSS (all 16 pages + MediaPipe + Audio)
```

---

## Setup Instructions

### 1. MySQL Database Setup (Primary Database)
Create the MySQL database:
```sql
CREATE DATABASE signconnect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Backend Setup
```powershell
cd C:\Users\Likhitha\.gemini\antigravity\scratch\SignConnect\backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Edit .env and set DB_PASSWORD to your MySQL root password
python manage.py makemigrations
python manage.py migrate
python seed.py
```

> **Quick Offline Option:** To run locally without MySQL running, set `DB_ENGINE=sqlite` in `.env`. MySQL remains the default production configuration.

### 3. Train the Alphabet BiLSTM Model
```powershell
python train_alphabet.py --epochs 100 --batch-size 16
```
This trains on all 519 actual A–Z samples, prevents session leakage, applies balanced class weights and training-only jitter/scale augmentation, saves the versioned model under `models_store/alphabet/versions/`, validates it by reloading, and activates it.

### 4. Start the Backend Server
```powershell
python manage.py runserver 8000
```

### 5. Frontend Setup & Start
```powershell
cd C:\Users\Likhitha\.gemini\antigravity\scratch\SignConnect\frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Default Seeded Accounts

Admin and demo accounts can be configured locally using the project's seed setup. Change all default credentials before deployment. Do not use default passwords on a public website.
## API Overview
- **Auth:** `POST /api/auth/register/`, `POST /api/auth/login/`, `POST /api/auth/token/refresh/`, `GET/PATCH /api/auth/profile/`
- **Recognition & Tools:** `GET /api/health/`, `GET /api/models/status/<type>/`, `GET /api/vocabulary/`, `POST /api/recognize/`, `POST /api/translate/`, `POST /api/tts/`
- **User Data:** `GET/POST /api/history/`, `DELETE /api/history/recognition/<id>/`, `DELETE /api/history/translation/<id>/`, `GET/POST /api/feedback/`
- **Admin (JWT + Admin Role required):**
  - `GET /api/admin/overview/`, `GET /api/admin/users/`, `GET /api/admin/logs/`, `GET/PATCH /api/admin/feedback/`
  - `GET /api/admin/alphabet/classes/`, `GET /api/admin/alphabet/samples/`, `POST /api/admin/alphabet/upload/`, `POST /api/admin/alphabet/capture/`, `PATCH/DELETE /api/admin/alphabet/samples/<id>/`, `POST /api/admin/alphabet/samples/<id>/replace/`
  - `GET/POST /api/admin/words/`, `GET/PATCH/DELETE /api/admin/words/<id>/`, `GET /api/admin/words/samples/`, `POST /api/admin/words/upload/`, `POST /api/admin/words/capture/`, `PATCH/DELETE /api/admin/words/samples/<id>/`, `POST /api/admin/words/samples/<id>/replace/`
  - `GET /api/admin/models/`, `POST /api/admin/models/train/`, `GET /api/admin/models/<id>/`, `POST /api/admin/models/<id>/activate/`, `POST /api/admin/models/rollback/`
