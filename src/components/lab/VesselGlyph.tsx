"use client";

/**
 * 2D SVG glyphs for all workbench equipment (15 items).
 * Every visual is derived from real state: liquid level, contents color,
 * precipitate layer, gas bubbles, temperature reading.
 */
import { useId, type ReactNode } from "react";
import { bubbleCount, precipitateHeightPx } from "./visuals";

const GLASS = "#7dd3fc";
const GLASS_DIM = "rgba(125, 211, 252, 0.35)";
const SELECT = "#22d3ee";
const LIQUID_DEFAULT = "rgba(148, 197, 233, 0.45)";
const SCALE = "rgba(203, 213, 225, 0.75)";

export interface VesselGlyphProps {
  equipmentId: string;
  capacityMl: number | null;
  volumeMl: number;
  /** Liquid color (hex or rgba). */
  color?: string;
  /** Solid mass at the bottom (g) — renders pieces. */
  solidG?: number;
  selected?: boolean;
  /** Container temperature reading (°C). */
  temperatureC?: number;
  /** Engine gas moles (observation params) — drives bubble count/rate. */
  gasMoles?: number;
  /** Precipitate color from an engine result. */
  precipitateColor?: string | null;
  /** Engine precipitate grams — drives the layer height. */
  precipitateG?: number;
  /** Engine computed a temperature rise (exothermic ΔH). */
  exothermic?: boolean;
  /** Equipment label (aria). */
  label: string;
  /** Engine pH strip color (Phase-6): null when engine didn't compute pH. */
  phStripColor?: string | null;
  /** Engine reaction glow intensity 0..1 (Phase-6). */
  reactionGlow?: number;
}

function Badge({ temp }: { temp?: number }) {
  if (temp === undefined) return null;
  return (
    <g aria-hidden="true">
      <rect x={86} y={-4} width={34} height={16} rx={4} fill="#0e1626" stroke="#334155" />
      <text
        x={103}
        y={7}
        fontSize={9}
        fill="#fbbf24"
        textAnchor="middle"
        fontFamily="monospace"
        data-testid="vessel-temp"
      >
        {Math.round(temp * 10) / 10}°C
      </text>
    </g>
  );
}

function Bubbles({ moles }: { moles: number }) {
  const count = bubbleCount(moles);
  if (count === 0) return null;
  // Rate ∝ moles: more gas → faster bubbles (1.0 s at ≥ 0.02 mol, 2.0 s at 0).
  const intensity = Math.min(1, moles / 0.02);
  const duration = 2 - intensity;
  return (
    <g
      aria-hidden="true"
      data-testid="vessel-bubbles"
      data-bubble-count={count}
      data-gas-moles={moles}
    >
      {Array.from({ length: count }, (_, i) => (
        <circle
          key={i}
          cx={20 + ((i * 19) % 74)}
          cy={94 - (i % 3) * 7}
          r={2 + (i % 2)}
          fill="rgba(255,255,255,0.7)"
          className="lab-bubble"
          style={{
            animationDelay: `${(i % 7) * 0.25}s`,
            animationDuration: `${duration}s`,
          }}
        />
      ))}
    </g>
  );
}

/** Insoluble solid pieces at the vessel bottom (contents + filtration residue). */
function SolidPieces({
  x,
  w,
  yBottom,
  massG,
}: {
  x: number;
  w: number;
  yBottom: number;
  massG: number;
}) {
  if (!(massG > 0)) return null;
  const h = 7;
  return (
    <rect
      x={x}
      y={yBottom - h}
      width={w}
      height={h}
      rx={2}
      fill="#94a3b8"
      aria-hidden="true"
      data-testid="vessel-solids"
      data-mass-g={Math.round(massG * 10000) / 10000}
      style={{ transition: "y 400ms ease, height 400ms ease" }}
    />
  );
}

/** Exothermic marker: the engine computed a temperature rise (−ΔH). */
function ExothermicBadge() {
  return (
    <g aria-hidden="true" data-testid="vessel-exothermic">
      <rect x={42} y={-4} width={40} height={16} rx={4} fill="#3b2507" stroke="#b45309" />
      <text x={62} y={7} fontSize={9} fill="#fbbf24" textAnchor="middle" fontFamily="monospace">
        −ΔH
      </text>
    </g>
  );
}

/** One labelled line of a vessel's scale, drawn at the height its volume reaches. */
function ScaleMark({ x1, x2, y, ml, side }: { x1: number; x2: number; y: number; ml: number; side: "left" | "right" }) {
  return (
    <g aria-hidden="true" data-testid="scale-mark" data-ml={ml} data-y={Math.round(y * 100) / 100}>
      <line x1={x1} y1={y} x2={x2} y2={y} stroke={SCALE} strokeWidth={1.2} />
      <text
        x={side === "left" ? x1 - 2 : x2 + 2}
        y={y + 2.5}
        fontSize={7}
        fill={SCALE}
        textAnchor={side === "left" ? "end" : "start"}
        fontFamily="monospace"
      >
        {ml}
      </text>
    </g>
  );
}

/** Conical flask: a cone from the base (y 115, half-width 40) up to the neck (y 48, half-width 14). */
const FLASK_PATH =
  "M46 14 h28 v34 l26 52 a10 10 0 0 1 -9 15 h-62 a10 10 0 0 1 -9 -15 l26 -52 z";
/** Height of the liquid in the flask: the cone narrows, so equal volumes stand taller further up. */
function flaskLevel(fraction: number): number {
  const half = Math.cbrt(40 ** 3 - fraction * (40 ** 3 - 14 ** 3));
  return 115 - ((40 - half) / 26) * 67;
}

/** Engine pH strip: a small color bar on the vessel showing the engine's pH (Phase-6). */
function PhStripBadge({ color }: { color: string }) {
  return (
    <g aria-hidden="true" data-testid="vessel-ph-strip">
      <rect x={2} y={-4} width={36} height={16} rx={4} fill="#0e1626" stroke="#334155" />
      <rect x={6} y={-1} width={28} height={10} rx={2} fill={color} opacity={0.9} />
      <text x={20} y={7} fontSize={7} fill="#ffffff" textAnchor="middle" fontFamily="monospace">
        pH
      </text>
    </g>
  );
}

/** Reaction glow: a soft aura around the vessel when the engine reports active chemistry (Phase-6). */
function ReactionGlow({ intensity }: { intensity: number }) {
  if (intensity <= 0) return null;
  return (
    <rect
      x={0}
      y={0}
      width={120}
      height={150}
      rx={10}
      fill="none"
      stroke="#f59e0b"
      strokeWidth={intensity * 3}
      opacity={intensity * 0.5}
      className="transition-all duration-700"
      data-testid="vessel-reaction-glow"
      data-intensity={intensity}
    />
  );
}

/** Generic liquid body for rect vessels (beaker / cylinder / dish …). */
function LiquidRect({
  x,
  y,
  w,
  h,
  fill,
  color,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: number;
  color: string;
}) {
  const lh = h * fill;
  if (lh <= 0) return null;
  return (
    <>
      <rect
        x={x}
        y={y + (h - lh)}
        width={w}
        height={lh}
        fill={color}
        rx={3}
        className="transition-all duration-500"
        data-testid="vessel-fill"
      />
      <line
        x1={x}
        y1={y + (h - lh)}
        x2={x + w}
        y2={y + (h - lh)}
        stroke="rgba(255,255,255,0.35)"
        strokeWidth={1}
        data-testid="liquid-surface"
      />
    </>
  );
}

function PrecipitateLayer({
  x,
  w,
  yBottom,
  color,
  massG,
}: {
  x: number;
  w: number;
  yBottom: number;
  color: string;
  massG: number;
}) {
  const h = precipitateHeightPx(massG);
  if (h <= 0) return null;
  return (
    <rect
      x={x + 2}
      y={yBottom - h}
      width={w - 4}
      height={h}
      fill={color}
      opacity={0.9}
      rx={2}
      aria-hidden="true"
      data-testid="precipitate-layer"
      data-mass-g={Math.round(massG * 10000) / 10000}
      style={{ transition: "y 600ms ease, height 600ms ease" }}
    />
  );
}

export function VesselGlyph({
  equipmentId,
  capacityMl,
  volumeMl,
  color = LIQUID_DEFAULT,
  solidG = 0,
  selected = false,
  temperatureC,
  gasMoles = 0,
  precipitateColor = null,
  precipitateG = 0,
  exothermic = false,
  phStripColor = null,
  reactionGlow = 0,
}: VesselGlyphProps) {
  const stroke = selected ? SELECT : GLASS;
  const sw = selected ? 3 : 2;
  const cap = capacityMl ?? 250;
  const fraction = cap > 0 ? Math.min(1, Math.max(0, volumeMl / cap)) : 0;
  const solids = solidG > 0;
  const flaskClip = `flask-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  const body = (inner: ReactNode) => (
    <>
      {reactionGlow > 0 && <ReactionGlow intensity={reactionGlow} />}
      {inner}
      {gasMoles > 0 && <Bubbles moles={gasMoles} />}
      {exothermic && <ExothermicBadge />}
      {phStripColor && <PhStripBadge color={phStripColor} />}
      <Badge temp={temperatureC} />
    </>
  );

  switch (equipmentId) {
    case "beaker":
      return body(
        <>
          <rect
            x={10}
            y={14}
            width={100}
            height={126}
            rx={6}
            fill="rgba(125,211,252,0.06)"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path d="M104 18 q12 2 14 10" fill="none" stroke={stroke} strokeWidth={sw} />
          <LiquidRect x={12} y={16} w={96} h={122} fill={fraction} color={color} />
          {precipitateColor && fraction > 0 && (
            <PrecipitateLayer x={12} w={96} yBottom={138} color={precipitateColor} massG={precipitateG} />
          )}
          {solids && <SolidPieces x={30} w={60} yBottom={136} massG={solidG} />}
          {[50, 100, 150, 200].map((ml) => (
            <ScaleMark key={ml} x1={98} x2={108} y={138 - (122 * ml) / cap} ml={ml} side="left" />
          ))}
        </>,
      );
    case "test-tube":
      return body(
        <>
          <path
            d="M40 14 h40 v96 a20 20 0 0 1 -40 0 z"
            fill="rgba(125,211,252,0.06)"
            stroke={stroke}
            strokeWidth={sw}
          />
          <LiquidRect x={42} y={16} w={36} h={94} fill={fraction} color={color} />
          {precipitateColor && fraction > 0 && (
            <PrecipitateLayer x={42} w={36} yBottom={124} color={precipitateColor} massG={precipitateG} />
          )}
          {solids && <SolidPieces x={48} w={24} yBottom={123} massG={solidG} />}
          <line x1={38} y1={14} x2={82} y2={14} stroke={stroke} strokeWidth={sw} />
        </>,
      );
    case "conical-flask":
      return body(
        <>
          <clipPath id={flaskClip}>
            <path d={FLASK_PATH} />
          </clipPath>
          {fraction > 0 && (
            <g clipPath={`url(#${flaskClip})`}>
              <LiquidRect x={20} y={flaskLevel(fraction)} w={80} h={115 - flaskLevel(fraction)} fill={1} color={color} />
            </g>
          )}
          <path d={FLASK_PATH} fill="rgba(125,211,252,0.06)" stroke={stroke} strokeWidth={sw} />
          {precipitateColor && fraction > 0 && (
            <PrecipitateLayer x={28} w={64} yBottom={113} color={precipitateColor} massG={precipitateG} />
          )}
          {solids && <SolidPieces x={44} w={32} yBottom={113} massG={solidG} />}
          {[50, 100, 150, 200].map((ml) => (
            <ScaleMark key={ml} x1={62} x2={72} y={flaskLevel(ml / cap)} ml={ml} side="left" />
          ))}
          <line x1={44} y1={14} x2={76} y2={14} stroke={stroke} strokeWidth={sw} />
        </>,
      );
    case "measuring-cylinder":
      return body(
        <>
          <rect
            x={38}
            y={14}
            width={44}
            height={116}
            rx={4}
            fill="rgba(125,211,252,0.06)"
            stroke={stroke}
            strokeWidth={sw}
          />
          <rect x={30} y={130} width={60} height={10} rx={3} fill="rgba(125,211,252,0.15)" stroke={stroke} strokeWidth={1.5} />
          <LiquidRect x={40} y={16} w={40} h={112} fill={fraction} color={color} />
          {precipitateColor && fraction > 0 && (
            <PrecipitateLayer x={40} w={40} yBottom={126} color={precipitateColor} massG={precipitateG} />
          )}
          {solids && <SolidPieces x={46} w={28} yBottom={126} massG={solidG} />}
          {[20, 40, 60, 80].map((ml) => (
            <ScaleMark key={ml} x1={70} x2={80} y={128 - (112 * ml) / cap} ml={ml} side="left" />
          ))}
        </>,
      );
    case "burette":
      return body(
        <>
          <rect
            x={52}
            y={6}
            width={16}
            height={104}
            rx={3}
            fill="rgba(125,211,252,0.06)"
            stroke={stroke}
            strokeWidth={sw}
          />
          <LiquidRect x={54} y={8} w={12} h={100} fill={fraction} color={color} />
          <rect x={54} y={110} width={12} height={14} rx={2} fill="rgba(125,211,252,0.2)" stroke={stroke} strokeWidth={1.5} />
          <path d="M56 124 h8 l-4 10 z" fill={GLASS_DIM} stroke={stroke} strokeWidth={1} />
          {/* numbered downwards: the scale shows how much has been delivered */}
          {[0, 10, 20, 30, 40].map((ml) => (
            <ScaleMark key={ml} x1={68} x2={74} y={8 + (100 * ml) / cap} ml={ml} side="right" />
          ))}
        </>,
      );
    case "dropper":
    case "pipette":
      return body(
        <>
          <rect
            x={54}
            y={26}
            width={12}
            height={64}
            rx={6}
            fill="rgba(125,211,252,0.1)"
            stroke={stroke}
            strokeWidth={sw}
          />
          <ellipse cx={60} cy={20} rx={10} ry={12} fill="rgba(125,211,252,0.2)" stroke={stroke} strokeWidth={1.5} />
          <LiquidRect x={55} y={28} w={10} h={60} fill={fraction} color={color} />
          {equipmentId === "pipette" &&
            [2, 4, 6, 8].map((ml) => (
              <ScaleMark key={ml} x1={66} x2={71} y={88 - (60 * ml) / cap} ml={ml} side="right" />
            ))}
          <path d="M56 90 h8 l-4 12 z" fill={GLASS_DIM} stroke={stroke} strokeWidth={1} />
          <text x={60} y={130} fontSize={10} fill="#9aabca" textAnchor="middle">
            {equipmentId === "pipette" ? "Pipette" : "Dropper"}
          </text>
        </>,
      );
    case "watch-glass":
      return body(
        <>
          <path
            d="M14 96 a46 26 0 0 0 92 0 z"
            fill="rgba(125,211,252,0.08)"
            stroke={stroke}
            strokeWidth={sw}
          />
          <path
            d={`M${60 - 40 * fraction} 96 a${40 * fraction} ${22 * fraction} 0 0 0 ${80 * fraction} 0 z`}
            fill={fraction > 0 ? color : "transparent"}
          />
          {precipitateColor && fraction > 0 && precipitateHeightPx(precipitateG) > 0 && (
            <rect
              x={40}
              y={90 - precipitateHeightPx(precipitateG)}
              width={40}
              height={precipitateHeightPx(precipitateG)}
              rx={2}
              fill={precipitateColor}
              data-testid="precipitate-layer"
              data-mass-g={Math.round(precipitateG * 10000) / 10000}
              style={{ transition: "y 600ms ease, height 600ms ease" }}
            />
          )}
          {solids && <SolidPieces x={44} w={32} yBottom={94} massG={solidG} />}
          <text x={60} y={136} fontSize={10} fill="#9aabca" textAnchor="middle">
            Watch glass
          </text>
        </>,
      );
    case "evaporating-dish":
      return body(
        <>
          <path
            d="M10 84 a50 34 0 0 0 100 0 z"
            fill="rgba(148,163,184,0.12)"
            stroke={selected ? SELECT : "#94a3b8"}
            strokeWidth={sw}
          />
          <path
            d={`M${60 - 44 * fraction} 84 a${44 * fraction} ${30 * fraction} 0 0 0 ${88 * fraction} 0 z`}
            fill={fraction > 0 ? color : "transparent"}
          />
          {precipitateColor && fraction > 0 && precipitateHeightPx(precipitateG) > 0 && (
            <rect
              x={34}
              y={78 - precipitateHeightPx(precipitateG)}
              width={52}
              height={precipitateHeightPx(precipitateG)}
              rx={2}
              fill={precipitateColor}
              data-testid="precipitate-layer"
              data-mass-g={Math.round(precipitateG * 10000) / 10000}
              style={{ transition: "y 600ms ease, height 600ms ease" }}
            />
          )}
          {solids && <SolidPieces x={44} w={32} yBottom={82} massG={solidG} />}
          <text x={60} y={136} fontSize={10} fill="#9aabca" textAnchor="middle">
            Evaporating dish
          </text>
        </>,
      );
    case "thermometer":
      return body(
        <>
          <rect x={54} y={14} width={12} height={96} rx={6} fill="rgba(125,211,252,0.1)" stroke={stroke} strokeWidth={sw} />
          <circle cx={60} cy={118} r={12} fill="#ef4444" stroke={stroke} strokeWidth={1.5} />
          <rect
            x={57}
            y={118 - Math.max(6, Math.min(96, ((temperatureC ?? 25) + 10) / 120 * 96))}
            width={6}
            height={Math.max(6, Math.min(96, ((temperatureC ?? 25) + 10) / 120 * 96))}
            fill="#ef4444"
          />
          {[30, 54, 78].map((yy) => (
            <line key={yy} x1={66} y1={yy} x2={74} y2={yy} stroke={GLASS_DIM} strokeWidth={1.5} />
          ))}
          <text x={60} y={148} fontSize={10} fill="#9aabca" textAnchor="middle">
            {Math.round(temperatureC ?? 25)} °C
          </text>
        </>,
      );
    case "balance":
      return body(
        <>
          <rect x={20} y={92} width={80} height={36} rx={5} fill="rgba(125,211,252,0.08)" stroke={stroke} strokeWidth={1.5} />
          <rect x={34} y={44} width={52} height={8} rx={2} fill={GLASS_DIM} />
          <line x1={60} y1={52} x2={60} y2={92} stroke={GLASS} strokeWidth={2} />
          <rect x={30} y={102} width={60} height={16} rx={3} fill="#0e1626" />
          <text x={60} y={114} fontSize={10} fill="#34d399" fontFamily="monospace" textAnchor="middle">
            {volumeMl > 0 ? volumeMl.toFixed(2) : (solidG > 0 ? solidG.toFixed(2) : "0.00")} g
          </text>
          <text x={60} y={146} fontSize={10} fill="#9aabca" textAnchor="middle">
            Balance
          </text>
        </>,
      );
    case "burner":
      return body(
        <>
          <rect x={44} y={92} width={32} height={26} rx={4} fill="rgba(125,211,252,0.1)" stroke={stroke} strokeWidth={1.5} />
          <rect x={56} y={62} width={8} height={30} fill={GLASS_DIM} stroke={stroke} strokeWidth={1.5} />
          {selected && (
            <path
              className="lab-flame"
              d="M60 26 q12 20 0 36 q-12 -16 0 -36"
              fill="#f59e0b"
              opacity="0.9"
            />
          )}
          {!selected && (
            <path
              className="lab-flame"
              d="M60 40 q8 12 0 22 q-8 -10 0 -22"
              fill="#38bdf8"
              opacity="0.7"
            />
          )}
          <text x={60} y={140} fontSize={10} fill="#9aabca" textAnchor="middle">
            Burner
          </text>
        </>,
      );
    case "stirrer":
      return body(
        <>
          <rect x={16} y={86} width={88} height={32} rx={6} fill="rgba(125,211,252,0.08)" stroke={stroke} strokeWidth={1.5} />
          <ellipse cx={60} cy={86} rx={26} ry={8} fill="rgba(125,211,252,0.15)" stroke={GLASS_DIM} strokeWidth={1} />
          <circle cx={60} cy={102} r={5} fill="#38bdf8" className={selected ? "lab-stir" : ""} />
          <text x={60} y={140} fontSize={10} fill="#9aabca" textAnchor="middle">
            Stirrer
          </text>
        </>,
      );
    case "funnel":
      return body(
        <>
          <path d="M28 30 h64 l-22 40 v44 h-20 V70 z" fill="rgba(125,211,252,0.08)" stroke={stroke} strokeWidth={sw} />
          <text x={60} y={140} fontSize={10} fill="#9aabca" textAnchor="middle">
            Funnel
          </text>
        </>,
      );
    case "stirring-rod":
      return body(
        <>
          <rect x={56} y={20} width={8} height={104} rx={4} fill="rgba(125,211,252,0.15)" stroke={stroke} strokeWidth={1.5} />
          <text x={60} y={144} fontSize={10} fill="#9aabca" textAnchor="middle">
            Stirring rod
          </text>
        </>,
      );
    default:
      return body(
        <rect
          x={20}
          y={30}
          width={80}
          height={100}
          rx={8}
          fill="rgba(125,211,252,0.08)"
          stroke={stroke}
          strokeWidth={sw}
        />,
      );
  }
}
