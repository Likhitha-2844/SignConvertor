import React from "react";

export function LineHistoryChart({ data = [], xKey = "epoch", series = [], height = 220, yDomain }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
        No epoch history recorded yet.
      </div>
    );
  }

  const width = 560;
  const pad = { top: 20, right: 20, bottom: 32, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = series.flatMap((s) => data.map((d) => Number(d[s.key] ?? 0)));
  const minY = yDomain ? yDomain[0] : Math.min(0, ...allVals);
  const maxY = yDomain ? yDomain[1] : Math.max(...allVals, 1e-3);
  const rangeY = Math.max(maxY - minY, 1e-4);

  const getX = (i) => pad.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const getY = (v) => pad.top + plotH - ((v - minY) / rangeY) * plotH;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * rangeY);

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[340px]">
        {ticks.map((t, idx) => (
          <g key={idx}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={getY(t)}
              y2={getY(t)}
              stroke="#e2e8f0"
              strokeDasharray={idx === 0 ? "" : "3 3"}
            />
            <text
              x={pad.left - 8}
              y={getY(t) + 4}
              textAnchor="end"
              className="fill-slate-400 text-[10px] font-mono"
            >
              {t.toFixed(2)}
            </text>
          </g>
        ))}

        {series.map((s) => {
          const pts = data.map((d, i) => `${getX(i)},${getY(Number(d[s.key] ?? 0))}`).join(" ");
          return (
            <polyline
              key={s.key}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={pts}
            />
          );
        })}

        <text
          x={pad.left + plotW / 2}
          y={height - 6}
          textAnchor="middle"
          className="fill-slate-500 text-[10px] font-semibold"
        >
          Epoch ({data[0][xKey]} – {data[data.length - 1][xKey]})
        </text>
      </svg>
      <div className="mt-2 flex flex-wrap justify-center gap-4">
        {series.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConfusionMatrixHeatmap({ matrix = [], labels = [] }) {
  if (!matrix || matrix.length === 0 || !labels.length) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
        No confusion matrix available yet.
      </div>
    );
  }
  const maxVal = Math.max(1, ...matrix.flat());

  return (
    <div className="overflow-x-auto pb-2">
      <div className="inline-block min-w-max">
        <div className="flex items-center mb-1">
          <div className="w-14 shrink-0" />
          {labels.map((l) => (
            <div
              key={l}
              className="w-7 text-center text-[10px] font-bold text-slate-600 truncate"
              title={`Predicted: ${l}`}
            >
              {l.slice(0, 3)}
            </div>
          ))}
        </div>
        {matrix.map((row, rIdx) => (
          <div key={labels[rIdx] || rIdx} className="flex items-center">
            <div
              className="w-14 pr-2 text-right text-[10px] font-bold text-slate-600 truncate shrink-0"
              title={`True: ${labels[rIdx]}`}
            >
              {labels[rIdx]}
            </div>
            {row.map((val, cIdx) => {
              const intensity = val / maxVal;
              const isDiag = rIdx === cIdx;
              const bg =
                val === 0
                  ? "#f8fafc"
                  : isDiag
                  ? `rgba(13, 148, 136, ${0.25 + intensity * 0.75})`
                  : `rgba(225, 29, 72, ${0.2 + intensity * 0.75})`;
              const textColor = intensity > 0.55 ? "#ffffff" : "#1e293b";
              return (
                <div
                  key={cIdx}
                  title={`True: ${labels[rIdx]} | Pred: ${labels[cIdx]} | Count: ${val}`}
                  className="w-7 h-7 flex items-center justify-center text-[10px] font-mono font-semibold border border-white rounded-[4px]"
                  style={{ backgroundColor: bg, color: textColor }}
                >
                  {val > 0 ? val : ""}
                </div>
              );
            })}
          </div>
        ))}
        <p className="mt-2 text-[11px] text-slate-500">
          Rows = Actual label · Columns = Predicted label · Teal = Correct · Rose = Misclassified
        </p>
      </div>
    </div>
  );
}
