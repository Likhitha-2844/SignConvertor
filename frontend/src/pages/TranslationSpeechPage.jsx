import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Copy, Languages, Loader2 } from "lucide-react";
import { AppLayout } from "../components/Layout";
import AudioControls from "../components/AudioControls";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export default function TranslationSpeechPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [params] = useSearchParams();

  const [languages, setLanguages] = useState([
    { code: "en", name: "English", native_name: "English", tts_code: "en-IN" },
    { code: "hi", name: "Hindi", native_name: "हिन्दी", tts_code: "hi-IN" },
    { code: "kn", name: "Kannada", native_name: "ಕನ್ನಡ", tts_code: "kn-IN" },
    { code: "ta", name: "Tamil", native_name: "தமிழ்", tts_code: "ta-IN" },
    { code: "te", name: "Telugu", native_name: "తెలుగు", tts_code: "te-IN" },
  ]);
  const [inputText, setInputText] = useState(params.get("text") || "");
  const [targetLang, setTargetLang] = useState(user?.preferred_language || "kn");
  const [translatedText, setTranslatedText] = useState("");
  const [provider, setProvider] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get("/languages/", { auth: false }).then((d) => {
      if (Array.isArray(d) && d.length) setLanguages(d);
    }).catch(() => {});
  }, []);

  const selectedLangObj = languages.find((l) => l.code === targetLang) || languages[0];

  const handleTranslate = async (e) => {
    e?.preventDefault();
    const clean = inputText.trim();
    if (!clean) {
      notify("Please enter English text to translate.", "warning");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/translate/", {
        text: clean,
        target: targetLang,
        save_history: true,
      });
      setTranslatedText(res.translated_text);
      setProvider(res.provider);
      notify(`Translated to ${res.target_language_name}.`, "success");
    } catch (err) {
      setTranslatedText("");
      setProvider("");
      setError(err.message || "Translation service failed. Check your network connection and retry.");
    } finally {
      setLoading(false);
    }
  };

  const copyText = (val) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    notify("Copied to clipboard.", "info", 2000);
  };

  return (
    <AppLayout
      title="Multilingual Translation & Speech"
      subtitle="Translate recognized English sentences into Hindi, Kannada, Tamil, or Telugu and hear natural speech."
    >
      <div className="space-y-6 max-w-4xl">
        <form onSubmit={handleTranslate} className="card p-6 space-y-5">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Original English Text
              </label>
              <textarea
                rows={3}
                className="input-field text-base font-medium"
                placeholder="Type or paste recognized English text (e.g., HELLO HOW ARE YOU)"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
              />
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Target Language
                </label>
                <select
                  className="input-field font-semibold"
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                >
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} {l.native_name && l.native_name !== l.name ? `(${l.native_name})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" disabled={loading || !inputText.trim()} className="btn-primary w-full py-3">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
                {loading ? "Translating…" : "Translate Text"}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Output comparison */}
          <div className="grid md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Original (English)</span>
                <button type="button" onClick={() => copyText(inputText)} className="text-xs text-slate-500 hover:text-teal-700 cursor-pointer flex items-center gap-1">
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
              <p className="text-lg font-bold text-slate-900 min-h-[3.5rem] break-words">
                {inputText || <span className="text-sm font-normal text-slate-400">No text entered yet</span>}
              </p>
            </div>

            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  Translated ({selectedLangObj?.name})
                </span>
                <div className="flex items-center gap-2">
                  {provider && (
                    <span className="badge bg-white text-teal-700 border border-teal-200 text-[10px]">
                      <CheckCircle2 className="h-3 w-3" /> {provider}
                    </span>
                  )}
                  <button type="button" onClick={() => copyText(translatedText)} className="text-xs text-teal-700 hover:text-teal-900 cursor-pointer flex items-center gap-1">
                    <Copy className="h-3 w-3" /> Copy
                  </button>
                </div>
              </div>
              <p className="text-xl font-bold text-teal-950 min-h-[3.5rem] break-words">
                {translatedText || (
                  <span className="text-sm font-normal text-teal-700/60">
                    Click "Translate Text" to generate output
                  </span>
                )}
              </p>
            </div>
          </div>

          <AudioControls
            originalText={inputText}
            translatedText={translatedText}
            languageCode={selectedLangObj?.code || "en"}
            ttsCode={selectedLangObj?.tts_code || "en-IN"}
            languageName={selectedLangObj?.name || "English"}
          />
        </form>
      </div>
    </AppLayout>
  );
}
