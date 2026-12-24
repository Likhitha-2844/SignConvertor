import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { MessageSquarePlus, Send } from "lucide-react";
import { AppLayout } from "../components/Layout";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";

export default function FeedbackPage() {
  const { notify } = useToast();
  const [params] = useSearchParams();

  const [form, setForm] = useState({
    mode: params.get("mode") || "alphabet",
    predicted_label: params.get("predicted") || "",
    suggested_label: "",
    confidence: Number(params.get("confidence") || 0),
    sentence_context: params.get("context") || "",
    comment: "",
  });
  const [items, setItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadFeedback = () => api.get("/feedback/").then(setItems).catch(() => {});
  useEffect(() => {
    loadFeedback();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.predicted_label.trim() || !form.suggested_label.trim()) {
      notify("Enter both predicted and correct labels.", "warning");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/feedback/", form);
      notify("Thank you! Your feedback has been submitted for admin review.", "success");
      setForm((prev) => ({ ...prev, suggested_label: "", comment: "" }));
      loadFeedback();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = {
    pending: "bg-amber-50 text-amber-800",
    reviewed: "bg-sky-50 text-sky-800",
    resolved: "bg-emerald-50 text-emerald-800",
  };

  return (
    <AppLayout
      title="Prediction Feedback"
      subtitle="Report incorrect predictions and suggest the right alphabet or ISL word label."
    >
      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={handleSubmit} className="card p-6 space-y-4 lg:col-span-5 h-fit">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <MessageSquarePlus className="h-5 w-5 text-teal-700" /> Submit Correction
          </h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Recognition Mode</label>
            <select
              className="input-field"
              value={form.mode}
              onChange={(e) => setForm({ ...form, mode: e.target.value })}
            >
              <option value="alphabet">Alphabet (A–Z)</option>
              <option value="word">ISL Word</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Predicted Label *</label>
              <input
                type="text"
                required
                className="input-field uppercase"
                placeholder="e.g., M"
                value={form.predicted_label}
                onChange={(e) => setForm({ ...form, predicted_label: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Correct Label *</label>
              <input
                type="text"
                required
                className="input-field uppercase"
                placeholder="e.g., N"
                value={form.suggested_label}
                onChange={(e) => setForm({ ...form, suggested_label: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sentence / Context (optional)</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g., Trying to sign THANK YOU"
              value={form.sentence_context}
              onChange={(e) => setForm({ ...form, sentence_context: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes (lighting, angle, hand position)</label>
            <textarea
              rows={3}
              className="input-field"
              placeholder="Optional details that help improve the dataset…"
              value={form.comment}
              onChange={(e) => setForm({ ...form, comment: e.target.value })}
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-primary w-full">
            <Send className="h-4 w-4" /> {submitting ? "Submitting…" : "Submit Feedback"}
          </button>
        </form>

        <div className="card p-6 lg:col-span-7 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Your Submitted Feedback</h2>
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">You haven't submitted any feedback yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((fb) => (
                <div key={fb.id} className="py-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <span className="badge bg-slate-100 text-slate-600 uppercase">{fb.mode}</span>
                      <span>
                        Predicted <code className="text-rose-700">{fb.predicted_label}</code> → Suggested{" "}
                        <code className="text-emerald-700">{fb.suggested_label}</code>
                      </span>
                    </div>
                    <span className={`badge capitalize ${statusBadge[fb.status] || statusBadge.pending}`}>
                      {fb.status}
                    </span>
                  </div>
                  {fb.comment && <p className="text-xs text-slate-600">{fb.comment}</p>}
                  <p className="text-[11px] text-slate-400">{new Date(fb.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
