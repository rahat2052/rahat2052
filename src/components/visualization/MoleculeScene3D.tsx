"use client";

/**
 * 3D ball-and-stick viewer for a curated set of small molecules.
 * Geometry (positions, elements) is hand-curated from standard
 * molecular structures — NOT computed by force fields at runtime.
 * Clearly labelled as conceptual visualization.
 */
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Html } from "@react-three/drei";
import { Suspense } from "react";

interface Atom3D {
  el: "H" | "O" | "Cl" | "N" | "S" | "Na" | "Ag" | "Zn" | "C";
  x: number;
  y: number;
  z: number;
}
interface Bond3D {
  a: number;
  b: number;
  order?: number;
}

interface Molecule3D {
  atoms: Atom3D[];
  bonds: Bond3D[];
}

/**
 * Curated geometries (Å, conceptual — rounded, some idealized).
 * Coordinates are real-ish for H2O/H2/HCl; ionic pairs are shown as
 * spaced ion models (not to scale lattice distances).
 */
const MOLECULES: Record<string, Molecule3D> = {
  H2O: {
    atoms: [
      { el: "O", x: 0, y: 0.37, z: 0 },
      { el: "H", x: -0.76, y: -0.21, z: 0 },
      { el: "H", x: 0.76, y: -0.21, z: 0 },
    ],
    bonds: [
      { a: 0, b: 1 },
      { a: 0, b: 2 },
    ],
  },
  H2: {
    atoms: [
      { el: "H", x: -0.37, y: 0, z: 0 },
      { el: "H", x: 0.37, y: 0, z: 0 },
    ],
    bonds: [{ a: 0, b: 1 }],
  },
  HCl: {
    atoms: [
      { el: "H", x: -0.64, y: 0, z: 0 },
      { el: "Cl", x: 0.64, y: 0, z: 0 },
    ],
    bonds: [{ a: 0, b: 1 }],
  },
  NaCl: {
    atoms: [
      { el: "Na", x: -1.1, y: 0, z: 0 },
      { el: "Cl", x: 1.1, y: 0, z: 0 },
    ],
    bonds: [],
  },
  AgCl: {
    atoms: [
      { el: "Ag", x: -1.2, y: 0, z: 0 },
      { el: "Cl", x: 1.2, y: 0, z: 0 },
    ],
    bonds: [],
  },
  Zn: {
    atoms: [
      { el: "Zn", x: 0, y: 0, z: 0 },
      { el: "Zn", x: 1.4, y: 0, z: 0 },
      { el: "Zn", x: 0.7, y: 1.2, z: 0 },
      { el: "Zn", x: 0.7, y: -1.2, z: 0 },
    ],
    bonds: [
      { a: 0, b: 1 },
      { a: 0, b: 2 },
      { a: 0, b: 3 },
    ],
  },
  NaOH: {
    atoms: [
      { el: "Na", x: -1.6, y: 0, z: 0 },
      { el: "O", x: 0.4, y: 0, z: 0 },
      { el: "H", x: 1.3, y: 0.3, z: 0 },
    ],
    bonds: [{ a: 1, b: 2 }],
  },
  H2SO4: {
    atoms: [
      { el: "S", x: 0, y: 0, z: 0 },
      { el: "O", x: 0.9, y: 0.9, z: 0 },
      { el: "O", x: -0.9, y: 0.9, z: 0 },
      { el: "O", x: 0.9, y: -0.9, z: 0 },
      { el: "O", x: -0.9, y: -0.9, z: 0 },
      { el: "H", x: 1.7, y: 1.3, z: 0 },
      { el: "H", x: -1.7, y: 1.3, z: 0 },
    ],
    bonds: [
      { a: 0, b: 1 },
      { a: 0, b: 2 },
      { a: 0, b: 3 },
      { a: 0, b: 4 },
      { a: 1, b: 5 },
      { a: 2, b: 6 },
    ],
  },
  Na2SO4: {
    atoms: [
      { el: "Na", x: -2.2, y: 0.8, z: 0 },
      { el: "Na", x: -2.2, y: -0.8, z: 0 },
      { el: "S", x: 0.6, y: 0, z: 0 },
      { el: "O", x: 1.5, y: 0.9, z: 0 },
      { el: "O", x: 1.5, y: -0.9, z: 0 },
      { el: "O", x: -0.3, y: 0.9, z: 0 },
      { el: "O", x: -0.3, y: -0.9, z: 0 },
    ],
    bonds: [
      { a: 2, b: 3 },
      { a: 2, b: 4 },
      { a: 2, b: 5 },
      { a: 2, b: 6 },
    ],
  },
  AgNO3: {
    atoms: [
      { el: "Ag", x: -2.0, y: 0, z: 0 },
      { el: "N", x: 0.7, y: 0, z: 0 },
      { el: "O", x: 1.6, y: 0.9, z: 0 },
      { el: "O", x: 1.6, y: -0.9, z: 0 },
      { el: "O", x: -0.3, y: 0, z: 0.9 },
    ],
    bonds: [
      { a: 1, b: 2 },
      { a: 1, b: 3 },
      { a: 1, b: 4 },
    ],
  },
  NaNO3: {
    atoms: [
      { el: "Na", x: -2.2, y: 0, z: 0 },
      { el: "N", x: 0.7, y: 0, z: 0 },
      { el: "O", x: 1.6, y: 0.9, z: 0 },
      { el: "O", x: 1.6, y: -0.9, z: 0 },
      { el: "O", x: -0.3, y: 0, z: 0.9 },
    ],
    bonds: [
      { a: 1, b: 2 },
      { a: 1, b: 3 },
      { a: 1, b: 4 },
    ],
  },
  ZnCl2: {
    atoms: [
      { el: "Zn", x: 0, y: 0, z: 0 },
      { el: "Cl", x: -2.0, y: 0, z: 0 },
      { el: "Cl", x: 2.0, y: 0, z: 0 },
    ],
    bonds: [],
  },
};

const ATOM_COLORS: Record<Atom3D["el"], string> = {
  H: "#f8fafc",
  O: "#ef4444",
  Cl: "#22c55e",
  N: "#3b82f6",
  S: "#eab308",
  Na: "#a855f7",
  Ag: "#e2e8f0",
  Zn: "#94a3b8",
  C: "#64748b",
};

const ATOM_RADIUS: Record<Atom3D["el"], number> = {
  H: 0.25,
  O: 0.42,
  Cl: 0.45,
  N: 0.4,
  S: 0.5,
  Na: 0.45,
  Ag: 0.5,
  Zn: 0.48,
  C: 0.4,
};

function Molecule({ mol, color }: { mol: Molecule3D; color: string }) {
  return (
    <group>
      {mol.atoms.map((a, i) => (
        <mesh key={i} position={[a.x, a.y, a.z]}>
          <sphereGeometry args={[ATOM_RADIUS[a.el], 24, 24]} />
          <meshStandardMaterial color={ATOM_COLORS[a.el]} roughness={0.35} metalness={0.15} />
        </mesh>
      ))}
      {mol.bonds.map((b, i) => {
        const a1 = mol.atoms[b.a];
        const a2 = mol.atoms[b.b];
        const mid: [number, number, number] = [
          (a1.x + a2.x) / 2,
          (a1.y + a2.y) / 2,
          (a1.z + a2.z) / 2,
        ];
        const dx = a2.x - a1.x;
        const dy = a2.y - a1.y;
        const dz = a2.z - a1.z;
        const len = Math.hypot(dx, dy, dz);
        // rotate cylinder from Y axis to bond direction
        const rotZ = Math.atan2(Math.hypot(dx, dy), dz) * -1;
        const rotY = Math.atan2(dx, dz) * 0 + Math.atan2(dy, dx) * 0; // handled below
        const angle = Math.acos(Math.abs(dz) / (len || 1));
        const axisX = -dy / (len || 1);
        const axisY = dx / (len || 1);
        return (
          <mesh
            key={i}
            position={mid}
            rotation={[axisX * angle, axisY * angle, 0]}
            userData={{ _unused: rotZ + rotY }}
          >
            <cylinderGeometry args={[0.07, 0.07, len, 10]} />
            <meshStandardMaterial color={color} roughness={0.5} />
          </mesh>
        );
      })}
    </group>
  );
}

export default function MoleculeScene3D({
  reactants,
  products,
}: {
  reactants: string[];
  products: string[];
}) {
  const r3d = reactants.map((f) => ({ f, mol: MOLECULES[f] })).filter((x) => x.mol);
  const p3d = products.map((f) => ({ f, mol: MOLECULES[f] })).filter((x) => x.mol);

  return (
    <div className="space-y-2">
      <div className="panel p-2">
        <div className="h-72 sm:h-80 rounded-lg overflow-hidden bg-[#0a0f1c] relative">
          <Canvas camera={{ position: [0, 1.5, 7], fov: 45 }}>
            <ambientLight intensity={0.55} />
            <directionalLight position={[5, 5, 5]} intensity={1.1} />
            <directionalLight position={[-5, -3, -5]} intensity={0.35} />
            <Suspense fallback={null}>
              {r3d.map((m, i) => (
                <group key={`r-${m.f}-${i}`} position={[-2.6, 0, 0]} scale={1.1}>
                  <Molecule mol={m.mol} color="#38bdf8" />
                </group>
              ))}
              {p3d.map((m, i) => (
                <group key={`p-${m.f}-${i}`} position={[2.6, 0, 0]} scale={1.1}>
                  <Molecule mol={m.mol} color="#a78bfa" />
                </group>
              ))}
              <Html position={[0, 2.6, 0]} center>
                <div className="text-[11px] font-mono text-sky-300/80 bg-black/50 px-2 py-0.5 rounded whitespace-nowrap">
                  reactants ← → products
                </div>
              </Html>
              <Html position={[0, -2.4, 0]} center>
                <div className="text-[10px] text-amber-200/70 bg-black/50 px-2 py-0.5 rounded whitespace-nowrap">
                  conceptual geometry — drag to rotate
                </div>
              </Html>
            </Suspense>
            <OrbitControls enablePan={false} minDistance={3.5} maxDistance={14} />
          </Canvas>
        </div>
      </div>
      <p className="text-xs text-text-faint">
        3D models use curated idealized geometries for{" "}
        {[...r3d, ...p3d].map((m) => m.f).join(", ") || "—"}.
        {reactants.length - r3d.length + products.length - p3d.length > 0 &&
          " Species without curated geometry are listed in the Analysis view instead."}
      </p>
    </div>
  );
}
