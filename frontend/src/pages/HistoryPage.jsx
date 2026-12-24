import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { History, Languages, Trash2, Volume2 } from "lucide-react";
import { AppLayout } from "../components/Layout";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";

export default function HistoryPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState("recognitions");
  const [data, setData] = useState({ recognitions: [], translations: [] });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/history/");
      setData(res);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const deleteRec = async (id) => {
    try {
      await api.del(`/history/recognition/${id}/`);
      setData((prev) => ({ ...prev, recognitions: prev.recognitions.filter((x) => x.id !== id) }));
      notify("Recognition entry deleted.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  const deleteTrans = async (id) => {
    try {
      await api.del(`/history/translation/${id}/`);
      setData((prev) => ({ ...prev, translations: prev.translations.filter((x) => x.id !== id) }));
      notify("Translation entry deleted.", "success");
    } catch (err) {
      notify(err.message, "error");
    }
  };

  return (
    <AppLayout
      title="Recognition & Translation History"
      subtitle="View, reuse, speak, or delete your saved sign language conversations."
    >
      <div className="space-y-5">
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 shadow-xs">
          <button
            onClick={() => setTab("recognitions")}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              tab === "recognitions" ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <History className="h-4 w-4" /> Recognitions ({data.recognitions.length})
          </button>
          <button
            onClick={() => setTab("translations")}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              tab === "translations" ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Languages className="h-4 w-4" /> Translations ({data.translations.length})
          </button>
        </div>

        <div className="card overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-400">Loading history…</div>
          ) : tab === "recognitions" ? (
            data.recognitions.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-400">No recognition sessions saved yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.recognitions.map((r) => (
                  <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`badge uppercase ${r.mode === "alphabet" ? "bg-teal-50 text-teal-800" : "bg-indigo-50 text-indigo-800"}`}>
                          {r.mode}
                        </span>
                        {r.avg_confidence > 0 && (
                          <span className="badge bg-slate-100 text-slate-600 font-mono">
                            {(r.avg_confidence * 100).toFixed(0)}% avg conf
                          </span>
                        )}
                        <span className="text-xs text-slate-400">{new Date(r.created_at).toLocaleString()}</span>
                      </div>
                      <p className="text-base font-bold text-slate-900 break-words">{r.final_text}</p>
                      {r.translated_text && (
                        <p className="text-sm text-teal-700 font-medium">
                          {r.language.toUpperCase()}: {r.translated_text}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => navigate(`/translate-speech?text=${encodeURIComponent(r.final_text)}`)}
                        className="btn-secondary py-1.5 px-3 text-xs"
                      >
                        <Volume2 className="h-3.5 w-3.5" /> Reuse &amp; Speak
                      </button>
                      <button
                        onClick={() => deleteRec(r.id)}
                        className="btn-secondary py-1.5 px-2.5 text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                        title="Delete entry"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : data.translations.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-400">No translations saved yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.translations.map((t) => (
                <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge bg-emerald-50 text-emerald-800">{t.target_language_name}</span>
                      <span className="text-xs text-slate-400">{new Date(t.created_at).toLocaleString()}</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-800">{t.original_text}</p>
                    <p className="text-base font-bold text-teal-800">{t.translated_text}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => navigate(`/translate-speech?text=${encodeURIComponent(t.original_text)}`)}
                      className="btn-secondary py-1.5 px-3 text-xs"
                    >
                      <Volume2 className="h-3.5 w-3.5" /> Reuse
                    </button>
                    <button
                      onClick={() => deleteTrans(t.id)}
                      className="btn-secondary py-1.5 px-2.5 text-xs text-rose-600 hover:bg-rose-50 hover:border-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
