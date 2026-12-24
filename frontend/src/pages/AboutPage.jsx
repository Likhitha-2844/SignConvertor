import React from "react";
import { Link } from "react-router-dom";
import { Brain, Database, Hand, Languages, Layers, ShieldCheck, Volume2 } from "lucide-react";
import { PublicLayout } from "../components/Layout";

export default function AboutPage() {
  const stack = [
    { group: "Frontend", items: "React.js, Vite, Tailwind CSS, React Router, Lucide Icons, MediaPipe Tasks Vision" },
    { group: "Backend", items: "Python 3.11+, Django 5.2, Django REST Framework, SimpleJWT, CORS Headers" },
    { group: "Machine Learning", items: "TensorFlow / Keras BiLSTM, NumPy, scikit-learn, MediaPipe HandLandmarker (21×3×2 = 126)" },
    { group: "Database", items: "MySQL 8.x (primary, via PyMySQL) with transactional file-to-DB synchronization" },
    { group: "Translation & Speech", items: "GoogleTranslator / MyMemoryTranslator fallback, Web Speech API + gTTS fallback" },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
        <div className="space-y-4 text-center max-w-3xl mx-auto">
          <span className="badge bg-teal-50 text-teal-800 border border-teal-200 px-3 py-1">About SignConnect</span>
          <h1 className="text-4xl font-extrabold text-slate-900">
            Communication Without Barriers
          </h1>
          <p className="text-slate-600 text-base leading-relaxed">
            SignConnect bridges the communication gap between deaf/speech-impaired Indian Sign Language (ISL)
            signers and non-signers by turning live webcam hand gestures into readable text, meaningful sentences,
            multilingual Indian translations, and audible speech.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="card p-6 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Hand className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Mode 1: Alphabet Recognition (A–Z)</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Trained on the uploaded genuine dataset of <strong>519 `.npy` sequences</strong> across all 26 classes
              (A–Y: 20 samples each, Z: 19 samples). Each sequence contains <strong>30 consecutive frames × 126 float32
              landmark features</strong>. Both hands are canonically ordered left-to-right by wrist `x`, centered on
              mean hand coordinates, and scaled by mean palm size (wrist to middle MCP) identically during training and live inference.
            </p>
          </div>
          <div className="card p-6 space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Brain className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Mode 2: ISL Word Recognition (50+ Words)</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Maintains a completely separate vocabulary, dataset folder, database table, and BiLSTM training pipeline
              for <strong>52 commonly used ISL words</strong> (greetings, daily needs, family, places, actions, emotions,
              and questions). The system <strong>never fabricates fake gesture data</strong> — the word model remains
              honestly marked as awaiting training until genuine verified ISL gesture recordings are collected.
            </p>
          </div>
        </div>

        <div className="card p-8 space-y-5">
          <div className="flex items-center gap-3">
            <Layers className="h-6 w-6 text-teal-700" />
            <h2 className="text-2xl font-bold text-slate-900">BiLSTM Sequence Architecture &amp; Reliability</h2>
          </div>
          <div className="rounded-xl bg-slate-900 text-teal-200 p-4 font-mono text-xs sm:text-sm overflow-x-auto">
            Input(30, 126) → Bidirectional(LSTM(64, return_sequences=True)) → Dropout(0.3) → Bidirectional(LSTM(64)) → Dropout(0.3) → Dense(64, ReLU) → Dropout(0.25) → Softmax(N_classes)
          </div>
          <div className="grid sm:grid-cols-3 gap-4 text-sm text-slate-600">
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/70">
              <p className="font-bold text-slate-900 flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-teal-600" /> Leakage Prevention</p>
              <p className="mt-1 text-xs">Uses recording `session_id` groups when available so samples from the same recording session never leak across train/val/test splits.</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/70">
              <p className="font-bold text-slate-900 flex items-center gap-1.5"><Database className="h-4 w-4 text-teal-600" /> Transactional Storage</p>
              <p className="mt-1 text-xs">Validated `.npy` files live securely on disk; MySQL tracks dataset IDs, hashes, counts, logs, and model versions transactionally.</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/70">
              <p className="font-bold text-slate-900 flex items-center gap-1.5"><Languages className="h-4 w-4 text-teal-600" /> 5 Indian Languages</p>
              <p className="mt-1 text-xs">Translate recognized English sentences into Hindi, Kannada, Tamil, or Telugu and play audio with browser Web Speech API or server gTTS.</p>
            </div>
          </div>
        </div>

        <div className="card p-8">
          <h2 className="text-2xl font-bold text-slate-900 mb-5">Technology Stack</h2>
          <div className="divide-y divide-slate-100">
            {stack.map((row) => (
              <div key={row.group} className="py-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                <span className="sm:w-44 text-sm font-bold text-teal-800 shrink-0">{row.group}</span>
                <span className="text-sm text-slate-600">{row.items}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-center">
          <Link to="/register" className="btn-primary px-6 py-3">
            <Volume2 className="h-4 w-4" /> Try SignConnect Now
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
}
