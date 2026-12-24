/**
 * Web Speech API helper with voice selection & graceful error handling.
 */

export function isSpeechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function getAvailableVoices() {
  if (!isSpeechSupported()) return [];
  return window.speechSynthesis.getVoices() || [];
}

export function findBestVoice(langCode = "en-IN") {
  const voices = getAvailableVoices();
  if (!voices.length) return null;
  const target = langCode.toLowerCase();
  const base = target.split("-")[0];

  return (
    voices.find((v) => v.lang.toLowerCase() === target) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(base + "-")) ||
    voices.find((v) => v.lang.toLowerCase() === base) ||
    null
  );
}

export function speakWithWebSpeech({ text, langCode = "en-IN", voiceURI, rate = 0.95, pitch = 1, onStart, onEnd, onError }) {
  if (!isSpeechSupported()) {
    onError?.("Your browser does not support Web Speech synthesis.");
    return false;
  }
  const clean = (text || "").trim();
  if (!clean) return false;

  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(clean);
  utter.lang = langCode;
  utter.rate = rate;
  utter.pitch = pitch;

  const voices = getAvailableVoices();
  if (voiceURI) {
    const chosen = voices.find((v) => v.voiceURI === voiceURI);
    if (chosen) utter.voice = chosen;
  } else {
    const best = findBestVoice(langCode);
    if (best) utter.voice = best;
  }

  utter.onstart = () => onStart?.();
  utter.onend = () => onEnd?.();
  utter.onerror = (e) => onError?.(e.error || "Speech synthesis error");

  window.speechSynthesis.speak(utter);
  return true;
}

export function pauseSpeech() {
  if (isSpeechSupported() && window.speechSynthesis.speaking) {
    window.speechSynthesis.pause();
  }
}

export function resumeSpeech() {
  if (isSpeechSupported() && window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }
}

export function stopSpeech() {
  if (isSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}
