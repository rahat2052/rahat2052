/**
 * pH scale strip for the selected container — marker position is the
 * engine's pH value (0–14), colours follow the universal indicator scale.
 */
export function PhStrip({ ph }: { ph: number }) {
  const pct = Math.max(0, Math.min(100, (ph / 14) * 100));
  return (
    <div
      className="w-full max-w-[240px]"
      data-testid="ph-strip"
      data-ph={ph}
    >
      <div
        className="relative h-2.5 rounded-full border border-white/10"
        style={{
          background:
            "linear-gradient(90deg, #ef4444 0%, #f97316 22%, #eab308 38%, #22c55e 50%, #14b8a6 62%, #3b82f6 78%, #8b5cf6 100%)",
        }}
        role="img"
        aria-label={`pH scale, value ${ph}`}
      >
        <span
          className="absolute -top-1 w-0.5 bg-white shadow-[0_0_3px_rgba(0,0,0,0.8)]"
          style={{ left: `calc(${pct}% - 1px)`, height: "18px" }}
          data-testid="ph-strip-marker"
        />
      </div>
      <div className="flex justify-between text-[9px] text-text-faint font-mono mt-0.5">
        <span>0</span>
        <span>7</span>
        <span>14</span>
      </div>
    </div>
  );
}
