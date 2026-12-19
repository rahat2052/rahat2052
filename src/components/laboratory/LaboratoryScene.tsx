"use client";

/**
 * Laboratory bench — 2D SVG scene driven entirely by simulation output.
 * Glassware, liquid levels, colors, bubbles, precipitate, and thermometer
 * readings are all derived from bench contents / engine results.
 *
 * Chosen over a full 3D scene as the default: it works everywhere
 * (including low-end Android and no-WebGL environments), is fully
 * accessible (SVG with labels), and keeps the bundle light. A 3D
 * molecular view is available in the Molecules tab.
 */

import type { TranslationKey } from "@/i18n/I18nProvider";

export interface BenchVisualSubstance {
  compoundId: string;
  formula: string;
  /** Solution/solid color hint. */
  color: string;
  phase: "solid" | "aqueous" | "liquid" | "gas";
  /** Approximate volume in mL (0 for solids). */
  volumeMl: number;
  /** Solid pieces rendered at the bottom. */
  solidMassG?: number;
}

export interface BenchVisualEquipment {
  instanceId: string;
  equipmentId: string;
  label: string;
  capacityMl: number | null;
  contents: BenchVisualSubstance[];
  selected: boolean;
  /** Temperature reading if a thermometer is associated (null = no reading). */
  temperatureC?: number;
  /** Whether gas bubbles should render (engine says gas evolved). */
  bubbling?: boolean;
  /** Whether a white precipitate should render. */
  precipitate?: boolean;
}

const GLASS = "#7dd3fc";
const GLASS_DIM = "rgba(125, 211, 252, 0.35)";

function liquidColor(contents: BenchVisualSubstance[]): string {
  const aqueous = contents.filter((c) => c.phase === "aqueous" || c.phase === "liquid");
  if (aqueous.length === 0) return "transparent";
  // Compound-specific tint (curated, not guessed from data we don't have)
  const tinted = aqueous.find((c) => c.color && c.color !== "colorless");
  if (tinted) return tinted.color;
  return "rgba(148, 197, 233, 0.45)";
}

function totalVolumeMl(contents: BenchVisualSubstance[]): number {
  return contents.reduce((acc, c) => acc + (c.phase === "solid" ? 0 : c.volumeMl), 0);
}

/* ----------------------- individual vessels ----------------------- */

function Beaker({
  eq,
  onSelect,
}: {
  eq: BenchVisualEquipment;
  onSelect: (id: string) => void;
}) {
  const capacity = eq.capacityMl ?? 250;
  const fill = Math.min(1, totalVolumeMl(eq.contents) / capacity);
  const innerH = 120;
  const liquidH = innerH * fill;
  const color = liquidColor(eq.contents);

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${eq.label}, ${Math.round(totalVolumeMl(eq.contents))} of ${capacity} mL${eq.selected ? ", selected" : ""}`}
      onClick={() => onSelect(eq.instanceId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(eq.instanceId);
        }
      }}
      style={{ cursor: "pointer" }}
    >
      {/* glass body */}
      <rect
        x={10}
        y={10}
        width={100}
        height={130}
        rx={6}
        fill="rgba(125, 211, 252, 0.06)"
        stroke={eq.selected ? "#22d3ee" : GLASS}
        strokeWidth={eq.selected ? 3 : 2}
      />
      {/* spout */}
      <path d="M104 14 q12 2 14 10" fill="none" stroke={eq.selected ? "#22d3ee" : GLASS} strokeWidth={2} />
      {/* liquid */}
      {fill > 0 && (
        <rect
          x={12}
          y={12 + (innerH - liquidH)}
          width={96}
          height={liquidH}
          fill={color}
          rx={4}
          className="transition-all duration-500"
        />
      )}
      {/* meniscus line */}
      {fill > 0 && (
        <line
          x1={12}
          y1={12 + (innerH - liquidH)}
          x2={108}
          y2={12 + (innerH - liquidH)}
          stroke="rgba(255,255,255,0.35)"
          strokeWidth={1}
        />
      )}
      {/* graduations */}
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          x1={16}
          y1={12 + innerH * (1 - f)}
          x2={30}
          y2={12 + innerH * (1 - f)}
          stroke={GLASS_DIM}
          strokeWidth={1}
        />
      ))}
      {/* solids */}
      {eq.contents
        .filter((c) => c.phase === "solid")
        .map((c, i) => (
          <g key={i} className="animate-precipitate">
            {[0, 1, 2].map((j) => (
              <circle
                key={j}
                cx={30 + j * 20 + i * 7}
                cy={134}
                r={4}
                fill={c.color && c.color !== "colorless" ? c.color : "#cbd5e1"}
              />
            ))}
          </g>
        ))}
      {/* precipitate cloud */}
      {eq.precipitate && (
        <g className="animate-precipitate" aria-hidden>
          {[0, 1, 2, 3, 4].map((j) => (
            <circle key={j} cx={24 + j * 17} cy={126 + (j % 2) * 5} r={3} fill="#f1f5f9" opacity={0.9} />
          ))}
        </g>
      )}
      {/* bubbles */}
      {eq.bubbling && (
        <g aria-hidden>
          {[0, 1, 2, 3].map((j) => (
            <circle
              key={j}
              cx={30 + j * 18}
              cy={120}
              r={3 + (j % 2)}
              fill="rgba(255,255,255,0.7)"
              className="animate-bubble"
              style={{ animationDelay: `${j * 0.35}s` }}
            />
          ))}
        </g>
      )}
      {/* label */}
      <text x={60} y={158} textAnchor="middle" fontSize={11} fill="#9aabca">
        {eq.label}
      </text>
      <text x={60} y={172} textAnchor="middle" fontSize={10} fill="#6b7c9c">
        {Math.round(totalVolumeMl(eq.contents))}/{capacity} mL
      </text>
    </g>
  );
}

function TestTube({
  eq,
  onSelect,
}: {
  eq: BenchVisualEquipment;
  onSelect: (id: string) => void;
}) {
  const capacity = eq.capacityMl ?? 20;
  const fill = Math.min(1, totalVolumeMl(eq.contents) / capacity);
  const color = liquidColor(eq.contents);
  const innerH = 110;
  const liquidH = innerH * fill;

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${eq.label}, ${Math.round(totalVolumeMl(eq.contents))} of ${capacity} mL${eq.selected ? ", selected" : ""}`}
      onClick={() => onSelect(eq.instanceId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(eq.instanceId);
        }
      }}
      style={{ cursor: "pointer" }}
    >
      <rect
        x={30}
        y={10}
        width={44}
        height={130}
        rx={20}
        fill="rgba(125, 211, 252, 0.06)"
        stroke={eq.selected ? "#22d3ee" : GLASS}
        strokeWidth={eq.selected ? 3 : 2}
      />
      {fill > 0 && (
        <path
          d={`M32 ${138 - liquidH} h40 v${liquidH - 14} a20 20 0 0 1 -40 0 z`}
          fill={color}
          className="transition-all duration-500"
        />
      )}
      {eq.contents
        .filter((c) => c.phase === "solid")
        .map((c, i) => (
          <circle key={i} cx={52} cy={132} r={4} fill={c.color && c.color !== "colorless" ? c.color : "#cbd5e1"} />
        ))}
      {eq.precipitate && (
        <g className="animate-precipitate" aria-hidden>
          {[0, 1, 2].map((j) => (
            <circle key={j} cx={44 + j * 8} cy={128} r={2.5} fill="#f1f5f9" />
          ))}
        </g>
      )}
      {eq.bubbling && (
        <g aria-hidden>
          {[0, 1, 2].map((j) => (
            <circle
              key={j}
              cx={44 + j * 8}
              cy={120}
              r={2.5}
              fill="rgba(255,255,255,0.75)"
              className="animate-bubble"
              style={{ animationDelay: `${j * 0.4}s` }}
            />
          ))}
        </g>
      )}
      <text x={52} y={158} textAnchor="middle" fontSize={11} fill="#9aabca">
        Test tube
      </text>
      <text x={52} y={172} textAnchor="middle" fontSize={10} fill="#6b7c9c">
        {Math.round(totalVolumeMl(eq.contents))}/{capacity} mL
      </text>
    </g>
  );
}

function ConicalFlask({
  eq,
  onSelect,
}: {
  eq: BenchVisualEquipment;
  onSelect: (id: string) => void;
}) {
  const capacity = eq.capacityMl ?? 250;
  const fill = Math.min(1, totalVolumeMl(eq.contents) / capacity);
  const color = liquidColor(eq.contents);

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${eq.label}, ${Math.round(totalVolumeMl(eq.contents))} of ${capacity} mL${eq.selected ? ", selected" : ""}`}
      onClick={() => onSelect(eq.instanceId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(eq.instanceId);
        }
      }}
      style={{ cursor: "pointer" }}
    >
      {/* neck + body */}
      <path
        d="M48 10 h28 v34 l28 78 a8 8 0 0 1 -7 11 H27 a8 8 0 0 1 -7 -11 l28 -78 z"
        fill="rgba(125, 211, 252, 0.06)"
        stroke={eq.selected ? "#22d3ee" : GLASS}
        strokeWidth={eq.selected ? 3 : 2}
      />
      {fill > 0 && (
        <path
          d={`M${56 - fill * 20} ${132 - fill * 40} h${48 + fill * 40} l${(1 - fill) * 8} ${fill * 34} H${48 - fill * 8} z`}
          fill={color}
          className="transition-all duration-500"
          clipPath="none"
        />
      )}
      {/* simpler liquid: ellipse bottom region */}
      {fill > 0 && (
        <ellipse cx={62} cy={126} rx={30 * (0.6 + 0.4 * fill)} ry={8} fill={color} opacity={0.85} />
      )}
      {eq.contents
        .filter((c) => c.phase === "solid")
        .map((c, i) => (
          <circle key={i} cx={62} cy={130} r={4} fill={c.color && c.color !== "colorless" ? c.color : "#cbd5e1"} />
        ))}
      {eq.precipitate && (
        <g className="animate-precipitate" aria-hidden>
          {[0, 1, 2, 3].map((j) => (
            <circle key={j} cx={46 + j * 10} cy={128} r={3} fill="#f1f5f9" />
          ))}
        </g>
      )}
      {eq.bubbling && (
        <g aria-hidden>
          {[0, 1, 2].map((j) => (
            <circle
              key={j}
              cx={50 + j * 12}
              cy={118}
              r={3}
              fill="rgba(255,255,255,0.75)"
              className="animate-bubble"
              style={{ animationDelay: `${j * 0.35}s` }}
            />
          ))}
        </g>
      )}
      <text x={62} y={158} textAnchor="middle" fontSize={11} fill="#9aabca">
        Conical flask
      </text>
      <text x={62} y={172} textAnchor="middle" fontSize={10} fill="#6b7c9c">
        {Math.round(totalVolumeMl(eq.contents))}/{capacity} mL
      </text>
    </g>
  );
}

function MeasuringCylinder({
  eq,
  onSelect,
}: {
  eq: BenchVisualEquipment;
  onSelect: (id: string) => void;
}) {
  const capacity = eq.capacityMl ?? 100;
  const fill = Math.min(1, totalVolumeMl(eq.contents) / capacity);
  const color = liquidColor(eq.contents);
  const innerH = 120;
  const liquidH = innerH * fill;

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${eq.label}, ${Math.round(totalVolumeMl(eq.contents))} of ${capacity} mL${eq.selected ? ", selected" : ""}`}
      onClick={() => onSelect(eq.instanceId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(eq.instanceId);
        }
      }}
      style={{ cursor: "pointer" }}
    >
      <rect
        x={35}
        y={8}
        width={40}
        height={132}
        rx={4}
        fill="rgba(125, 211, 252, 0.06)"
        stroke={eq.selected ? "#22d3ee" : GLASS}
        strokeWidth={eq.selected ? 3 : 2}
      />
      {fill > 0 && (
        <rect x={37} y={12 + (innerH - liquidH)} width={36} height={liquidH} fill={color} className="transition-all duration-500" />
      )}
      {Array.from({ length: 5 }, (_, i) => (
        <g key={i}>
          <line
            x1={39}
            y1={12 + innerH * ((i + 1) / 6)}
            x2={51}
            y2={12 + innerH * ((i + 1) / 6)}
            stroke={GLASS_DIM}
            strokeWidth={1}
          />
          <text x={54} y={12 + innerH * ((i + 1) / 6) + 3} fontSize={7} fill="#6b7c9c">
            {Math.round((capacity * (i + 1)) / 6)}
          </text>
        </g>
      ))}
      {/* base */}
      <rect x={27} y={140} width={56} height={6} rx={2} fill={GLASS_DIM} />
      <text x={55} y={162} textAnchor="middle" fontSize={11} fill="#9aabca">
        Cylinder
      </text>
      <text x={55} y={176} textAnchor="middle" fontSize={10} fill="#6b7c9c">
        {Math.round(totalVolumeMl(eq.contents))}/{capacity} mL
      </text>
    </g>
  );
}

function Thermometer({ eq }: { eq: BenchVisualEquipment }) {
  const t = eq.temperatureC ?? 25;
  const pct = Math.max(0, Math.min(1, (t - 0) / 110));
  return (
    <g aria-label={`Thermometer reading ${t.toFixed(1)} degrees Celsius`}>
      <rect x={40} y={20} width={12} height={100} rx={6} fill="rgba(125,211,252,0.08)" stroke={GLASS} strokeWidth={1.5} />
      <rect x={42} y={20 + 96 * (1 - pct)} width={8} height={96 * pct} rx={4} fill="#f87171" className="transition-all duration-500" />
      <circle cx={46} cy={128} r={9} fill="#f87171" />
      <text x={62} y={70} fontSize={11} fill="#e6edf7" fontWeight="600">
        {t.toFixed(1)} °C
      </text>
      <text x={46} y={152} textAnchor="middle" fontSize={10} fill="#9aabca">
        Thermometer
      </text>
    </g>
  );
}

function SimpleTool({ eq }: { eq: BenchVisualEquipment }) {
  return (
    <g aria-label={eq.label}>
      {eq.equipmentId === "stirring-rod" && (
        <>
          <line x1={30} y1={130} x2={90} y2={30} stroke={GLASS} strokeWidth={4} strokeLinecap="round" />
          <text x={60} y={152} textAnchor="middle" fontSize={11} fill="#9aabca">
            Stirring rod
          </text>
        </>
      )}
      {eq.equipmentId === "balance" && (
        <>
          <rect x={25} y={90} width={70} height={40} rx={5} fill="rgba(125,211,252,0.08)" stroke={GLASS} strokeWidth={1.5} />
          <rect x={38} y={40} width={44} height={8} rx={2} fill={GLASS_DIM} />
          <line x1={60} y1={48} x2={60} y2={90} stroke={GLASS} strokeWidth={2} />
          <rect x={35} y={100} width={50} height={16} rx={3} fill="#0e1626" />
          <text x={60} y={112} textAnchor="middle" fontSize={10} fill="#34d399" fontFamily="monospace">
            0.00 g
          </text>
          <text x={60} y={152} textAnchor="middle" fontSize={11} fill="#9aabca">
            Balance
          </text>
        </>
      )}
      {eq.equipmentId === "funnel" && (
        <>
          <path d="M35 40 h50 l-18 40 v40 h-14 V80 z" fill="rgba(125,211,252,0.08)" stroke={GLASS} strokeWidth={1.5} />
          <text x={60} y={140} textAnchor="middle" fontSize={11} fill="#9aabca">
            Funnel
          </text>
        </>
      )}
      {eq.equipmentId === "dropper" && (
        <>
          <rect x={52} y={30} width={14} height={70} rx={7} fill="rgba(125,211,252,0.1)" stroke={GLASS} strokeWidth={1.5} />
          <ellipse cx={59} cy={104} rx={5} ry={8} fill={GLASS_DIM} />
          <text x={59} y={132} textAnchor="middle" fontSize={11} fill="#9aabca">
            Dropper
          </text>
        </>
      )}
    </g>
  );
}

/* ----------------------- scene ----------------------- */

export function LaboratoryScene({
  equipment,
  onSelect,
  text,
}: {
  equipment: BenchVisualEquipment[];
  onSelect: (instanceId: string) => void;
  text: (key: TranslationKey) => string;
}) {
  if (equipment.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center text-text-muted gap-2 p-6">
        <p className="font-medium">{text("lab.empty")}</p>
        <p className="text-sm text-text-faint">{text("lab.emptyHint")}</p>
      </div>
    );
  }

  const cols = Math.min(equipment.length, 4);
  const cellW = 140;
  const width = Math.max(cols, 1) * cellW;
  const rows = Math.ceil(equipment.length / 4);
  const height = rows * 210 + 30;

  return (
    <div className="w-full overflow-x-auto" role="group" aria-label={text("lab.bench")}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className="mx-auto block"
        style={{ maxWidth: "100%", height: "auto" }}
      >
        {/* bench surface */}
        <rect x={0} y={height - 26} width={width} height={22} rx={4} fill="#1a2438" stroke="#26324b" />
        {equipment.map((eq, i) => {
          const col = i % 4;
          const row = Math.floor(i / 4);
          const x = col * cellW + (cellW - 120) / 2;
          const y = row * 210 + 10;
          return (
            <g key={eq.instanceId} transform={`translate(${x}, ${y})`}>
              {eq.equipmentId === "beaker" && <Beaker eq={eq} onSelect={onSelect} />}
              {eq.equipmentId === "test-tube" && <TestTube eq={eq} onSelect={onSelect} />}
              {eq.equipmentId === "conical-flask" && <ConicalFlask eq={eq} onSelect={onSelect} />}
              {eq.equipmentId === "measuring-cylinder" && (
                <MeasuringCylinder eq={eq} onSelect={onSelect} />
              )}
              {eq.equipmentId === "thermometer" && <Thermometer eq={eq} />}
              {!["beaker", "test-tube", "conical-flask", "measuring-cylinder", "thermometer"].includes(
                eq.equipmentId,
              ) && <SimpleTool eq={eq} />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
