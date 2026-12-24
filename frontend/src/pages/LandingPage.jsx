import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Database,
  Hand,
  Languages,
  ShieldCheck,
  Sparkles,
  Type,
  Volume2,
} from "lucide-react";
import { PublicLayout } from "../components/Layout";
import { api } from "../api/client";

export default function LandingPage() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api.get("/health/", { auth: false }).then(setHealth).catch(() => {});
  }, []);

  const features = [
    {
      icon: Type,
      title: "A–Z Alphabet Recognition",
      desc: "BiLSTM sequence model trained on 519 real 30×126 MediaPipe landmark samples across all 26 English letters.",
      color: "bg-teal-50 text-teal-700",
    },
    {
      icon: Hand,
      title: "ISL Word Recognition (50+ Vocab)",
      desc: "Dedicated separate BiLSTM pipeline and vocabulary manager for 52+ common Indian Sign Language words.",
      color: "bg-indigo-50 text-indigo-700",
    },
    {
      icon: Sparkles,
      title: "Smart Word & Sentence Builder",
      desc: "Automatically suggests valid words as you spell (H+E+L+L+O → HELLO) with manual confirmation and editing.",
      color: "bg-amber-50 text-amber-700",
    },
    {
      icon: Languages,
      title: "Multilingual Indian Translation",
      desc: "Real-time translation from English into Hindi, Kannada, Tamil, and Telugu with graceful error handling.",
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      icon: Volume2,
      title: "Natural Text-to-Speech",
      desc: "Speak original English or translated Indian language output with play, pause, resume, stop, and voice selection.",
      color: "bg-sky-50 text-sky-700",
    },
    {
      icon: ShieldCheck,
      title: "Secure Admin & Model Versioning",
      desc: "Upload/capture datasets transactionally synced with MySQL, retrain BiLSTM models, view metrics, and roll back safely.",
      color: "bg-rose-50 text-rose-700",
    },
  ];

  const steps = [
    { num: "01", title: "Show Hand Sign", desc: "Webcam + MediaPipe tracks 21 landmarks per hand in real time across 30 consecutive frames." },
    { num: "02", title: "BiLSTM Classification", desc: "Wrist-x ordered, palm-scaled features feed the active BiLSTM model with confidence filtering." },
    { num: "03", title: "Form Words & Sentences", desc: "Combine recognized letters or ISL words with dictionary suggestions and easy editing." },
    { num: "04", title: "Translate & Speak", desc: "Translate into Hindi, Kannada, Tamil, or Telugu and hear natural speech instantly." },
  ];

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(20,184,166,0.22),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(99,102,241,0.18),transparent_40%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full bg-teal-500/15 px-3.5 py-1.5 text-xs font-semibold text-teal-200 ring-1 ring-teal-400/30">
                <Brain className="h-3.5 w-3.5" />
                AI-Powered Indian Sign Language Communication
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
                SignConnect
                <span className="block mt-2 text-2xl sm:text-3xl font-semibold text-teal-300">
                  Communication Without Barriers.
                </span>
              </h1>
              <p className="max-w-2xl text-base sm:text-lg text-slate-300 leading-relaxed">
                A complete real-time Indian Sign Language recognition, word formation, multilingual translation
                (English, Hindi, Kannada, Tamil, Telugu), and speech conversion platform powered by
                MediaPipe, Bidirectional LSTM networks, Django REST Framework, and MySQL.
              </p>
              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link to="/register" className="btn-primary bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold px-6 py-3 text-base">
                  Start Communicating <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-base font-semibold text-white hover:bg-white/20 transition backdrop-blur-sm">
                  Sign In
                </Link>
              </div>
              <div className="flex flex-wrap gap-6 pt-4 text-xs text-slate-300">
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-400" /> 26 Alphabet Classes (519 Samples)</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-400" /> 52+ ISL Word Vocabulary</span>
                <span className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-400" /> 5 Indian Languages</span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white/15 bg-white/5 p-6 backdrop-blur-md shadow-2xl space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-300">Live System Pipeline</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {health ? "API Online" : "Ready"}
                  </span>
                </div>

                <div className="rounded-2xl bg-slate-950/60 p-4 border border-white/10 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Detected Alphabet Sequence</span>
                    <span className="font-mono text-teal-300">30×126 BiLSTM</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {["H", "E", "L", "L", "O"].map((ch, i) => (
                      <div key={i} className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600/30 border border-teal-400/40 font-mono text-lg font-bold text-white">
                        {ch}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/10 text-sm">
                    <span className="text-slate-400">Formed Word:</span>
                    <span className="font-bold tracking-wide text-emerald-300">HELLO</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-white/5 p-3 border border-white/10">
                    <p className="text-slate-400">Hindi Translation</p>
                    <p className="mt-1 text-base font-bold text-white">नमस्ते</p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3 border border-white/10">
                    <p className="text-slate-400">Kannada Translation</p>
                    <p className="mt-1 text-base font-bold text-white">ನಮಸ್ಕಾರ</p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3 border border-white/10">
                    <p className="text-slate-400">Tamil Translation</p>
                    <p className="mt-1 text-base font-bold text-white">வணக்கம்</p>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3 border border-white/10">
                    <p className="text-slate-400">Telugu Translation</p>
                    <p className="mt-1 text-base font-bold text-white">నమస్కారం</p>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1">
                  <span>Alphabet Model:</span>
                  <span className={`font-semibold ${health?.models?.alphabet?.available ? "text-emerald-300" : "text-amber-300"}`}>
                    {health?.models?.alphabet?.available
                      ? `Ready (${health.models.alphabet.version})`
                      : "Awaiting training run"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>ISL Word Model:</span>
                  <span className={`font-semibold ${health?.models?.word?.available ? "text-emerald-300" : "text-amber-300"}`}>
                    {health?.models?.word?.available
                      ? `Ready (${health.models.word.version})`
                      : "Awaiting gesture samples"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl font-extrabold text-slate-900">How SignConnect Works</h2>
          <p className="mt-3 text-slate-600">
            End-to-end deep learning pipeline from live webcam landmarks to multilingual speech output.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {steps.map((s) => (
            <div key={s.num} className="card p-6 relative overflow-hidden">
              <span className="font-mono text-3xl font-extrabold text-teal-100">{s.num}</span>
              <h3 className="mt-2 text-base font-bold text-slate-900">{s.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="bg-white border-y border-slate-200/80 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-extrabold text-slate-900">Built for Real-World Accessibility</h2>
            <p className="mt-3 text-slate-600">
              Separating manual alphabet recognition from direct ISL word gestures with honest, verifiable ML workflows.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map(({ icon: Icon, title, desc, color }) => (
              <div key={title} className="rounded-2xl border border-slate-200/80 p-6 hover:shadow-md transition">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{title}</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Architecture highlight */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-teal-700 to-teal-900 p-8 sm:p-12 text-white flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-200">
              <Database className="h-4 w-4" /> Full-Stack Engineering Architecture
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold">
              Ready to explore SignConnect live?
            </h2>
            <p className="text-teal-100 text-sm sm:text-base">
              Register as a user to recognize signs, form sentences, translate, and speak — or sign in as an administrator to manage datasets and retrain BiLSTM models.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link to="/register" className="btn-secondary text-teal-900 font-bold border-0 px-6 py-3">
              Create Account
            </Link>
            <Link to="/about" className="inline-flex items-center gap-2 rounded-xl border border-teal-400/50 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-600/40 transition">
              Read Project Details
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
