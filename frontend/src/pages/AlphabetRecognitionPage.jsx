import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Delete,
  MessageSquarePlus,
  RotateCcw,
  Save,
  Space,
  Sparkles,
  Volume2,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import WebcamRecognizer from "../components/WebcamRecognizer";
import { api } from "../api/client";
import { getWordSuggestions } from "../utils/dictionary";
import { useToast } from "../context/ToastContext";

export default function AlphabetRecognitionPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [modelStatus, setModelStatus] = useState(null);
  const [autoPredict, setAutoPredict] = useState(true);
  const [threshold, setThreshold] = useState(0.7);
  const [requiredStableCount, setRequiredStableCount] = useState(2);
  const [isBusy, setIsBusy] = useState(false);

  const [latestPrediction, setLatestPrediction] = useState(null);
  const [pendingCandidate, setPendingCandidate] = useState(null); // { label, confidence, count }
  const [currentWord, setCurrentWord] = useState("");
  const [sentenceWords, setSentenceWords] = useState([]);
  const [recognizedTokens, setRecognizedTokens] = useState([]);
  const [manualLetter, setManualLetter] = useState("A");
  const [saving, setSaving] = useState(false);

  const streakRef = useRef({ label: null, count: 0 });
  const lastCommittedRef = useRef({ label: null, at: 0 });

  useEffect(() => {
    api.get("/models/status/alphabet/").then(setModelStatus).catch(() => {});
  }, []);

  const appendLetter = useCallback((letter, confidence = 1.0, source = "manual") => {
    const clean = letter.toUpperCase();
    setCurrentWord((prev) => prev + clean);
    setRecognizedTokens((prev) => [...prev, { label: clean, confidence, source, at: Date.now() }]);
    lastCommittedRef.current = { label: clean, at: Date.now() };
  }, []);

  const handleSequenceReady = useCallback(
    async (sequence, source) => {
      if (isBusy) return;
      setIsBusy(true);
      try {
        const res = await api.post("/recognize/", {
          mode: "alphabet",
          landmarks: sequence,
          threshold,
        });
        setLatestPrediction(res);

        // Uploaded .npy test: show result clearly and allow one-click confirm
        if (source === "npy_upload") {
          setPendingCandidate({ label: res.label, confidence: res.confidence, count: requiredStableCount, source });
          notify(
            res.accepted
              ? `Predicted '${res.label}' (${(res.confidence * 100).toFixed(1)}%). Click Confirm to append.`
              : `Low confidence prediction '${res.label}' (${(res.confidence * 100).toFixed(1)}%). Review before adding.`,
            res.accepted ? "success" : "warning"
          );
          return;
        }

        // Low-confidence predictions are NEVER auto-added
        if (!res.accepted) {
          streakRef.current = { label: null, count: 0 };
          setPendingCandidate({ label: res.label, confidence: res.confidence, count: 0, lowConfidence: true });
          return;
        }

        // Duplicate prediction prevention: ignore repeated same held letter within cooldown
        const now = Date.now();
        if (lastCommittedRef.current.label === res.label && now - lastCommittedRef.current.at < 2600) {
          setPendingCandidate({ label: res.label, confidence: res.confidence, count: requiredStableCount, duplicateBlocked: true });
          return;
        }

        // Require consecutive agreeing predictions before auto-appending
        if (streakRef.current.label === res.label) {
          streakRef.current.count += 1;
        } else {
          streakRef.current = { label: res.label, count: 1 };
        }

        setPendingCandidate({
          label: res.label,
          confidence: res.confidence,
          count: streakRef.current.count,
        });

        if (streakRef.current.count >= requiredStableCount) {
          appendLetter(res.label, res.confidence, "auto_bilstm");
          streakRef.current = { label: null, count: 0 };
          notify(`Added letter "${res.label}" (${(res.confidence * 100).toFixed(0)}%)`, "success", 2000);
        }
      } catch (err) {
        notify(err.message || "Recognition error.", "error");
      } finally {
        setIsBusy(false);
      }
    },
    [appendLetter, isBusy, notify, requiredStableCount, threshold]
  );

  const handleSpace = () => {
    if (!currentWord.trim()) return;
    setSentenceWords((prev) => [...prev, currentWord.trim()]);
    setCurrentWord("");
    lastCommittedRef.current = { label: null, at: 0 };
  };

  const handleBackspace = () => {
    if (currentWord.length > 0) {
      setCurrentWord((prev) => prev.slice(0, -1));
    } else if (sentenceWords.length > 0) {
      const last = sentenceWords[sentenceWords.length - 1];
      setSentenceWords((prev) => prev.slice(0, -1));
      setCurrentWord(last);
    }
  };

  const handleClear = () => {
    setCurrentWord("");
    setSentenceWords([]);
    setRecognizedTokens([]);
    setLatestPrediction(null);
    setPendingCandidate(null);
    streakRef.current = { label: null, count: 0 };
    lastCommittedRef.current = { label: null, at: 0 };
  };

  const applySuggestion = (word) => {
    setCurrentWord(word);
    notify(`Applied suggestion "${word}" (you can still edit before adding).`, "info", 2400);
  };

  const fullText = [...sentenceWords, ...(currentWord.trim() ? [currentWord.trim()] : [])].join(" ");
  const suggestions = getWordSuggestions(currentWord);

  const handleSaveSession = async () => {
    if (!fullText) {
      notify("Build a word or sentence first.", "warning");
      return;
    }
    setSaving(true);
    try {
      const avgConf =
        recognizedTokens.length > 0
          ? recognizedTokens.reduce((acc, t) => acc + (t.confidence || 0), 0) / recognizedTokens.length
          : 0;
      await api.post("/history/", {
        mode: "alphabet",
        final_text: fullText,
        recognized_tokens: recognizedTokens,
        avg_confidence: avgConf,
      });
      notify("Saved session to Recognition History.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const sendToTranslate = () => {
    if (!fullText) {
      notify("Recognize or enter text first.", "warning");
      return;
    }
    navigate(`/translate-speech?text=${encodeURIComponent(fullText)}`);
  };

  const reportWrong = () => {
    if (!latestPrediction) return;
    navigate(
      `/feedback?mode=alphabet&predicted=${encodeURIComponent(latestPrediction.label)}&confidence=${latestPrediction.confidence}&context=${encodeURIComponent(fullText)}`
    );
  };

  return (
    <AppLayout
      title="Alphabet Recognition (A–Z)"
      subtitle="Mode 1: BiLSTM sequence recognition on 30×126 MediaPipe landmarks with automatic word formation."
    >
      <div className="space-y-6">
        {modelStatus && !modelStatus.available && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Alphabet BiLSTM model is awaiting training</p>
              <p className="text-xs mt-0.5 text-amber-800">{modelStatus.message}</p>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left: Webcam */}
          <div className="lg:col-span-7 space-y-4">
            <div className="card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="badge bg-teal-50 text-teal-800">Mode 1 · A–Z</span>
                  {modelStatus?.version && (
                    <span className="badge bg-slate-100 text-slate-600 font-mono">{modelStatus.version}</span>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPredict}
                    onChange={(e) => setAutoPredict(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                  />
                  Continuous auto-recognition
                </label>
              </div>

              <WebcamRecognizer
                mode="recognize"
                autoPredict={autoPredict}
                onSequenceReady={handleSequenceReady}
                isBusy={isBusy}
                disabled={modelStatus && !modelStatus.available}
              />

              {/* Detection tuning controls */}
              <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <label className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Confidence Threshold</span>
                    <span className="font-mono text-teal-700">{Math.round(threshold * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min="0.4"
                    max="0.95"
                    step="0.05"
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-teal-700"
                  />
                </div>
                <div>
                  <label className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Stability Observations Required</span>
                    <span className="font-mono text-teal-700">{requiredStableCount}×</span>
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={requiredStableCount}
                    onChange={(e) => setRequiredStableCount(Number(e.target.value))}
                    className="w-full accent-teal-700"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: Large Readable Prediction Output */}
          <div className="lg:col-span-5 space-y-4">
            <div className="card p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Detected Letter</h2>
                {latestPrediction && (
                  <button
                    type="button"
                    onClick={reportWrong}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" /> Report Wrong
                  </button>
                )}
              </div>

              <div
                className={`flex flex-col items-center justify-center rounded-2xl border-2 py-8 px-4 transition ${
                  latestPrediction?.low_confidence
                    ? "border-amber-300 bg-amber-50/70"
                    : latestPrediction?.accepted
                    ? "border-emerald-300 bg-emerald-50/60"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div className="font-mono text-7xl font-extrabold tracking-tight text-slate-900">
                  {latestPrediction ? latestPrediction.label : "—"}
                </div>
                {latestPrediction ? (
                  <div className="mt-3 flex flex-col items-center gap-1.5">
                    <span
                      className={`badge ${
                        latestPrediction.accepted
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {latestPrediction.accepted ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      Confidence: {(latestPrediction.confidence * 100).toFixed(1)}%
                    </span>
                    {latestPrediction.low_confidence && (
                      <p className="text-xs font-medium text-amber-800 text-center">
                        Low confidence — not added automatically. Hold steady or adjust lighting.
                      </p>
                    )}
                    {pendingCandidate?.duplicateBlocked && (
                      <p className="text-xs font-medium text-slate-600 text-center">
                        Same gesture held — duplicate prevented. Show next sign or click Confirm.
                      </p>
                    )}
                    {!latestPrediction.low_confidence && !pendingCandidate?.duplicateBlocked && pendingCandidate && (
                      <p className="text-xs text-slate-600">
                        Stability: {Math.min(pendingCandidate.count, requiredStableCount)} / {requiredStableCount}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-slate-400">Show an ISL alphabet sign to begin</p>
                )}
              </div>

              {/* Top probabilities */}
              {latestPrediction?.top_predictions?.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Top Candidates</p>
                  {latestPrediction.top_predictions.slice(0, 4).map((p) => (
                    <div key={p.label} className="flex items-center gap-2.5 text-xs">
                      <span className="w-6 font-mono font-bold text-slate-700">{p.label}</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-teal-600 transition-all"
                          style={{ width: `${Math.max(2, p.confidence * 100)}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-mono text-slate-600">{(p.confidence * 100).toFixed(1)}%</span>
                      <button
                        type="button"
                        onClick={() => appendLetter(p.label, p.confidence, "manual_confirm")}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-teal-100 hover:text-teal-800 cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Manual confirm / correction */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-600">Manual Correction / Insert Letter</p>
                <div className="flex gap-2">
                  <select
                    className="input-field py-2 w-24 font-mono font-bold"
                    value={manualLetter}
                    onChange={(e) => setManualLetter(e.target.value)}
                  >
                    {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((ch) => (
                      <option key={ch} value={ch}>{ch}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => appendLetter(manualLetter, 1.0, "manual")}
                    className="btn-secondary flex-1 py-2"
                  >
                    <Check className="h-4 w-4" /> Add "{manualLetter}"
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Automatic Word Formation & Sentence Builder Bar */}
        <div className="card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal-600" />
                Automatic Word Formation &amp; Sentence Builder
              </h2>
              <p className="text-xs text-slate-500">
                Letters combine into your active word. Suggestions never silently replace your text — click any suggestion to confirm.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {currentWord && (
                <span className={`badge ${suggestions.exactMatch ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  {suggestions.exactMatch ? "Valid Dictionary Word" : "Spelling in progress"}
                </span>
              )}
            </div>
          </div>

          {/* Current word tokens */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Composed Sentence</div>
            <div className="min-h-[3.2rem] flex flex-wrap items-center gap-2">
              {sentenceWords.map((w, idx) => (
                <span key={idx} className="rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-lg font-bold text-slate-900 shadow-xs">
                  {w}
                </span>
              ))}
              {currentWord ? (
                <span className="rounded-xl bg-teal-600 px-3 py-1.5 text-lg font-mono font-bold text-white shadow-xs">
                  {currentWord}
                  <span className="ml-0.5 inline-block h-4 w-0.5 bg-white/80 animate-pulse align-middle" />
                </span>
              ) : sentenceWords.length === 0 ? (
                <span className="text-sm text-slate-400">Your recognized letters and formed words will appear here…</span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
              <span className="text-xs font-semibold text-slate-500">Editable Output:</span>
              <input
                type="text"
                className="input-field py-1.5 text-sm font-semibold max-w-md"
                placeholder="Type or edit sentence manually"
                value={currentWord}
                onChange={(e) => setCurrentWord(e.target.value.toUpperCase())}
              />
            </div>
          </div>

          {/* Dictionary suggestions */}
          {(suggestions.completions.length > 0 || suggestions.corrections.length > 0) && (
            <div className="space-y-2">
              {suggestions.completions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Word Completions:</span>
                  {suggestions.completions.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => applySuggestion(w)}
                      className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800 hover:bg-teal-100 transition cursor-pointer"
                    >
                      {w}
                    </button>
                  ))}
                </div>
              )}
              {suggestions.corrections.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Did you mean:</span>
                  {suggestions.corrections.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => applySuggestion(w)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                    >
                      {w}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sentence action bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleSpace} disabled={!currentWord.trim()} className="btn-secondary">
                <Space className="h-4 w-4" /> Space (End Word)
              </button>
              <button type="button" onClick={handleBackspace} disabled={!fullText} className="btn-secondary">
                <Delete className="h-4 w-4" /> Backspace
              </button>
              <button type="button" onClick={handleClear} disabled={!fullText} className="btn-secondary hover:text-rose-700 hover:border-rose-200">
                <RotateCcw className="h-4 w-4" /> Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleSaveSession} disabled={!fullText || saving} className="btn-secondary">
                <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save to History"}
              </button>
              <button type="button" onClick={sendToTranslate} disabled={!fullText} className="btn-primary">
                <Volume2 className="h-4 w-4" /> Translate &amp; Speak <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
