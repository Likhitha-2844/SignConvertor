import React, { useCallback, useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Hand,
  Loader2,
  Sparkles,
  Sun,
  Upload,
  AlertTriangle,
  Scan,
} from "lucide-react";
import {
  SEQ_LEN,
  drawHandLandmarks,
  extractFrameFromLandmarks,
  parseNpyFile,
} from "../utils/handFeatures";

/**
 * Reusable live MediaPipe + webcam 30-frame sequence collector.
 *
 * Modes:
 * - recognize: streams 30-frame sequences to onSequenceReady(seq) automatically or on manual Capture.
 * - capture: records a clean 30-frame gesture sequence (with optional 3-2-1 countdown) for Admin Dataset Collection.
 */
export default function WebcamRecognizer({
  mode = "recognize", // "recognize" | "capture"
  onSequenceReady,
  autoPredict = false,
  disabled = false,
  isBusy = false,
  showNpyUpload = true,
  captureLabel = "",
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const landmarkerRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastVideoTimeRef = useRef(-1);
  const bufferRef = useRef([]);
  const lastSentAtRef = useRef(0);
  const isRecordingManualRef = useRef(false);
  const onSequenceReadyRef = useRef(onSequenceReady);
  onSequenceReadyRef.current = onSequenceReady;

  const [cameraActive, setCameraActive] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [error, setError] = useState("");
  const [handsDetected, setHandsDetected] = useState(0);
  const [bufferCount, setBufferCount] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const [npyStatus, setNpyStatus] = useState("");

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    bufferRef.current = [];
    isRecordingManualRef.current = false;
    setBufferCount(0);
    setHandsDetected(0);
    setCameraActive(false);
    setCapturing(false);
    setCountdown(0);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      landmarkerRef.current?.close?.();
    };
  }, [stopCamera]);

  const initLandmarker = async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm"
    );
    const landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    }).catch(async () => {
      // Fallback to CPU delegate if WebGL GPU delegate unavailable
      return HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    });
    landmarkerRef.current = landmarker;
    return landmarker;
  };

  const detectLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !canvas || !landmarker || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(detectLoop);
      return;
    }

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
    }

    const now = performance.now();
    if (video.currentTime !== lastVideoTimeRef.current) {
      lastVideoTimeRef.current = video.currentTime;
      const results = landmarker.detectForVideo(video, now);
      const hands = results?.landmarks || [];
      setHandsDetected(hands.length);

      const ctx = canvas.getContext("2d");
      drawHandLandmarks(ctx, hands, canvas.width, canvas.height, true);

      if (hands.length > 0) {
        const frameVec = extractFrameFromLandmarks(hands);
        if (isRecordingManualRef.current) {
          bufferRef.current.push(frameVec);
          setBufferCount(bufferRef.current.length);
          if (bufferRef.current.length >= SEQ_LEN) {
            const seq = bufferRef.current.slice(0, SEQ_LEN);
            bufferRef.current = [];
            isRecordingManualRef.current = false;
            setCapturing(false);
            setBufferCount(0);
            onSequenceReadyRef.current?.(seq, "webcam");
          }
        } else if (mode === "recognize") {
          bufferRef.current.push(frameVec);
          if (bufferRef.current.length > SEQ_LEN) {
            bufferRef.current.shift();
          }
          setBufferCount(bufferRef.current.length);

          if (
            autoPredict &&
            !isBusy &&
            bufferRef.current.length === SEQ_LEN &&
            now - lastSentAtRef.current > 650
          ) {
            lastSentAtRef.current = now;
            onSequenceReadyRef.current?.([...bufferRef.current], "webcam");
          }
        }
      } else if (mode === "recognize" && !isRecordingManualRef.current && bufferRef.current.length > 0) {
        // Slowly decay buffer when hands leave frame so stale gestures don't mix
        bufferRef.current.shift();
        setBufferCount(bufferRef.current.length);
      }
    }

    rafRef.current = requestAnimationFrame(detectLoop);
  }, [autoPredict, isBusy, mode]);

  const startCamera = async () => {
    setError("");
    setInitializing(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Webcam API is not supported in this browser.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      await initLandmarker();
      setCameraActive(true);
      lastVideoTimeRef.current = -1;
      rafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      stopCamera();
      if (err.name === "NotAllowedError") {
        setError("Camera permission was denied. Please allow webcam access in your browser settings and retry.");
      } else if (err.name === "NotFoundError") {
        setError("No webcam was detected on this device. You can still test using an uploaded .npy file.");
      } else {
        setError(err.message || "Could not start camera or load MediaPipe hand detector.");
      }
    } finally {
      setInitializing(false);
    }
  };

  const triggerCaptureSequence = () => {
    if (!cameraActive || capturing) return;
    setError("");
    if (mode === "capture") {
      // Short 2-second countdown so signer can position hands cleanly
      let c = 2;
      setCountdown(c);
      const timer = setInterval(() => {
        c -= 1;
        setCountdown(c);
        if (c <= 0) {
          clearInterval(timer);
          bufferRef.current = [];
          setBufferCount(0);
          isRecordingManualRef.current = true;
          setCapturing(true);
        }
      }, 650);
    } else {
      if (bufferRef.current.length === SEQ_LEN) {
        onSequenceReadyRef.current?.([...bufferRef.current], "webcam");
      } else {
        bufferRef.current = [];
        setBufferCount(0);
        isRecordingManualRef.current = true;
        setCapturing(true);
      }
    }
  };

  const handleNpyUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setNpyStatus("Parsing .npy sequence…");
    try {
      const seq = await parseNpyFile(file);
      setNpyStatus(`Loaded ${file.name} (30×126 float32)`);
      onSequenceReadyRef.current?.(seq, "npy_upload", file.name);
    } catch (err) {
      setNpyStatus("");
      setError(err.message);
    }
  };

  const progressPct = Math.min(100, Math.round((bufferCount / SEQ_LEN) * 100));

  return (
    <div className="space-y-4">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-900 border border-slate-800 shadow-inner">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover -scale-x-100 ${cameraActive ? "opacity-100" : "opacity-0"}`}
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full object-cover pointer-events-none"
        />

        {/* Idle overlay */}
        {!cameraActive && !initializing && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <Camera className="h-8 w-8 text-teal-300" />
            </div>
            <h3 className="text-lg font-bold">Live Webcam Preview</h3>
            <p className="mt-1 max-w-sm text-xs text-slate-300">
              Click Start Camera to activate MediaPipe hand landmark tracking and collect 30-frame gesture sequences.
            </p>
            <button
              type="button"
              onClick={startCamera}
              disabled={disabled}
              className="mt-5 btn-primary bg-teal-500 hover:bg-teal-600 text-slate-950 font-bold"
            >
              <Camera className="h-4 w-4" /> Start Camera
            </button>
          </div>
        )}

        {/* Loading overlay */}
        {initializing && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 text-white gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-teal-400" />
            <p className="text-sm font-medium">Starting camera &amp; loading MediaPipe HandLandmarker…</p>
          </div>
        )}

        {/* Countdown overlay */}
        {countdown > 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px]">
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-teal-600 text-white text-5xl font-extrabold shadow-2xl animate-pulse">
              {countdown}
            </div>
          </div>
        )}

        {/* Live HUD pills */}
        {cameraActive && (
          <>
            <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                <span className={`h-2 w-2 rounded-full ${handsDetected > 0 ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
                {handsDetected === 0
                  ? "No hand visible"
                  : `${handsDetected} hand${handsDetected > 1 ? "s" : ""} tracked`}
              </span>
              {capturing && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white shadow">
                  <span className="h-2 w-2 rounded-full bg-white animate-ping" />
                  Recording {captureLabel || "gesture"}…
                </span>
              )}
            </div>

            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-white/90 mb-1.5">
                <span>Sequence Buffer (30 consecutive frames)</span>
                <span className="font-mono">{bufferCount} / {SEQ_LEN}</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 rounded-full ${
                    bufferCount >= SEQ_LEN ? "bg-emerald-400" : capturing ? "bg-rose-400" : "bg-teal-400"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        {!cameraActive ? (
          <button type="button" onClick={startCamera} disabled={initializing || disabled} className="btn-primary">
            <Camera className="h-4 w-4" /> Start Camera
          </button>
        ) : (
          <button type="button" onClick={stopCamera} className="btn-secondary hover:text-rose-700 hover:border-rose-200">
            <CameraOff className="h-4 w-4" /> Stop Camera
          </button>
        )}

        <button
          type="button"
          onClick={triggerCaptureSequence}
          disabled={!cameraActive || capturing || countdown > 0 || isBusy || disabled}
          className="btn-primary bg-indigo-600 hover:bg-indigo-700"
        >
          {mode === "capture" ? (
            <>
              <Scan className="h-4 w-4" /> Record 30-Frame Sample
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" /> Capture &amp; Predict
            </>
          )}
        </button>

        {showNpyUpload && (
          <label className="btn-secondary cursor-pointer">
            <Upload className="h-4 w-4" /> Test .npy File
            <input type="file" accept=".npy" className="hidden" onChange={handleNpyUpload} disabled={disabled || isBusy} />
          </label>
        )}

        {npyStatus && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> {npyStatus}
          </span>
        )}
      </div>

      {/* Helpful Instructions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
        {[
          { icon: Hand, text: "Keep hand inside frame" },
          { icon: Sun, text: "Ensure good lighting" },
          { icon: Scan, text: "Keep hand clearly visible" },
          { icon: CheckCircle2, text: "Hold gesture steady" },
        ].map(({ icon: Icon, text }) => (
          <div
            key={text}
            className="flex items-center gap-2 rounded-xl border border-slate-200/70 bg-slate-50 px-2.5 py-2 text-[11px] font-medium text-slate-600"
          >
            <Icon className="h-3.5 w-3.5 text-teal-600 shrink-0" />
            <span className="leading-tight">{text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
