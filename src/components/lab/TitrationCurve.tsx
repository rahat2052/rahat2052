"use client";

/**
 * Titration curve graph (Phase 4 / roadmap item 5): the flask's engine pH
 * sampled after every burette delivery, plotted as volume (mL) vs pH 0–14.
 * Endpoint = the steepest single-step pH jump (deterministic, first max wins).
 */
import type { TitrationPoint } from "@/domain/types";
import { useL } from "@/i18n/I18nProvider";

export interface TitrationEndpoint {
  volumeMl: number;
  phBefore: number;
  phAfter: number;
  slope: number;
}

/** Steepest ΔpH/ΔV step → equivalence estimate (first maximum wins). */
export function titrationEndpoint(points: TitrationPoint[]): TitrationEndpoint | null {
  if (points.length < 2) return null;
  let bestIdx = -1;
  let bestSlope = -Infinity;
  for (let i = 1; i < points.length; i++) {
    const dv = points[i].volumeMl - points[i - 1].volumeMl;
    if (dv <= 0) continue;
    const slope = Math.abs(points[i].ph - points[i - 1].ph) / dv;
    if (slope > bestSlope + 1e-12) {
      bestSlope = slope;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) return null;
  return {
    volumeMl: points[bestIdx].volumeMl,
    phBefore: points[bestIdx - 1].ph,
    phAfter: points[bestIdx].ph,
    slope: bestSlope,
  };
}

const W = 260;
const H = 110;
const PAD = 8;

export function TitrationCurve({ points }: { points: TitrationPoint[] }) {
  const L = useL();
  if (points.length < 2) return null;
  const endpoint = titrationEndpoint(points);
  const maxV = Math.max(...points.map((p) => p.volumeMl), 1);
  const x = (v: number) => PAD + (v / maxV) * (W - 2 * PAD);
  const y = (ph: number) => H - PAD - (Math.max(0, Math.min(14, ph)) / 14) * (H - 2 * PAD);
  const poly = points.map((p) => `${x(p.volumeMl).toFixed(1)},${y(p.ph).toFixed(1)}`).join(" ");

  return (
    <div className="pt-1" data-testid="titration-curve" data-points={points.length}>
      <div className="label mb-1">
        {L("Titration curve (engine pH)", "টাইট্রেশন বক্ররেখা (ইঞ্জিন pH)")}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-[280px] rounded-md border border-border bg-bg/60"
        role="img"
        aria-label={L("Titration curve", "টাইট্রেশন বক্ররেখা")}
      >
        {/* pH guides: 0 / 7 / 14 */}
        {[0, 7, 14].map((ph) => (
          <g key={ph}>
            <line
              x1={PAD}
              y1={y(ph)}
              x2={W - PAD}
              y2={y(ph)}
              stroke={ph === 7 ? "#34d399" : "#334155"}
              strokeWidth={1}
              strokeDasharray={ph === 7 ? "4 3" : undefined}
            />
            <text x={2} y={y(ph) + 3} fontSize={7} fill="#9aabca">
              {ph}
            </text>
          </g>
        ))}
        <polyline points={poly} fill="none" stroke="#38bdf8" strokeWidth={1.6} />
        {points.map((p) => (
          <circle
            key={p.volumeMl}
            cx={x(p.volumeMl)}
            cy={y(p.ph)}
            r={1.8}
            fill="#e2e8f0"
            data-testid="titration-point"
            data-volume-ml={p.volumeMl}
          />
        ))}
        {endpoint && (
          <circle cx={x(endpoint.volumeMl)} cy={y(endpoint.phAfter)} r={4} fill="none" stroke="#fbbf24" strokeWidth={1.5} />
        )}
        <text x={W - PAD} y={H - 1} fontSize={7} fill="#9aabca" textAnchor="end">
          {`${maxV} mL`}
        </text>
      </svg>
      {endpoint && (
        <p
          className="mt-1 text-[11px] font-mono text-amber-300"
          data-testid="titration-endpoint"
          data-endpoint-ml={endpoint.volumeMl}
        >
          {L(
            `Endpoint ≈ ${endpoint.volumeMl} mL (pH ${endpoint.phBefore.toFixed(1)} → ${endpoint.phAfter.toFixed(1)})`,
            `এন্ডপয়েন্ট ≈ ${endpoint.volumeMl} mL (pH ${endpoint.phBefore.toFixed(1)} → ${endpoint.phAfter.toFixed(1)})`,
          )}
        </p>
      )}
    </div>
  );
}
