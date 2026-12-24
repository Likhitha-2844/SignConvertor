import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Delete,
  Hand,
  MessageSquarePlus,
  RotateCcw,
  Save,
  Volume2,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import WebcamRecognizer from "../components/WebcamRecognizer";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export default function WordRecognitionPage() {
  const { isAdmin } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [modelStatus, setModelStatus] = useState(null);
  const [words, setWords] = useState([]);
  const [threshold, setThreshold] = useState(0.7);
  const [autoPredict, setAutoPredict] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const [latestPrediction, setLatestPrediction] = useState(null);
  const [sentenceWords, setSentenceWords] = useState([]);
  const [editedText, setEditedText] = useState("");
  const [recognizedTokens, setRecognizedTokens] = useState([]);
  const [saving, setSaving] = useState(false);

  const lastCommittedRef = useRef({ label: null, at: 0 });

  useEffect(() => {
    api.get("/models/status/word/").then(setModelStatus).catch(() => {});
    api.get("/vocabulary/?type=word").then((d) => setWords(d.words || [])).catch(() => {});
  }, []);

  useEffect(() => {
    setEditedText(sentenceWords.join(" "));
  }, [sentenceWords]);

  const appendWord = useCallback((word, confidence = 1.0, source = "word_bilstm") => {
    setSentenceWords((prev) => [...prev, word]);
    setRecognizedTokens((prev) => [...prev, { label: word, confidence, source, at: Date.now() }]);
    lastCommittedRef.current = { label: word, at: Date.now() };
  }, []);

  const handleSequenceReady = useCallback(
    async (sequence, source) => {
      if (isBusy) return;
      setIsBusy(true);
      try {
        const res = await api.post("/recognize/", {
          mode: "word",
          landmarks: sequence,
          threshold,
        });
        setLatestPrediction(res);

        if (res.accepted) {
          const now = Date.now();
          if (source === "npy_upload") {
            notify(`Predicted ISL word "${res.label}" (${(res.confidence * 100).toFixed(1)}%). Click Add to append.`, "success");
          } else if (lastCommittedRef.current.label !== res.label || now - lastCommittedRef.current.at > 2800) {
            appendWord(res.label, res.confidence, "word_bilstm");
            notify(`Added word "${res.label}"`, "success", 2000);
          }
        } else {
          notify(`Low confidence for "${res.label}" (${(res.confidence * 100).toFixed(1)}%). Not auto-added.`, "warning");
        }
      } catch (err) {
        notify(err.message, "error");
      } finally {
        setIsBusy(false);
      }
    },
    [appendWord, isBusy, notify, threshold]
  );

  const handleSave = async () => {
    if (!editedText.trim()) return;
    setSaving(true);
    try {
      const avgConf =
        recognizedTokens.length > 0
          ? recognizedTokens.reduce((a, t) => a + (t.confidence || 0), 0) / recognizedTokens.length
          : 0;
      await api.post("/history/", {
        mode: "word",
        final_text: editedText.trim(),
        recognized_tokens: recognizedTokens,
        avg_confidence: avgConf,
      });
      notify("Saved word recognition session to History.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const modelReady = Boolean(modelStatus?.available);
  const readyVocabCount = words.filter((w) => w.sample_count >= 5).length;
  const totalSamples = words.reduce((a, w) => a + (w.sample_count || 0), 0);

  return (
    <AppLayout
      title="ISL Word Recognition (50+ Vocabulary)"
      subtitle="Mode 2: Direct Indian Sign Language word gesture recognition using a separate BiLSTM model."
    >
      <div className="space-y-6">
        {/* Honest Status Banner */}
        {!modelReady && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-amber-950">
                  ISL Word BiLSTM Model: Awaiting Genuine Gesture Training Data
                </h2>
                <p className="text-xs text-amber-900/90 leading-relaxed max-w-2xl">
                  SignConnect does <strong>not</strong> fabricate fake word gestures or reuse A–Z alphabet samples for word recognition.
                  Currently <strong>{words.length} ISL words</strong> are registered in the vocabulary with{" "}
                  <strong>{totalSamples} genuine gesture samples</strong> ({readyVocabCount} words ready with 5+ samples).
                  Once sufficient verified recordings are collected, train the separate Word BiLSTM model to enable live recognition here.
                </p>
              </div>
            </div>
            {isAdmin && (
              <Link to="/admin/datasets/words" className="btn-primary bg-amber-700 hover:bg-amber-800 shrink-0">
                <Database className="h-4 w-4" /> Collect Word Data
              </Link>
            )}
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <div className="card p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="badge bg-indigo-50 text-indigo-800">Mode 2 · Direct ISL Word Gestures</span>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPredict}
                    disabled={!modelReady}
                    onChange={(e) => setAutoPredict(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-700"
                  />
                  Auto-predict continuously
                </label>
              </div>
              <WebcamRecognizer
                mode="recognize"
                autoPredict={autoPredict && modelReady}
                onSequenceReady={handleSequenceReady}
                isBusy={isBusy}
                disabled={!modelReady}
                showNpyUpload={modelReady}
              />
              <div>
                <label className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Confidence Threshold</span>
                  <span className="font-mono text-indigo-700">{Math.round(threshold * 100)}%</span>
                </label>
                <input
                  type="range"
                  min="0.4"
                  max="0.95"
                  step="0.05"
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full accent-indigo-700"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Detected ISL Word</h2>
                {latestPrediction && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/feedback?mode=word&predicted=${encodeURIComponent(latestPrediction.label)}&confidence=${latestPrediction.confidence}&context=${encodeURIComponent(editedText)}`
                      )
                    }
                    className="text-xs font-semibold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" /> Report Wrong
                  </button>
                )}
              </div>

              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-slate-200 bg-slate-50 py-10 px-4 text-center">
                <Hand className="h-6 w-6 text-indigo-500 mb-2" />
                <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-wide">
                  {latestPrediction ? latestPrediction.label : modelReady ? "READY" : "AWAITING TRAINING"}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {latestPrediction
                    ? `Confidence: ${(latestPrediction.confidence * 100).toFixed(1)}%`
                    : modelReady
                    ? "Perform a verified ISL word gesture"
                    : "Collect & train genuine ISL word samples first"}
                </p>
                {latestPrediction && (
                  <button
                    type="button"
                    onClick={() => appendWord(latestPrediction.label, latestPrediction.confidence, "manual_confirm")}
                    className="mt-4 btn-primary bg-indigo-600 hover:bg-indigo-700 py-2"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Confirm &amp; Add "{latestPrediction.label}"
                  </button>
                )}
              </div>

              <div className="space-y-2 pt-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Recognized Word Sentence (Editable)
                </label>
                <textarea
                  rows={3}
                  className="input-field font-semibold text-base"
                  placeholder="Recognized ISL words will join here (e.g., HELLO THANK YOU)"
                  value={editedText}
                  onChange={(e) => setEditedText(e.target.value)}
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSentenceWords((prev) => prev.slice(0, -1))}
                    disabled={!sentenceWords.length}
                    className="btn-secondary py-2"
                  >
                    <Delete className="h-4 w-4" /> Undo Word
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSentenceWords([]); setEditedText(""); setRecognizedTokens([]); }}
                    disabled={!editedText}
                    className="btn-secondary py-2"
                  >
                    <RotateCcw className="h-4 w-4" /> Clear
                  </button>
                  <button type="button" onClick={handleSave} disabled={!editedText.trim() || saving} className="btn-secondary py-2">
                    <Save className="h-4 w-4" /> Save
                  </button>
                  <button
                    type="button"
                    disabled={!editedText.trim()}
                    onClick={() => navigate(`/translate-speech?text=${encodeURIComponent(editedText.trim())}`)}
                    className="btn-primary py-2"
                  >
                    <Volume2 className="h-4 w-4" /> Translate &amp; Speak <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 50+ ISL Word Vocabulary Readiness Grid */}
        <div className="card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                ISL Word Vocabulary ({words.length} Registered Words)
              </h2>
              <p className="text-xs text-slate-500">
                Green badges indicate words with 5+ genuine gesture recordings ready for training.
              </p>
            </div>
            {isAdmin && (
              <Link to="/admin/datasets/words" className="btn-secondary text-xs py-1.5 px-3">
                Manage Vocabulary &amp; Samples
              </Link>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {words.map((w) => (
              <div
                key={w.id}
                className={`rounded-xl border p-2.5 flex flex-col justify-between gap-1 ${
                  w.ready_for_training
                    ? "border-emerald-200 bg-emerald-50/50"
                    : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <span className="text-xs font-bold text-slate-900 truncate" title={w.label}>
                  {w.label}
                </span>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-500 capitalize truncate">{w.category}</span>
                  <span
                    className={`font-mono font-bold ${
                      w.sample_count >= 5
                        ? "text-emerald-700"
                        : w.sample_count > 0
                        ? "text-amber-700"
                        : "text-slate-400"
                    }`}
                  >
                    {w.sample_count}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
