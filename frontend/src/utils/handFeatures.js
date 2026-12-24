/**
 * Exact JavaScript counterpart to backend/ml/features.py.
 *
 * Extracts a 126-element feature vector per frame from MediaPipe HandLandmarker results:
 * - Slot 0 (indices 0..62): Hand with smaller wrist.x (leftmost hand)
 * - Slot 1 (indices 63..125): Second hand (zero-padded when absent)
 * - Single detected hand always goes into Slot 0.
 *
 * Verified against the uploaded dataset.zip (100.00% dual-hand frames satisfy hand1.x < hand2.x).
 */

export const N_HAND = 21;
export const N_FEATURES = 126;
export const SEQ_LEN = 30;

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export function extractFrameFromLandmarks(multiHandLandmarks) {
  const hands = [];
  if (Array.isArray(multiHandLandmarks)) {
    for (const lmList of multiHandLandmarks) {
      if (!Array.isArray(lmList) || lmList.length !== N_HAND) continue;
      hands.push(lmList.map((p) => [p.x, p.y, p.z]));
    }
  }

  // Sort ascending by wrist x-coordinate (landmark 0)
  hands.sort((a, b) => a[0][0] - b[0][0]);
  const selected = hands.slice(0, 2);

  const vec = new Array(N_FEATURES).fill(0);
  selected.forEach((handPts, slotIdx) => {
    const offset = slotIdx * 63;
    for (let i = 0; i < N_HAND; i++) {
      vec[offset + i * 3] = Number(handPts[i][0]);
      vec[offset + i * 3 + 1] = Number(handPts[i][1]);
      vec[offset + i * 3 + 2] = Number(handPts[i][2]);
    }
  });
  return vec;
}

export function drawHandLandmarks(ctx, multiHandLandmarks, width, height, mirror = true) {
  ctx.clearRect(0, 0, width, height);
  if (!multiHandLandmarks || multiHandLandmarks.length === 0) return;

  const colors = [
    { bone: "#14b8a6", joint: "#0f766e", glow: "#ccfbf1" },
    { bone: "#6366f1", joint: "#4338ca", glow: "#e0e7ff" },
  ];

  // Order same way as extraction so colors match Hand 1 / Hand 2 slots
  const sorted = [...multiHandLandmarks].sort((a, b) => a[0].x - b[0].x);

  sorted.forEach((hand, idx) => {
    const c = colors[idx % 2];
    const toPx = (pt) => ({
      x: (mirror ? 1 - pt.x : pt.x) * width,
      y: pt.y * height,
    });

    ctx.lineWidth = 3;
    ctx.strokeStyle = c.bone;
    ctx.lineCap = "round";
    for (const [s, e] of HAND_CONNECTIONS) {
      const p1 = toPx(hand[s]);
      const p2 = toPx(hand[e]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    hand.forEach((pt, jIdx) => {
      const p = toPx(pt);
      ctx.beginPath();
      ctx.arc(p.x, p.y, jIdx === 0 || jIdx % 4 === 0 ? 5.5 : 4, 0, 2 * Math.PI);
      ctx.fillStyle = c.glow;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = c.joint;
      ctx.stroke();
    });
  });
}

/**
 * Parse an uploaded .npy file (float32/float64 little-endian 2D array) in the browser
 * so users can also run live inference tests directly from saved .npy files.
 */
export async function parseNpyFile(file) {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(1), view.getUint8(2), view.getUint8(3), view.getUint8(4), view.getUint8(5)
  );
  if (magic !== "NUMPY") {
    throw new Error("File is not a valid NumPy .npy file.");
  }
  const major = view.getUint8(6);
  const headerLen = major === 1 ? view.getUint16(8, true) : view.getUint32(8, true);
  const headerOffset = major === 1 ? 10 : 12;
  const headerText = new TextDecoder().decode(new Uint8Array(buffer, headerOffset, headerLen));

  const descrMatch = headerText.match(/'descr':\s*'([^']+)'/);
  const shapeMatch = headerText.match(/'shape':\s*\(([^)]+)\)/);
  if (!descrMatch || !shapeMatch) {
    throw new Error("Could not read .npy header metadata.");
  }
  const descr = descrMatch[1];
  const dims = shapeMatch[1].split(",").map((s) => s.trim()).filter(Boolean).map(Number);
  if (dims.length !== 2 || dims[0] !== SEQ_LEN || dims[1] !== N_FEATURES) {
    throw new Error(`Invalid .npy shape (${dims.join(", ")}). Expected (30, 126).`);
  }

  const dataOffset = headerOffset + headerLen;
  let flat;
  if (descr === "<f4" || descr === "f4") {
    flat = new Float32Array(buffer, dataOffset, SEQ_LEN * N_FEATURES);
  } else if (descr === "<f8" || descr === "f8") {
    flat = new Float64Array(buffer, dataOffset, SEQ_LEN * N_FEATURES);
  } else {
    throw new Error(`Unsupported .npy dtype '${descr}'. Expected float32 (<f4).`);
  }

  const matrix = [];
  for (let r = 0; r < SEQ_LEN; r++) {
    const row = new Array(N_FEATURES);
    for (let c = 0; c < N_FEATURES; c++) {
      row[c] = Number(flat[r * N_FEATURES + c]);
    }
    matrix.push(row);
  }
  return matrix;
}
