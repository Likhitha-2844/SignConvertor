import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Hand,
  History,
  Languages,
  MessageSquarePlus,
  Sparkles,
  Type,
  Volume2,
  AlertCircle,
} from "lucide-react";
import { AppLayout } from "../components/Layout";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function DashboardPage() {
  const { user, isAdmin } = useAuth();
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    api.get("/dashboard/summary/").then(setSummary).catch(() => {});
  }, []);

  const alphaModel = summary?.models?.alphabet;
  const wordModel = summary?.models?.word;

  const quickActions = [
    {
      to: "/recognize/alphabet",
      title: "Alphabet Recognition",
      desc: "Recognize A–Z hand signs & auto-form English words.",
      icon: Type,
      tone: "bg-teal-50 text-teal-700 border-teal-200/70",
    },
    {
      to: "/recognize/words",
      title: "ISL Word Recognition",
      desc: "Recognize direct Indian Sign Language word gestures.",
      icon: Hand,
      tone: "bg-indigo-50 text-indigo-700 border-indigo-200/70",
    },
    {
      to: "/sentence-builder",
      title: "Sentence Builder",
      desc: "Combine letters/words with dictionary completion.",
      icon: Sparkles,
      tone: "bg-amber-50 text-amber-700 border-amber-200/70",
    },
    {
      to: "/translate-speech",
      title: "Translation & Speech",
      desc: "Translate into Hindi, Kannada, Tamil, Telugu & listen.",
      icon: Languages,
      tone: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    },
  ];

  return (
    <AppLayout
      title={`Welcome, ${user?.full_name || user?.username}`}
      subtitle="Choose a recognition mode or continue building your multilingual sentence."
    >
      <div className="space-y-6">
        {/* Stat tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Saved Recognitions", value: summary?.stats?.recognitions ?? 0, icon: History, color: "text-teal-700 bg-teal-50" },
            { label: "Translations", value: summary?.stats?.translations ?? 0, icon: Languages, color: "text-indigo-700 bg-indigo-50" },
            { label: "Alphabet Classes", value: summary?.stats?.alphabet_classes ?? 26, icon: Type, color: "text-emerald-700 bg-emerald-50" },
            { label: "ISL Word Vocab", value: summary?.stats?.word_vocabulary ?? 52, icon: Hand, color: "text-amber-700 bg-amber-50" },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="card p-5 flex items-center gap-4">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl shrink-0 ${color}`}>
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-extrabold text-slate-900 font-mono">{value}</p>
                <p className="text-xs font-medium text-slate-500">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Model Readiness Status */}
        <div className="grid md:grid-cols-2 gap-4">
          <div className="card p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">Alphabet BiLSTM Model (A–Z)</h3>
                {alphaModel?.available ? (
                  <span className="badge bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Ready</span>
                ) : (
                  <span className="badge bg-amber-50 text-amber-700"><Clock className="h-3 w-3" /> Awaiting Training</span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {alphaModel?.available
                  ? `Active version ${alphaModel.version} · ${alphaModel.num_classes} classes · Test Acc: ${((alphaModel.test_accuracy ?? 0) * 100).toFixed(1)}%`
                  : alphaModel?.message || "Checking active model status…"}
              </p>
            </div>
            <Link to={isAdmin && !alphaModel?.available ? "/admin/training" : "/recognize/alphabet"} className="btn-secondary py-1.5 px-3 text-xs shrink-0">
              {alphaModel?.available ? "Open" : "Details"}
            </Link>
          </div>

          <div className="card p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">ISL Word BiLSTM Model (50+)</h3>
                {wordModel?.available ? (
                  <span className="badge bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Ready</span>
                ) : (
                  <span className="badge bg-amber-50 text-amber-700"><AlertCircle className="h-3 w-3" /> Awaiting Samples</span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {wordModel?.available
                  ? `Active version ${wordModel.version} · ${wordModel.num_classes} words`
                  : "Collect genuine ISL word gesture recordings in Admin Dataset Management to train this model."}
              </p>
            </div>
            <Link to={isAdmin ? "/admin/datasets/words" : "/recognize/words"} className="btn-secondary py-1.5 px-3 text-xs shrink-0">
              {isAdmin ? "Collect" : "Open"}
            </Link>
          </div>
        </div>

        {/* Quick Actions */}
        <div>
          <h2 className="text-base font-bold text-slate-900 mb-3">Quick Launch</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {quickActions.map(({ to, title, desc, icon: Icon, tone }) => (
              <Link key={to} to={to} className="card p-5 group hover:shadow-md hover:border-teal-300 transition flex flex-col justify-between">
                <div>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${tone}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-slate-900 group-hover:text-teal-800">{title}</h3>
                  <p className="mt-1 text-xs text-slate-500 leading-relaxed">{desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                  Launch <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition" />
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent History */}
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="card p-6 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Recent Recognition Sessions</h2>
              <Link to="/history" className="text-xs font-semibold text-teal-700 hover:underline">View all</Link>
            </div>
            {summary?.recent_recognitions?.length ? (
              <div className="divide-y divide-slate-100">
                {summary.recent_recognitions.map((r) => (
                  <div key={r.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{r.final_text}</p>
                      <p className="text-xs text-slate-500">
                        <span className="uppercase font-semibold">{r.mode}</span> · {new Date(r.created_at).toLocaleString()}
                      </p>
                    </div>
                    <Link
                      to={`/translate-speech?text=${encodeURIComponent(r.final_text)}`}
                      className="btn-secondary py-1.5 px-3 text-xs shrink-0"
                    >
                      <Volume2 className="h-3.5 w-3.5" /> Speak
                    </Link>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-400">
                No saved recognitions yet. Start signing in Alphabet or Word Recognition mode!
              </div>
            )}
          </div>

          <div className="card p-6 flex flex-col justify-between bg-gradient-to-br from-teal-700 to-teal-900 text-white border-0">
            <div className="space-y-3">
              <MessageSquarePlus className="h-8 w-8 text-teal-200" />
              <h3 className="text-lg font-bold">Help Improve Accuracy</h3>
              <p className="text-xs text-teal-100 leading-relaxed">
                Notice a misclassified alphabet or word sign? Submit feedback with the expected label so administrators can review and expand the training dataset.
              </p>
            </div>
            <Link to="/feedback" className="mt-6 btn-secondary text-teal-900 border-0 w-full">
              Submit Prediction Feedback
            </Link>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
