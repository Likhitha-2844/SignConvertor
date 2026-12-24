import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Camera,
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import WebcamRecognizer from "../components/WebcamRecognizer";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";

const CATEGORIES = [
  "greeting", "response", "daily", "place", "people", "question", "action", "emotion", "health", "work", "other",
];

export default function AdminWordDatasetPage() {
  const { notify } = useToast();

  const [words, setWords] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedWord, setSelectedWord] = useState(null);
  const [samples, setSamples] = useState([]);

  const [newWordForm, setNewWordForm] = useState({ label: "", category: "greeting", description: "", isl_reference_notes: "" });
  const [showAddForm, setShowAddForm] = useState(false);
  const [showWebcam, setShowWebcam] = useState(false);
  const [sessionId, setSessionId] = useState("word_sess_1");
  const [signerTag, setSignerTag] = useState("");

  const [editingWord, setEditingWord] = useState(null);

  const loadWords = useCallback(() => {
    const q = search ? `?search=${encodeURIComponent(search)}` : "";
    api.get(`/admin/words/${q}`).then((list) => {
      setWords(list);
      if (list.length > 0 && !selectedWord) {
        setSelectedWord(list[0]);
      } else if (selectedWord) {
        const refreshed = list.find((w) => w.id === selectedWord.id);
        setSelectedWord(refreshed || list[0] || null);
      }
    }).catch((e) => notify(e.message, "error"));
  }, [notify, search, selectedWord?.id]);

  const loadSamples = useCallback((label) => {
    if (!label) { setSamples([]); return; }
    api.get(`/admin/words/samples/?label=${encodeURIComponent(label)}`).then(setSamples).catch(() => {});
  }, []);

  useEffect(() => {
    loadWords();
  }, [search]);

  useEffect(() => {
    if (selectedWord) loadSamples(selectedWord.label);
  }, [selectedWord?.label, loadSamples]);

  const handleAddWord = async (e) => {
    e.preventDefault();
    try {
      const created = await api.post("/admin/words/", newWordForm);
      notify(`Added ISL word "${created.label}" to vocabulary.`, "success");
      setNewWordForm({ label: "", category: "greeting", description: "", isl_reference_notes: "" });
      setShowAddForm(false);
      setSelectedWord(created);
      loadWords();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleUpdateWord = async (e) => {
    e.preventDefault();
    if (!editingWord) return;
    try {
      const updated = await api.patch(`/admin/words/${editingWord.id}/`, {
        label: editingWord.label,
        category: editingWord.category,
        description: editingWord.description,
        isl_reference_notes: editingWord.isl_reference_notes,
        gesture_verified: editingWord.gesture_verified,
      });
      notify(`Updated "${updated.label}".`, "success");
      setEditingWord(null);
      setSelectedWord(updated);
      loadWords();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteWord = async (word) => {
    if (!window.confirm(`Delete word "${word.label}" and all ${word.sample_count} sample(s)?`)) return;
    try {
      await api.del(`/admin/words/${word.id}/`);
      notify(`Deleted "${word.label}".`, "success");
      setSelectedWord(null);
      loadWords();
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleUploadSamples = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length || !selectedWord) return;
    const fd = new FormData();
    fd.append("label", selectedWord.label);
    fd.append("session_id", sessionId);
    fd.append("signer_tag", signerTag);
    files.forEach((f) => fd.append("files", f));
    try {
      const res = await api.upload("/admin/words/upload/", fd);
      notify(`Uploaded ${res.saved_count} sample(s) for "${selectedWord.label}".`, "success");
      loadWords();
      loadSamples(selectedWord.label);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleCaptureSample = async (sequence) => {
    if (!selectedWord) return;
    try {
      const res = await api.post("/admin/words/capture/", {
        label: selectedWord.label,
        landmarks: sequence,
        session_id: sessionId,
        signer_tag: signerTag,
        notes: "Captured via Admin webcam",
      });
      notify(`Saved genuine gesture sample for "${selectedWord.label}". Total: ${res.class_sample_count}`, "success");
      loadWords();
      loadSamples(selectedWord.label);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const handleDeleteSample = async (sampleId) => {
    if (!window.confirm("Delete this word gesture sample?")) return;
    try {
      await api.del(`/admin/words/samples/${sampleId}/`);
      notify("Sample deleted.", "success");
      loadWords();
      loadSamples(selectedWord?.label);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const readyCount = words.filter((w) => w.sample_count >= 5).length;
  const totalSamples = words.reduce((a, w) => a + (w.sample_count || 0), 0);

  return (
    <AppLayout
      title="ISL Word Vocabulary & Dataset Management (50+)"
      subtitle="Manage separate genuine ISL word gesture recordings, add new words beyond the initial 52, and prepare data for the Word BiLSTM model."
    >
      <div className="space-y-6">
        <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">ISL Word Dataset Readiness</p>
            <p className="text-2xl font-extrabold text-slate-900 font-mono">
              {totalSamples} samples · {readyCount} / {words.length} words ready
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowAddForm((v) => !v)} className="btn-primary">
              <Plus className="h-4 w-4" /> Add New ISL Word
            </button>
            <Link to="/admin/training" className="btn-secondary">
              <Activity className="h-4 w-4" /> Train Word Model
            </Link>
          </div>
        </div>

        {/* Add new word form */}
        {showAddForm && (
          <form onSubmit={handleAddWord} className="card p-6 space-y-4 border-teal-200 bg-teal-50/30">
            <h3 className="text-base font-bold text-slate-900">Register New ISL Word Label</h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Word Label *</label>
                <input
                  required
                  className="input-field uppercase"
                  placeholder="e.g., EMERGENCY"
                  value={newWordForm.label}
                  onChange={(e) => setNewWordForm({ ...newWordForm, label: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  className="input-field capitalize"
                  value={newWordForm.category}
                  onChange={(e) => setNewWordForm({ ...newWordForm, category: e.target.value })}
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">ISL Reference Notes</label>
                <input
                  className="input-field"
                  placeholder="e.g., ISLRTC reference video #..."
                  value={newWordForm.isl_reference_notes}
                  onChange={(e) => setNewWordForm({ ...newWordForm, isl_reference_notes: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddForm(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">Save Word</button>
            </div>
          </form>
        )}

        {/* Edit word modal-like inline panel */}
        {editingWord && (
          <form onSubmit={handleUpdateWord} className="card p-6 space-y-4 border-indigo-200 bg-indigo-50/30">
            <h3 className="text-base font-bold text-slate-900">Edit Word "{editingWord.label}"</h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <input className="input-field uppercase" value={editingWord.label} onChange={(e) => setEditingWord({ ...editingWord, label: e.target.value })} />
              <select className="input-field capitalize" value={editingWord.category} onChange={(e) => setEditingWord({ ...editingWord, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={editingWord.gesture_verified}
                  onChange={(e) => setEditingWord({ ...editingWord, gesture_verified: e.target.checked })}
                />
                Gesture verified against ISL reference
              </label>
            </div>
            <input
              className="input-field"
              placeholder="ISL reference notes"
              value={editingWord.isl_reference_notes || ""}
              onChange={(e) => setEditingWord({ ...editingWord, isl_reference_notes: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingWord(null)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary bg-indigo-600 hover:bg-indigo-700">Update Word</button>
            </div>
          </form>
        )}

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left: Vocabulary list */}
          <div className="card p-4 lg:col-span-4 space-y-3 h-fit max-h-[700px] flex flex-col">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                className="input-field pl-9 py-2 text-xs"
                placeholder="Search ISL words…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="overflow-y-auto space-y-1.5 pr-1">
              {words.map((w) => {
                const active = selectedWord?.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWord(w)}
                    className={`w-full text-left rounded-xl border px-3 py-2.5 flex items-center justify-between transition cursor-pointer ${
                      active
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-slate-50/70 text-slate-800 border-slate-200/80 hover:border-indigo-300"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{w.label}</p>
                      <p className={`text-[10px] capitalize ${active ? "text-indigo-100" : "text-slate-500"}`}>
                        {w.category} {w.gesture_verified ? "· Verified" : ""}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold px-2 py-0.5 rounded-full ${
                        active
                          ? "bg-white/20 text-white"
                          : w.sample_count >= 5
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {w.sample_count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected word details, capture & samples */}
          <div className="lg:col-span-8 space-y-4">
            {selectedWord ? (
              <>
                <div className="card p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-2xl font-extrabold text-slate-900">{selectedWord.label}</h2>
                        <span className="badge bg-slate-100 text-slate-600 capitalize">{selectedWord.category}</span>
                        {selectedWord.gesture_verified && (
                          <span className="badge bg-emerald-50 text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{selectedWord.isl_reference_notes || "No reference notes yet."}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setEditingWord({ ...selectedWord })} className="btn-secondary py-1.5 px-3 text-xs">
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWord(selectedWord)}
                        className="btn-secondary py-1.5 px-3 text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <input className="input-field py-2 text-xs" placeholder="Session ID (e.g., word_sess_1)" value={sessionId} onChange={(e) => setSessionId(e.target.value)} />
                    <input className="input-field py-2 text-xs" placeholder="Signer tag (e.g., signer_01)" value={signerTag} onChange={(e) => setSignerTag(e.target.value)} />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <label className="btn-primary bg-indigo-600 hover:bg-indigo-700 cursor-pointer">
                      <Upload className="h-4 w-4" /> Upload .npy Gesture(s)
                      <input type="file" accept=".npy" multiple className="hidden" onChange={handleUploadSamples} />
                    </label>
                    <button type="button" onClick={() => setShowWebcam((v) => !v)} className="btn-secondary">
                      <Camera className="h-4 w-4" /> {showWebcam ? "Hide Webcam" : "Record Gesture via Webcam"}
                    </button>
                  </div>

                  {showWebcam && (
                    <div className="pt-2 border-t border-slate-100">
                      <WebcamRecognizer
                        mode="capture"
                        captureLabel={selectedWord.label}
                        onSequenceReady={handleCaptureSample}
                        showNpyUpload={false}
                      />
                    </div>
                  )}
                </div>

                <div className="card overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 font-bold text-sm text-slate-900">
                    Recorded Gesture Samples ({samples.length})
                  </div>
                  {samples.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-400">
                      No genuine gesture recordings for "{selectedWord.label}" yet. Capture via webcam or upload validated (30×126) float32 `.npy` files.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {samples.map((s) => (
                        <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">{s.original_filename}</p>
                            <p className="text-slate-500 font-mono text-[10px]">
                              ({s.frames}, {s.features}) {s.dtype} · {s.source} · {s.session_id || "no-session"}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteSample(s.id)}
                            className="btn-secondary py-1 px-2 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="card p-12 text-center text-sm text-slate-400">Select an ISL word from the left list.</div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
