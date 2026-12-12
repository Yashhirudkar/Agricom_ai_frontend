import { useState } from "react";
import { BarChart3, Code2, LineChart as LineChartIcon, PieChart } from "lucide-react";

export interface ERPChartPayload {
  type: "pie" | "bar" | "line";
  title?: string;
  labels: string[];
  values: number[];
  unit?: string;
  percentages?: number[];
  totals?: number;
  summary?: string;
}

const PALETTE = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#ef4444",
  "#6366f1",
  "#84cc16",
  "#f97316",
];

export function tryParseChartPayload(rawText: string): ERPChartPayload | null {
  try {
    const parsed = JSON.parse(rawText.trim());
    if (!parsed || typeof parsed !== "object") return null;
    const type = parsed.type;
    if (type !== "pie" && type !== "bar" && type !== "line") return null;
    if (!Array.isArray(parsed.labels) || parsed.labels.length === 0) return null;
    const rawValues = Array.isArray(parsed.values)
      ? parsed.values
      : Array.isArray(parsed.datasets) && Array.isArray(parsed.datasets[0]?.data)
        ? parsed.datasets[0].data
        : null;
    if (!rawValues || parsed.labels.length !== rawValues.length) return null;
    const labels = parsed.labels.map((l: unknown) => String(l));
    const values = rawValues.map((v: unknown) => Number(v));
    if (values.some((v: number) => !Number.isFinite(v))) return null;
    return {
      type,
      title: typeof parsed.title === "string" ? parsed.title : "Live ERP Chart",
      labels,
      values,
      unit: typeof parsed.unit === "string" ? parsed.unit : "",
      percentages: Array.isArray(parsed.percentages)
        ? parsed.percentages.map((p: unknown) => Number(p))
        : undefined,
      totals: typeof parsed.totals === "number" ? parsed.totals : undefined,
      summary: typeof parsed.summary === "string" ? parsed.summary : undefined,
    };
  } catch {
    return null;
  }
}

function formatVal(val: number): string {
  return Number.isInteger(val) ? val.toLocaleString() : val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function PieView({ payload }: { payload: ERPChartPayload }) {
  const total = payload.values.reduce((acc, v) => acc + Math.max(0, v), 0);
  let cumulativeAngle = -Math.PI / 2;
  const cx = 100;
  const cy = 100;
  const r = 82;

  const slices = payload.values.map((val, idx) => {
    const safeVal = Math.max(0, val);
    const ratio = total > 0 ? safeVal / total : 0;
    const angle = ratio * Math.PI * 2;
    const startAngle = cumulativeAngle;
    const endAngle = cumulativeAngle + angle;
    cumulativeAngle = endAngle;

    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = angle > Math.PI ? 1 : 0;

    return {
      label: payload.labels[idx],
      val,
      pct: ratio * 100,
      color: PALETTE[idx % PALETTE.length],
      d:
        ratio >= 0.9999
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
          : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`,
    };
  });

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
      <svg viewBox="0 0 200 200" className="h-48 w-48 shrink-0" role="img" aria-label={payload.title}>
        {slices.map((s, i) => (
          <path key={`${s.label}-${i}`} d={s.d} fill={s.color} stroke="hsl(var(--card))" strokeWidth={2}>
            <title>{`${s.label}: ${formatVal(s.val)} (${s.pct.toFixed(1)}%)`}</title>
          </path>
        ))}
      </svg>
      <ul className="grid w-full grid-cols-1 gap-2 text-xs">
        {slices.map((s, i) => (
          <li
            key={`${s.label}-${i}`}
            className="flex items-center justify-between gap-3 rounded-lg bg-[hsl(var(--muted))]/60 px-2.5 py-1.5"
          >
            <span className="flex items-center gap-2 truncate font-medium">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
              <span className="truncate">{s.label}</span>
            </span>
            <span className="shrink-0 font-mono text-[hsl(var(--muted-foreground))]">
              {formatVal(s.val)} {payload.unit} ({s.pct.toFixed(1)}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BarView({ payload }: { payload: ERPChartPayload }) {
  const maxVal = Math.max(...payload.values.map((v) => Math.max(0, v)), 1);
  return (
    <div className="space-y-2.5">
      {payload.labels.map((label, idx) => {
        const val = Math.max(0, payload.values[idx]);
        const widthPct = Math.max(2, (val / maxVal) * 100);
        const color = PALETTE[idx % PALETTE.length];
        return (
          <div key={`${label}-${idx}`} className="space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{label}</span>
              <span className="shrink-0 font-mono text-[hsl(var(--muted-foreground))]">
                {formatVal(payload.values[idx])} {payload.unit}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[hsl(var(--muted))]">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${widthPct}%`, backgroundColor: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LineView({ payload }: { payload: ERPChartPayload }) {
  const w = 520;
  const h = 190;
  const padX = 34;
  const padY = 20;
  const maxVal = Math.max(...payload.values, 1);
  const minVal = Math.min(...payload.values, 0);
  const range = Math.max(maxVal - minVal, 1);
  const count = payload.values.length;

  const coords = payload.values.map((v, idx) => {
    const x =
      count === 1 ? w / 2 : padX + (idx / (count - 1)) * (w - padX * 2);
    const y = h - padY - ((v - minVal) / range) * (h - padY * 2);
    return { x, y, val: v, label: payload.labels[idx] };
  });

  const pointsAttr = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-48 w-full" role="img" aria-label={payload.title}>
        <line
          x1={padX}
          y1={h - padY}
          x2={w - padX}
          y2={h - padY}
          stroke="hsl(var(--border))"
          strokeWidth={1}
        />
        <polyline
          fill="none"
          stroke="#10b981"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={pointsAttr}
        />
        {coords.map((c, idx) => (
          <g key={`${c.label}-${idx}`}>
            <circle cx={c.x} cy={c.y} r={4} fill="#10b981" stroke="hsl(var(--card))" strokeWidth={1.5}>
              <title>{`${c.label}: ${formatVal(c.val)} ${payload.unit || ""}`}</title>
            </circle>
            <text
              x={c.x}
              y={h - 4}
              textAnchor="middle"
              fontSize="10"
              fill="currentColor"
              opacity={0.7}
            >
              {c.label.slice(0, 6)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ChartBlock({
  payload,
  rawJson,
}: {
  payload: ERPChartPayload;
  rawJson: string;
}) {
  const [showRaw, setShowRaw] = useState(false);
  const Icon =
    payload.type === "pie" ? PieChart : payload.type === "line" ? LineChartIcon : BarChart3;

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm">
      <div className="flex items-center justify-between border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/50 px-3.5 py-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Icon className="h-4 w-4 text-emerald-500" />
          <span>{payload.title || "Live ERP Visualization"}</span>
        </div>
        <button
          type="button"
          onClick={() => setShowRaw((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] cursor-pointer"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>{showRaw ? "Chart" : "JSON"}</span>
        </button>
      </div>
      <div className="p-4">
        {showRaw ? (
          <pre className="overflow-x-auto text-xs font-mono leading-relaxed">{rawJson}</pre>
        ) : payload.type === "pie" ? (
          <PieView payload={payload} />
        ) : payload.type === "line" ? (
          <LineView payload={payload} />
        ) : (
          <BarView payload={payload} />
        )}
      </div>
    </div>
  );
}
