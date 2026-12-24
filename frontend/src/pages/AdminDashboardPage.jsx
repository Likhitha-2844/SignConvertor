import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Database,
  MessageSquare,
  Users,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";

export default function AdminDashboardPage() {
  const { notify } = useToast();
  const [overview, setOverview] = useState(null);
  const [feedbacks, setFeedbacks] = useState([]);

  const load = () => {
    api.get("/admin/overview/").then(setOverview).catch((e) => notify(e.message, "error"));
    api.get("/admin/feedback/").then(setFeedbacks).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const updateFeedbackStatus = async (id, status) => {
    try {
      await api.patch(`/admin/feedback/${id}/`, { status });
      setFeedbacks((prev) => prev.map((f) => (f.id === id ? { ...f, status } : f)));
      notify(`Feedback marked as ${status}.`, "success", 2000);
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const s = overview?.stats || {};

  return (
    <AppLayout
      title="Administrator Dashboard"
      subtitle="Manage alphabet and ISL word datasets, retrain BiLSTM models, review feedback, and monitor synchronization logs."
    >
      <div className="space-y-6">
        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Alphabet Samples", value: s.alphabet_samples ?? 0, sub: `${s.alphabet_classes ?? 0} classes`, icon: Database, color: "bg-teal-50 text-teal-700" },
            { label: "ISL Word Samples", value: s.word_samples ?? 0, sub: `${s.word_classes ?? 0} words (${s.words_ready_for_training ?? 0} ready)`, icon: BookOpen, color: "bg-indigo-50 text-indigo-700" },
            { label: "Registered Users", value: s.users ?? 0, sub: `${s.total_translations ?? 0} translations`, icon: Users, color: "bg-emerald-50 text-emerald-700" },
            { label: "Pending Feedback", value: s.feedback_pending ?? 0, sub: `${s.incorrect_predictions ?? 0} wrong reports`, icon: MessageSquare, color: "bg-amber-50 text-amber-700" },
          ].map(({ label, value, sub, icon: Icon, color }) => (
            <div key={label} className="card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className="font-mono text-2xl font-extrabold text-slate-900">{value}</span>
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">{label}</p>
                <p className="text-xs text-slate-500">{sub}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Admin quick modules */}
        <div className="grid md:grid-cols-3 gap-4">
          <Link to="/admin/datasets/alphabet" className="card p-5 hover:border-teal-300 hover:shadow-md transition group">
            <Database className="h-6 w-6 text-teal-700" />
            <h3 className="mt-3 text-base font-bold text-slate-900">Alphabet Dataset (A–Z)</h3>
            <p className="mt-1 text-xs text-slate-500">Upload .npy files, capture via webcam, replace, or delete samples with full DB sync.</p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
              Manage <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
            </span>
          </Link>
          <Link to="/admin/datasets/words" className="card p-5 hover:border-indigo-300 hover:shadow-md transition group">
            <BookOpen className="h-6 w-6 text-indigo-700" />
            <h3 className="mt-3 text-base font-bold text-slate-900">ISL Word Dataset (50+)</h3>
            <p className="mt-1 text-xs text-slate-500">Add new ISL words beyond the initial 52, collect genuine webcam gestures, and manage samples.</p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700">
              Manage <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
            </span>
          </Link>
          <Link to="/admin/training" className="card p-5 hover:border-emerald-300 hover:shadow-md transition group">
            <Activity className="h-6 w-6 text-emerald-700" />
            <h3 className="mt-3 text-base font-bold text-slate-900">Model Training &amp; Reports</h3>
            <p className="mt-1 text-xs text-slate-500">Retrain Alphabet or Word BiLSTM models, inspect confusion matrices, activate or roll back versions.</p>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              Open Console <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
            </span>
          </Link>
        </div>

        {/* Active Models Status */}
        <div className="grid md:grid-cols-2 gap-4">
          {["alphabet", "word"].map((mType) => {
            const m = overview?.models?.[mType];
            return (
              <div key={mType} className="card p-5 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900 capitalize">{mType} BiLSTM Model</h4>
                    {m?.available ? (
                      <span className="badge bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Active</span>
                    ) : (
                      <span className="badge bg-amber-50 text-amber-700"><Clock className="h-3 w-3" /> Awaiting Training</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {m?.available
                      ? `Version ${m.version} · ${m.num_classes} classes · Test Accuracy: ${((m.test_accuracy ?? 0) * 100).toFixed(1)}%`
                      : m?.message}
                  </p>
                </div>
                <Link to="/admin/training" className="btn-secondary text-xs py-1.5 px-3 shrink-0">Configure</Link>
              </div>
            );
          })}
        </div>

        {/* Recent logs + Feedback */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="card p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Recent Dataset Update Logs</h3>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {(overview?.recent_dataset_logs || []).map((log) => (
                <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      <span className="uppercase text-teal-700">[{log.dataset_type}]</span> {log.action} {log.label}
                    </span>
                    <span className={`badge ${log.status === "success" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                      {log.status}
                    </span>
                  </div>
                  <p className="text-slate-600">{log.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {log.admin_username || "system"} · {new Date(log.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
              {!overview?.recent_dataset_logs?.length && (
                <p className="py-6 text-center text-xs text-slate-400">No dataset logs yet.</p>
              )}
            </div>
          </div>

          <div className="card p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">User Correction Feedback</h3>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {feedbacks.map((fb) => (
                <div key={fb.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">
                      [{fb.mode.toUpperCase()}] {fb.predicted_label} → {fb.suggested_label}
                    </p>
                    <p className="text-slate-500 truncate">By {fb.username} {fb.comment ? `· ${fb.comment}` : ""}</p>
                  </div>
                  <select
                    value={fb.status}
                    onChange={(e) => updateFeedbackStatus(fb.id, e.target.value)}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold bg-white"
                  >
                    <option value="pending">Pending</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              ))}
              {feedbacks.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-400">No feedback submitted yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
