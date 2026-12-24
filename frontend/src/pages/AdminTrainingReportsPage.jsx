import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import { ConfusionMatrixHeatmap, LineHistoryChart } from "../components/Charts";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";

export default function AdminTrainingReportsPage() {
  const { notify } = useToast();

  const [modelsData, setModelsData] = useState(null);
  const [selectedType, setSelectedType] = useState("alphabet");
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [epochs, setEpochs] = useState(80);
  const [batchSize, setBatchSize] = useState(16);
  const [autoActivate, setAutoActivate] = useState(true);
  const [starting, setStarting] = useState(false);

  const loadModels = useCallback(async () => {
    try {
      const data = await api.get("/admin/models/");
      setModelsData(data);
      const filtered = (data.records || []).filter((r) => r.model_type === selectedType);
      if (selectedRecord) {
        const refreshed = (data.records || []).find((r) => r.id === selectedRecord.id);
        setSelectedRecord(refreshed || filtered[0] || null);
      } else {
        setSelectedRecord(filtered[0] || null);
      }
    } catch (err) {
      notify(err.message, "error");
    }
  }, [notify, selectedRecord?.id, selectedType]);

  useEffect(() => {
    loadModels();
  }, [selectedType]);

  // Poll automatically while a training run is running or queued
  useEffect(() => {
    const anyRunning =
      modelsData?.training_in_progress?.alphabet ||
      modelsData?.training_in_progress?.word ||
      (modelsData?.records || []).some((r) => r.status === "running" || r.status === "queued");
    if (!anyRunning) return;
    const t = setInterval(loadModels, 3000);
    return () => clearInterval(t);
  }, [modelsData, loadModels]);

  const handleTrain = async (e) => {
    e.preventDefault();
    setStarting(true);
    try {
      const res = await api.post("/admin/models/train/", {
        model_type: selectedType,
        epochs,
        batch_size: batchSize,
        auto_activate: autoActivate,
        use_augmentation: true,
      });
      notify(res.message, "success");
      setSelectedRecord(res.record);
      loadModels();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setStarting(false);
    }
  };

  const handleActivate = async (recordId) => {
    try {
      const res = await api.post(`/admin/models/${recordId}/activate/`);
      notify(res.message, "success");
      loadModels();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleRollback = async () => {
    try {
      const res = await api.post("/admin/models/rollback/", { model_type: selectedType });
      notify(res.message, "success");
      loadModels();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const recordsForType = (modelsData?.records || []).filter((r) => r.model_type === selectedType);
  const activeStatus = modelsData?.active_status?.[selectedType];
  const isRunning = Boolean(modelsData?.training_in_progress?.[selectedType]);

  const reportEntries = selectedRecord?.class_report
    ? Object.entries(selectedRecord.class_report).filter(
        ([k]) => !["accuracy", "macro avg", "weighted avg"].includes(k)
      )
    : [];

  return (
    <AppLayout
      title="Model Training & Evaluation Reports"
      subtitle="Train separate Alphabet and ISL Word BiLSTM models, inspect real loss/accuracy curves & confusion matrices, and safely activate or roll back versions."
    >
      <div className="space-y-6">
        {/* Switcher */}
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-xs">
          {[
            { id: "alphabet", label: "Alphabet BiLSTM Model (A–Z)" },
            { id: "word", label: "ISL Word BiLSTM Model (50+)" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => { setSelectedType(t.id); setSelectedRecord(null); }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
                selectedType === t.id ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Active Model & Train Form */}
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="card p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Active {selectedType === "alphabet" ? "Alphabet" : "ISL Word"} Model</h2>
              {activeStatus?.available ? (
                <span className="badge bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Active</span>
              ) : (
                <span className="badge bg-amber-50 text-amber-700"><AlertTriangle className="h-3 w-3" /> None Active</span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              {activeStatus?.available
                ? `Version ${activeStatus.version} · ${activeStatus.num_classes} classes · Test Acc: ${((activeStatus.test_accuracy ?? 0) * 100).toFixed(2)}% · Macro F1: ${((activeStatus.macro_f1 ?? 0) * 100).toFixed(2)}%`
                : activeStatus?.message}
            </p>
            <button
              type="button"
              onClick={handleRollback}
              disabled={recordsForType.filter((r) => r.status === "completed").length < 2}
              className="btn-secondary w-full text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Roll Back to Previous Working Version
            </button>
          </div>

          <form onSubmit={handleTrain} className="card p-6 lg:col-span-7 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Activity className="h-5 w-5 text-teal-700" />
              Train New {selectedType === "alphabet" ? "Alphabet" : "ISL Word"} BiLSTM Version
            </h2>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Max Epochs</label>
                <input
                  type="number"
                  min={10}
                  max={200}
                  value={epochs}
                  onChange={(e) => setEpochs(Number(e.target.value))}
                  className="input-field py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Size</label>
                <input
                  type="number"
                  min={4}
                  max={64}
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  className="input-field py-2"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoActivate}
                    onChange={(e) => setAutoActivate(e.target.checked)}
                    className="rounded text-teal-700"
                  />
                  Auto-activate on success
                </label>
              </div>
            </div>
            <button type="submit" disabled={starting || isRunning} className="btn-primary">
              {starting || isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {isRunning ? "Training in Progress…" : `Start ${selectedType === "alphabet" ? "Alphabet" : "Word"} Training`}
            </button>
          </form>
        </div>

        {/* Version History */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 font-bold text-sm text-slate-900">
            Saved Model Versions ({recordsForType.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold">
                <tr>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Samples / Classes</th>
                  <th className="px-4 py-3">Train / Val / Test Acc</th>
                  <th className="px-4 py-3">Macro F1</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recordsForType.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedRecord(r)}
                    className={`cursor-pointer hover:bg-slate-50 ${selectedRecord?.id === r.id ? "bg-teal-50/40" : ""}`}
                  >
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {r.version}
                      {r.is_active && <span className="ml-2 badge bg-emerald-100 text-emerald-800 text-[10px]">ACTIVE</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`badge capitalize ${
                          r.status === "completed"
                            ? "bg-emerald-50 text-emerald-700"
                            : r.status === "failed"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {r.status}
                        {r.status === "running" && ` (${r.epochs_completed}/${r.epochs_requested})`}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {r.total_samples} / {r.num_classes}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {r.test_accuracy != null
                        ? `${(r.train_accuracy * 100).toFixed(1)}% / ${(r.val_accuracy * 100).toFixed(1)}% / ${(r.test_accuracy * 100).toFixed(1)}%`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">
                      {r.macro_f1 != null ? `${(r.macro_f1 * 100).toFixed(1)}%` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      {r.status === "completed" && !r.is_active && (
                        <button onClick={() => handleActivate(r.id)} className="btn-secondary py-1 px-2.5 text-[11px]">
                          Activate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {recordsForType.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No training runs recorded for {selectedType} yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Record Detailed Reports */}
        {selectedRecord && (
          <div className="space-y-6">
            {selectedRecord.error_message && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 whitespace-pre-wrap font-mono">
                {selectedRecord.error_message}
              </div>
            )}

            <div className="grid lg:grid-cols-2 gap-6">
              <div className="card p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Accuracy Curve ({selectedRecord.version})</h3>
                <LineHistoryChart
                  data={selectedRecord.accuracy_history}
                  yDomain={[0, 1]}
                  series={[
                    { key: "train_accuracy", label: "Train Accuracy", color: "#0d9488" },
                    { key: "val_accuracy", label: "Val Accuracy", color: "#6366f1" },
                  ]}
                />
              </div>
              <div className="card p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Loss Curve ({selectedRecord.version})</h3>
                <LineHistoryChart
                  data={selectedRecord.loss_history}
                  series={[
                    { key: "train_loss", label: "Train Loss", color: "#f59e0b" },
                    { key: "val_loss", label: "Val Loss", color: "#e11d48" },
                  ]}
                />
              </div>
            </div>

            <div className="card p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Confusion Matrix (Held-Out Test Set)</h3>
                <span className="text-xs text-slate-500">
                  Split: <code className="font-mono">{selectedRecord.split_strategy || "—"}</code> · Train {selectedRecord.train_count} / Val {selectedRecord.val_count} / Test {selectedRecord.test_count}
                </span>
              </div>
              <ConfusionMatrixHeatmap
                matrix={selectedRecord.confusion_matrix}
                labels={selectedRecord.class_labels}
              />
            </div>

            {reportEntries.length > 0 && (
              <div className="card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
                  Class-Wise Evaluation Metrics
                </div>
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase font-bold sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5">Class</th>
                        <th className="px-4 py-2.5">Precision</th>
                        <th className="px-4 py-2.5">Recall</th>
                        <th className="px-4 py-2.5">F1-Score</th>
                        <th className="px-4 py-2.5">Support</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {reportEntries.map(([lbl, metrics]) => (
                        <tr key={lbl}>
                          <td className="px-4 py-2 font-bold text-slate-900">{lbl}</td>
                          <td className="px-4 py-2">{(metrics.precision * 100).toFixed(1)}%</td>
                          <td className="px-4 py-2">{(metrics.recall * 100).toFixed(1)}%</td>
                          <td className="px-4 py-2 font-bold text-teal-700">{(metrics["f1-score"] * 100).toFixed(1)}%</td>
                          <td className="px-4 py-2 text-slate-500">{metrics.support}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
