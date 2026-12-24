import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/ProtectedRoute";

import LandingPage from "./pages/LandingPage";
import AboutPage from "./pages/AboutPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import AlphabetRecognitionPage from "./pages/AlphabetRecognitionPage";
import WordRecognitionPage from "./pages/WordRecognitionPage";
import SentenceBuilderPage from "./pages/SentenceBuilderPage";
import TranslationSpeechPage from "./pages/TranslationSpeechPage";
import HistoryPage from "./pages/HistoryPage";
import FeedbackPage from "./pages/FeedbackPage";
import ProfilePage from "./pages/ProfilePage";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminAlphabetDatasetPage from "./pages/AdminAlphabetDatasetPage";
import AdminWordDatasetPage from "./pages/AdminWordDatasetPage";
import AdminTrainingReportsPage from "./pages/AdminTrainingReportsPage";

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* Public pages */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* User protected pages */}
            <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/recognize/alphabet" element={<ProtectedRoute><AlphabetRecognitionPage /></ProtectedRoute>} />
            <Route path="/recognize/words" element={<ProtectedRoute><WordRecognitionPage /></ProtectedRoute>} />
            <Route path="/sentence-builder" element={<ProtectedRoute><SentenceBuilderPage /></ProtectedRoute>} />
            <Route path="/translate-speech" element={<ProtectedRoute><TranslationSpeechPage /></ProtectedRoute>} />
            <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
            <Route path="/feedback" element={<ProtectedRoute><FeedbackPage /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

            {/* Admin protected pages */}
            <Route path="/admin" element={<ProtectedRoute adminOnly><AdminDashboardPage /></ProtectedRoute>} />
            <Route path="/admin/datasets/alphabet" element={<ProtectedRoute adminOnly><AdminAlphabetDatasetPage /></ProtectedRoute>} />
            <Route path="/admin/datasets/words" element={<ProtectedRoute adminOnly><AdminWordDatasetPage /></ProtectedRoute>} />
            <Route path="/admin/training" element={<ProtectedRoute adminOnly><AdminTrainingReportsPage /></ProtectedRoute>} />

            {/* Catch-all */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
