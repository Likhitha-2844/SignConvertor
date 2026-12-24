import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Camera,
  CheckCircle2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import WebcamRecognizer from "../components/WebcamRecognizer";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";

export default function AdminAlphabetDatasetPage() {
  const { notify } = useToast();

  const [classes, setClasses] = useState([]);
  const [selectedLabel, setSelectedLabel] = useState("A");
  const [samples, setSamples] = useState([]);
  const [sessionId, setSessionId] = useState("session_1");
  const [signerTag, setSignerTag] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [showWebcam, setShowWebcam] = useState(false);

  const loadClasses = useCallback(() => {
    api.get("/admin/alphabet/classes/").then(setClasses).catch((e) => notify(e.message, "error"));
  }, [notify]);

  const loadSamples = useCallback(
    (label) => {
      api
        .get(`/admin/alphabet/samples/?label=${encodeURIComponent(label)}`)
        .then(setSamples)
        .catch((e) => notify(e.message, "error"));
    },
    [notify]
  );

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    if (selectedLabel) loadSamples(selectedLabel);
  }, [selectedLabel, loadSamples]);

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    const fd = new FormData();
    fd.append("label", selectedLabel);
    fd.append("session_id", sessionId);
    fd.append("signer_tag", signerTag);
    fd.append("notes", notes);
    files.forEach((f) => fd.append("files", f));

    setUploading(true);
    try {
      const res = await api.upload("/admin/alphabet/upload/", fd);
      notify(`Uploaded ${res.saved_count} sample(s) for "${selectedLabel}".${res.error_count ? ` (${res.error_count} failed)` : ""}`, res.error_count ? "warning" : "success");
      loadClasses();
      loadSamples(selectedLabel);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleWebcamCapture = async (sequence) => {
    try {
      const res = await api.post("/admin/alphabet/capture/", {
        label: selectedLabel,
        landmarks: sequence,
        session_id: sessionId,
        signer_tag: signerTag,
        notes: notes || "Captured via Admin webcam",
      });
      notify(`Saved webcam sample for "${selectedLabel}". Total: ${res.class_sample_count}`, "success");
      loadClasses();
      loadSamples(selectedLabel);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleReplace = async (sampleId, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try {
      await api.upload(`/admin/alphabet/samples/${sampleId}/replace/`, fd);
      notify("Sample file replaced and validated successfully.", "success");
      loadSamples(selectedLabel);
      loadClasses();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDelete = async (sampleId) => {
    if (!window.confirm("Delete this alphabet sample permanently from disk and database?")) return;
    try {
      await api.del(`/admin/alphabet/samples/${sampleId}/`);
      notify("Sample deleted and count synchronized.", "success");
      loadClasses();
      loadSamples(selectedLabel);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const totalSamples = classes.reduce((acc, c) => acc + (c.sample_count || 0), 0);
  const selectedClass = classes.find((c) => c.label === selectedLabel);

  return (
    <AppLayout
      title="Alphabet Dataset Management (A–Z)"
      subtitle="Upload .npy sequences, capture new webcam samples, replace or delete records with transactional MySQL sync."
    >
      <div className="space-y-6">
        <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Synchronized Dataset</p>
            <p className="text-2xl font-extrabold text-slate-900 font-mono">
              {totalSamples} samples <span className="text-sm font-sans font-medium text-slate-500">across {classes.length} alphabet classes</span>
            </p>
          </div>
          <Link to="/admin/training" className="btn-primary">
            <Activity className="h-4 w-4" /> Retrain Alphabet BiLSTM
          </Link>
        </div>

        {/* A–Z class selector grid */}
        <div className="card p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Select Alphabet Class (A–Z)</h2>
          <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-13 gap-2">
            {classes.map((c) => {
              const active = c.label === selectedLabel;
              return (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setSelectedLabel(c.label)}
                  className={`rounded-xl border p-2 flex flex-col items-center justify-center transition cursor-pointer ${
                    active
                      ? "bg-teal-700 text-white border-teal-700 shadow-sm"
                      : "bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-300"
                  }`}
                >
                  <span className="font-mono text-base font-extrabold">{c.label}</span>
                  <span className={`text-[10px] font-mono ${active ? "text-teal-100" : "text-slate-500"}`}>
                    {c.sample_count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Add / Upload / Capture panel */}
        <div className="card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Class "{selectedLabel}" — {selectedClass?.sample_count ?? 0} Samples
              </h2>
              <p className="text-xs text-slate-500">
                All uploads are validated for exact shape <code className="font-mono">(30, 126)</code>, <code className="font-mono">float32</code>, and non-zero hand landmarks.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="btn-primary cursor-pointer">
                <Upload className="h-4 w-4" /> {uploading ? "Uploading…" : "Upload .npy File(s)"}
                <input type="file" accept=".npy" multiple className="hidden" onChange={handleFileUpload} disabled={uploading} />
              </label>
              <button type="button" onClick={() => setShowWebcam((v) => !v)} className="btn-secondary">
                <Camera className="h-4 w-4" /> {showWebcam ? "Hide Webcam Capture" : "Capture via Webcam"}
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Recording Session ID (prevents data leakage)</label>
              <input className="input-field py-2 text-xs" value={sessionId} onChange={(e) => setSessionId(e.target.value)} placeholder="e.g., sess_2026_a" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Signer Tag (optional)</label>
              <input className="input-field py-2 text-xs" value={signerTag} onChange={(e) => setSignerTag(e.target.value)} placeholder="e.g., signer_01" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Notes (optional)</label>
              <input className="input-field py-2 text-xs" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g., bright room lighting" />
            </div>
          </div>

          {showWebcam && (
            <div className="pt-2 border-t border-slate-100">
              <WebcamRecognizer
                mode="capture"
                captureLabel={`Alphabet ${selectedLabel}`}
                onSequenceReady={handleWebcamCapture}
                showNpyUpload={false}
              />
            </div>
          )}
        </div>

        {/* Samples table */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Stored Samples for "{selectedLabel}"</h3>
            <button onClick={() => loadSamples(selectedLabel)} className="btn-secondary py-1.5 px-3 text-xs">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold">
                <tr>
                  <th className="px-4 py-3">File / ID</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Shape &amp; Type</th>
                  <th className="px-4 py-3">Session / Signer</th>
                  <th className="px-4 py-3">Added</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {samples.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{s.original_filename}</p>
                      <p className="font-mono text-[10px] text-slate-400">{s.file_path}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge bg-slate-100 text-slate-700 capitalize">{s.source.replace("_", " ")}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      ({s.frames}, {s.features}) · {s.dtype}
                      <span className="ml-1 text-emerald-600 inline-flex items-center"><CheckCircle2 className="h-3 w-3" /></span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.session_id || "—"} {s.signer_tag ? `(${s.signer_tag})` : ""}
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(s.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <label className="btn-secondary py-1 px-2.5 text-[11px] cursor-pointer">
                          Replace
                          <input type="file" accept=".npy" className="hidden" onChange={(e) => handleReplace(s.id, e)} />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDelete(s.id)}
                          className="btn-secondary py-1 px-2 text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                          title="Delete sample"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {samples.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No samples stored for "{selectedLabel}" yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
