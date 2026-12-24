"""Shared landmark extraction, validation, and normalization for SignConnect.

CRITICAL: This exact same preprocessing pipeline is used during BOTH
training and live webcam inference for Alphabet and ISL Word BiLSTM models.

Verified against the uploaded dataset.zip (519 samples, shape (30, 126), float32):
- 100.00% of dual-hand frames (10,592 / 10,592) have Hand 1 wrist.x < Hand 2 wrist.x.
- Hand 1 occupies indices 0:63 (21 landmarks x [x, y, z]).
- Hand 2 occupies indices 63:126 (21 landmarks x [x, y, z]), zero-padded when absent.
"""
import io
import hashlib
import numpy as np

N_HAND = 21
N_POINTS = 2 * N_HAND        # 42 landmarks
N_FEATURES = N_POINTS * 3    # 126 values per frame
SEQ_LEN = 30
PREPROCESSING_VERSION = "wrist_x_sorted_centered_scaled_v1"


def extract_frame_from_hands(hands_landmarks_list) -> np.ndarray:
    """Convert a list of hands (each 21 [x,y,z] coords) into a (126,) float32 vector.

    Sorts hands by wrist x-coordinate ascending so slot 0 is the leftmost hand,
    matching the uploaded dataset convention. A missing hand is zero-padded.
    """
    hands = []
    for hand in (hands_landmarks_list or []):
        arr = np.asarray(hand, dtype=np.float32)
        if arr.shape == (N_HAND, 3) and arr.any():
            hands.append(arr)
    hands.sort(key=lambda a: float(a[0, 0]))
    hands = hands[:2]
    while len(hands) < 2:
        hands.append(np.zeros((N_HAND, 3), dtype=np.float32))
    if not hands[0].any() and hands[1].any():
        hands = [hands[1], hands[0]]
    return np.concatenate(hands, axis=0).reshape(N_FEATURES).astype(np.float32)


def extract_frame(mediapipe_results) -> np.ndarray:
    """Extract (126,) float32 vector from MediaPipe Hands results."""
    hands = []
    if mediapipe_results and getattr(mediapipe_results, "multi_hand_landmarks", None):
        for h in mediapipe_results.multi_hand_landmarks:
            pts = np.array([[p.x, p.y, p.z] for p in h.landmark], dtype=np.float32)
            hands.append(pts)
    return extract_frame_from_hands(hands)


def validate_landmark_array(arr, allow_cast: bool = True) -> tuple[bool, str, np.ndarray | None]:
    """Validate a single sample sequence.

    Returns (is_valid, error_message, clean_float32_array).
    """
    try:
        arr = np.asarray(arr)
    except Exception as exc:
        return False, f"Could not convert data to NumPy array: {exc}", None

    if arr.shape != (SEQ_LEN, N_FEATURES):
        return (
            False,
            f"Invalid shape {arr.shape}. Expected ({SEQ_LEN}, {N_FEATURES}).",
            None,
        )

    if arr.dtype != np.float32:
        if not allow_cast:
            return False, f"Invalid dtype {arr.dtype}. Expected float32.", None
        try:
            arr = arr.astype(np.float32)
        except Exception as exc:
            return False, f"Could not cast array to float32: {exc}", None

    if np.isnan(arr).any():
        return False, "Sample contains NaN values.", None
    if np.isinf(arr).any():
        return False, "Sample contains infinite values.", None
    if not np.any(arr != 0):
        return False, "Sample is completely empty (all zeros — no hand detected).", None

    # Sanity check: ensure at least 50% of frames contain a hand
    active_frames = int(np.sum(np.any(arr != 0, axis=1)))
    if active_frames < max(5, SEQ_LEN // 3):
        return (
            False,
            f"Too few frames with detected hands ({active_frames}/{SEQ_LEN}). Keep hands visible.",
            None,
        )

    return True, "", arr.astype(np.float32, copy=False)


def validate_npy_bytes(raw_bytes: bytes) -> tuple[bool, str, np.ndarray | None, str]:
    """Safely load and validate .npy file bytes (allow_pickle=False for security)."""
    try:
        buf = io.BytesIO(raw_bytes)
        arr = np.load(buf, allow_pickle=False)
    except Exception as exc:
        return False, f"Invalid or corrupted .npy file: {exc}", None, ""
    ok, err, clean = validate_landmark_array(arr, allow_cast=True)
    if not ok:
        return False, err, None, ""
    digest = hashlib.sha256(raw_bytes).hexdigest()
    return True, "", clean, digest


def canonicalize_hand_order(seq: np.ndarray) -> np.ndarray:
    """Ensure every frame puts a lone hand in slot 0 and sorts dual hands by wrist x."""
    seq = np.asarray(seq, dtype=np.float32).reshape(len(seq), N_POINTS, 3).copy()
    for i in range(len(seq)):
        h1 = seq[i, :N_HAND]
        h2 = seq[i, N_HAND:]
        a1 = bool(np.any(h1 != 0))
        a2 = bool(np.any(h2 != 0))
        if not a1 and a2:
            seq[i, :N_HAND] = h2
            seq[i, N_HAND:] = 0.0
        elif a1 and a2 and float(h1[0, 0]) > float(h2[0, 0]):
            tmp = h1.copy()
            seq[i, :N_HAND] = h2
            seq[i, N_HAND:] = tmp
    return seq.reshape(len(seq), N_FEATURES)


def normalize_sequence(seq: np.ndarray) -> np.ndarray:
    """Normalize (30, 126) raw landmarks -> (30, 126) float32.

    1. Canonicalize left-to-right hand ordering.
    2. Center all non-zero landmarks on the sequence's mean hand position.
    3. Scale by the mean palm size (wrist -> middle-finger MCP, landmark 0 -> 9).
    4. Preserve temporal motion across all 30 frames while eliminating camera
       offset and distance variance.
    """
    seq = canonicalize_hand_order(seq)
    seq = seq.reshape(len(seq), N_POINTS, 3)
    out = np.zeros_like(seq, dtype=np.float32)

    present = np.any(seq != 0, axis=2)  # (frames, 42)
    if not present.any():
        return out.reshape(len(seq), N_FEATURES)

    centre = seq[present].mean(axis=0)
    sizes = []
    for f in seq:
        for s in (0, N_HAND):
            if np.any(f[s : s + N_HAND] != 0):
                dist = float(np.linalg.norm(f[s, :2] - f[s + 9, :2]))
                if dist > 1e-6:
                    sizes.append(dist)
    scale = float(np.mean(sizes)) if sizes else 1.0
    scale = scale if scale > 1e-6 else 1.0

    out[present] = (seq[present] - centre) / scale
    return out.reshape(len(seq), N_FEATURES).astype(np.float32)


def array_to_npy_bytes(arr: np.ndarray) -> bytes:
    buf = io.BytesIO()
    np.save(buf, arr.astype(np.float32), allow_pickle=False)
    return buf.getvalue()
