import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, Square, Volume2, RotateCcw } from "lucide-react";
import { api } from "../api/client";
import {
  findBestVoice,
  getAvailableVoices,
  isSpeechSupported,
  pauseSpeech,
  resumeSpeech,
  speakWithWebSpeech,
  stopSpeech,
} from "../utils/tts";
import { useToast } from "../context/ToastContext";

export default function AudioControls({
  originalText = "",
  translatedText = "",
  languageCode = "en",
  ttsCode = "en-IN",
  languageName = "English",
}) {
  const { notify } = useToast();
  const [sourceMode, setSourceMode] = useState(translatedText && languageCode !== "en" ? "translated" : "original");
  const [voices, setVoices] = useState([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState("");
  const [rate, setRate] = useState(0.95);
  const [status, setStatus] = useState("idle"); // idle | playing | paused | loading
  const audioRef = useRef(null);

  useEffect(() => {
    if (!isSpeechSupported()) return;
    const loadVoices = () => {
      const list = getAvailableVoices();
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      stopSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (translatedText && languageCode !== "en") {
      setSourceMode("translated");
    } else {
      setSourceMode("original");
    }
  }, [translatedText, languageCode]);

  useEffect(() => {
    const activeLang = sourceMode === "translated" ? ttsCode : "en-IN";
    const best = findBestVoice(activeLang);
    setSelectedVoiceURI(best ? best.voiceURI : "");
  }, [sourceMode, ttsCode, voices]);

  const activeText = sourceMode === "translated" ? translatedText || originalText : originalText;
  const activeLangCode = sourceMode === "translated" ? languageCode : "en";
  const activeTtsCode = sourceMode === "translated" ? ttsCode : "en-IN";

  const handleStop = () => {
    stopSpeech();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setStatus("idle");
  };

  const handlePlayServerTTS = async () => {
    setStatus("loading");
    try {
      const blob = await api.post(
        "/tts/",
        { text: activeText, lang: activeLangCode },
        { responseType: "blob" }
      );
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onended = () => {
        setStatus("idle");
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setStatus("idle");
        notify("Audio playback failed.", "error");
      };
      await audio.play();
      setStatus("playing");
    } catch (err) {
      setStatus("idle");
      notify(err.message || "Speech synthesis unavailable.", "error");
    }
  };

  const handlePlay = () => {
    if (!activeText?.trim()) {
      notify("Enter or recognize text first before playing speech.", "warning");
      return;
    }
    handleStop();

    const matchedVoice = selectedVoiceURI
      ? voices.find((v) => v.voiceURI === selectedVoiceURI)
      : findBestVoice(activeTtsCode);

    // If browser has a matching voice for this language, use Web Speech API immediately.
    if (isSpeechSupported() && (matchedVoice || activeLangCode === "en")) {
      const ok = speakWithWebSpeech({
        text: activeText,
        langCode: activeTtsCode,
        voiceURI: selectedVoiceURI,
        rate,
        onStart: () => setStatus("playing"),
        onEnd: () => setStatus("idle"),
        onError: () => {
          setStatus("idle");
          handlePlayServerTTS();
        },
      });
      if (ok) return;
    }

    // Fallback to backend gTTS when browser lacks a native regional voice
    handlePlayServerTTS();
  };

  const handlePause = () => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setStatus("paused");
    } else {
      pauseSpeech();
      setStatus("paused");
    }
  };

  const handleResume = () => {
    if (audioRef.current && audioRef.current.paused && audioRef.current.currentTime > 0) {
      audioRef.current.play();
      setStatus("playing");
    } else {
      resumeSpeech();
      setStatus("playing");
    }
  };

  const filteredVoices = voices.filter((v) => {
    const base = activeTtsCode.split("-")[0].toLowerCase();
    return v.lang.toLowerCase().startsWith(base);
  });
  const voiceOptions = filteredVoices.length > 0 ? filteredVoices : voices;

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-100 text-teal-800">
            <Volume2 className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">Text-to-Speech Controls</h4>
            <p className="text-xs text-slate-500">
              {status === "playing"
                ? "Speaking…"
                : status === "paused"
                ? "Paused"
                : status === "loading"
                ? "Generating audio…"
                : `Ready (${sourceMode === "translated" ? languageName : "English"})`}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => { handleStop(); setSourceMode("original"); }}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              sourceMode === "original" ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Original English
          </button>
          <button
            type="button"
            disabled={!translatedText}
            onClick={() => { handleStop(); setSourceMode("translated"); }}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer disabled:opacity-40 ${
              sourceMode === "translated" ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Translated ({languageName})
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Voice Selection</label>
          <select
            className="input-field py-2 text-xs"
            value={selectedVoiceURI}
            onChange={(e) => setSelectedVoiceURI(e.target.value)}
          >
            <option value="">Auto ({activeTtsCode} / Server Fallback)</option>
            {voiceOptions.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Speech Rate: <span className="font-mono text-teal-700">{rate.toFixed(2)}x</span>
          </label>
          <input
            type="range"
            min="0.6"
            max="1.4"
            step="0.05"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="w-full accent-teal-700 mt-2"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handlePlay}
          disabled={!activeText?.trim() || status === "loading"}
          className="btn-primary py-2 px-4"
        >
          <Play className="h-4 w-4" /> Play Speech
        </button>
        <button
          type="button"
          onClick={handlePause}
          disabled={status !== "playing"}
          className="btn-secondary py-2 px-3.5"
        >
          <Pause className="h-4 w-4" /> Pause
        </button>
        <button
          type="button"
          onClick={handleResume}
          disabled={status !== "paused"}
          className="btn-secondary py-2 px-3.5"
        >
          <RotateCcw className="h-4 w-4" /> Resume
        </button>
        <button
          type="button"
          onClick={handleStop}
          disabled={status === "idle"}
          className="btn-secondary py-2 px-3.5 hover:border-rose-200 hover:text-rose-700"
        >
          <Square className="h-4 w-4" /> Stop
        </button>
      </div>
    </div>
  );
}
