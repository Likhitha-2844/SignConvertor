import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Delete, RotateCcw, Save, Space, Sparkles, Volume2 } from "lucide-react";
import { AppLayout } from "../components/Layout";
import { getWordSuggestions } from "../utils/dictionary";
import { api } from "../api/client";
import { useToast } from "../context/ToastContext";

export default function SentenceBuilderPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [words, setWords] = useState([]);
  const [activeToken, setActiveToken] = useState("");
  const [saving, setSaving] = useState(false);

  const suggestions = getWordSuggestions(activeToken);
  const fullSentence = [...words, ...(activeToken.trim() ? [activeToken.trim()] : [])].join(" ");

  const commitWord = (word) => {
    const clean = (word || activeToken).trim().toUpperCase();
    if (!clean) return;
    setWords((prev) => [...prev, clean]);
    setActiveToken("");
  };

  const handleSave = async () => {
    if (!fullSentence) return;
    setSaving(true);
    try {
      await api.post("/history/", {
        mode: "alphabet",
        final_text: fullSentence,
        recognized_tokens: words.map((w) => ({ label: w, confidence: 1, source: "builder" })),
        avg_confidence: 1,
      });
      notify("Sentence saved to Recognition History.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const quickPhrases = [
    "HELLO HOW ARE YOU",
    "THANK YOU VERY MUCH",
    "PLEASE HELP ME",
    "I NEED WATER",
    "GOOD MORNING",
    "NICE TO MEET YOU",
  ];

  return (
    <AppLayout
      title="Sentence Builder"
      subtitle="Spell words with smart dictionary completion, compose sentences, and convert to multilingual speech."
    >
      <div className="space-y-6 max-w-4xl">
        <div className="card p-6 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 min-h-[110px] flex flex-wrap items-center gap-2">
            {words.map((w, i) => (
              <button
                key={i}
                type="button"
                title="Click to remove this word"
                onClick={() => setWords((prev) => prev.filter((_, idx) => idx !== i))}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-lg font-bold text-slate-900 shadow-xs hover:border-rose-300 hover:text-rose-700 transition cursor-pointer"
              >
                {w}
              </button>
            ))}
            {activeToken ? (
              <span className="rounded-xl bg-teal-600 px-3.5 py-2 text-lg font-mono font-bold text-white">
                {activeToken}
              </span>
            ) : words.length === 0 ? (
              <span className="text-sm text-slate-400">Start typing letters below or click letters on the keypad…</span>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              className="input-field flex-1 min-w-[200px] font-mono text-base font-bold uppercase"
              placeholder="Spell current word (e.g., HELLO)"
              value={activeToken}
              onChange={(e) => setActiveToken(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  commitWord();
                }
              }}
            />
            <button type="button" onClick={() => commitWord()} disabled={!activeToken.trim()} className="btn-secondary">
              <Space className="h-4 w-4" /> Add Word
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeToken) setActiveToken((s) => s.slice(0, -1));
                else setWords((prev) => prev.slice(0, -1));
              }}
              className="btn-secondary"
            >
              <Delete className="h-4 w-4" /> Backspace
            </button>
            <button type="button" onClick={() => { setWords([]); setActiveToken(""); }} className="btn-secondary">
              <RotateCcw className="h-4 w-4" /> Clear
            </button>
          </div>

          {(suggestions.completions.length > 0 || suggestions.corrections.length > 0) && (
            <div className="rounded-xl bg-teal-50/70 border border-teal-100 p-3.5 space-y-2">
              <p className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" /> Dictionary Suggestions (click to confirm)
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestions.completions.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => commitWord(w)}
                    className="rounded-lg bg-white border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
                  >
                    {w}
                  </button>
                ))}
                {suggestions.corrections.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => commitWord(w)}
                    className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* On-screen A-Z keypad */}
          <div className="grid grid-cols-7 sm:grid-cols-9 md:grid-cols-13 gap-1.5 pt-2">
            {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setActiveToken((prev) => prev + ch)}
                className="h-10 rounded-lg border border-slate-200 bg-white font-mono text-sm font-bold text-slate-800 hover:bg-teal-600 hover:text-white hover:border-teal-600 transition cursor-pointer"
              >
                {ch}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button type="button" onClick={handleSave} disabled={!fullSentence || saving} className="btn-secondary">
              <Save className="h-4 w-4" /> Save to History
            </button>
            <button
              type="button"
              disabled={!fullSentence}
              onClick={() => navigate(`/translate-speech?text=${encodeURIComponent(fullSentence)}`)}
              className="btn-primary"
            >
              <Volume2 className="h-4 w-4" /> Translate &amp; Speak <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="card p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Quick Communication Phrases</h3>
          <div className="flex flex-wrap gap-2">
            {quickPhrases.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => {
                  setWords(phrase.split(" "));
                  setActiveToken("");
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-800 transition cursor-pointer"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
