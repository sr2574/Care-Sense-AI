"use client";

import * as React from "react";
import { Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";

export type BrainRegionId =
  | "all"
  | "frontal"
  | "temporal"
  | "parietal"
  | "occipital"
  | "limbic"
  | "deep"
  | "cerebellum"
  | "brainstem";

export interface BrainRegionMeta {
  id: BrainRegionId;
  label: string;
  color: string;
  keywords: string[];
  functionSummary: string;
}

export const BRAIN_REGIONS: BrainRegionMeta[] = [
  {
    id: "all",
    label: "Whole Brain",
    color: "#2dd4bf",
    keywords: [],
    functionSummary:
      "Full 283-structure Human Reference Atlas view calibrated to cortical and subcortical neuroanatomy.",
  },
  {
    id: "frontal",
    label: "Frontal Lobe",
    color: "#38bdf8",
    keywords: ["frontal", "precentral", "orbital"],
    functionSummary:
      "Executive function, motor planning, speech production, and voluntary movement control.",
  },
  {
    id: "temporal",
    label: "Temporal Lobe",
    color: "#a78bfa",
    keywords: ["temporal", "fusiform"],
    functionSummary:
      "Auditory processing, language comprehension, and declarative memory encoding.",
  },
  {
    id: "parietal",
    label: "Parietal Lobe",
    color: "#34d399",
    keywords: ["parietal", "postcentral", "precuneus", "supramarginal", "angular"],
    functionSummary:
      "Somatosensory integration, spatial orientation, and proprioception.",
  },
  {
    id: "occipital",
    label: "Occipital Lobe",
    color: "#fbbf24",
    keywords: ["occipital", "calcarine", "cuneus", "lingual"],
    functionSummary:
      "Primary visual cortex and visual association pathway processing.",
  },
  {
    id: "limbic",
    label: "Hippocampus & Limbic",
    color: "#f472b6",
    keywords: ["hippocamp", "amygdal", "cingulate", "insula"],
    functionSummary:
      "Deep limbic structures governing memory consolidation, emotion, and autonomic integration.",
  },
  {
    id: "deep",
    label: "Thalamus & Basal Ganglia",
    color: "#fb923c",
    keywords: ["thalam", "caudate", "putamen", "pallidus"],
    functionSummary:
      "Subcortical sensory relay nuclei and extrapyramidal motor modulation.",
  },
  {
    id: "cerebellum",
    label: "Cerebellum",
    color: "#22d3ee",
    keywords: ["cerebell"],
    functionSummary:
      "Fine motor coordination, posture, balance, and procedural timing.",
  },
  {
    id: "brainstem",
    label: "Brainstem",
    color: "#f87171",
    keywords: ["pons", "medulla", "midbrain"],
    functionSummary:
      "Midbrain, pons, and medulla pathways controlling vital cardiopulmonary and cranial nerve centers.",
  },
];

function matchRegionForMeshName(name: string): BrainRegionMeta {
  const lower = name.toLowerCase();
  for (const reg of BRAIN_REGIONS) {
    if (reg.id === "all") continue;
    if (reg.keywords.some((kw) => lower.includes(kw))) {
      return reg;
    }
  }
  return BRAIN_REGIONS[1];
}

interface BrainMeshDescriptor {
  key: string;
  name: string;
  displayName: string;
  geometry: THREE.BufferGeometry;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  scale: [number, number, number];
  regionId: BrainRegionId;
  baseColor: string;
}

function AnatomicalBrainScene({
  activeRegion,
  ghostCortex,
  autoRotate,
  resetSignal,
  lightingPreset = "clinical",
  onSelectRegion,
  onHoverStructure,
}: {
  activeRegion: BrainRegionId;
  ghostCortex: boolean;
  autoRotate: boolean;
  resetSignal: number;
  lightingPreset?: "clinical" | "lavender";
  onSelectRegion: (id: BrainRegionId) => void;
  onHoverStructure: (name: string | null) => void;
}) {
  const gltf = useGLTF("/models/brain.glb", "/draco/");
  const controlsRef = React.useRef<OrbitControlsImpl | null>(null);
  const groupRef = React.useRef<THREE.Group | null>(null);

  const brainParts = React.useMemo(() => {
    const cloned = gltf.scene.clone(true);
    cloned.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const fitScale = (lightingPreset === "lavender" ? 2.4 : 2.6) / maxDim;
    const offset: [number, number, number] = [
      -center.x * fitScale,
      -center.y * fitScale,
      -center.z * fitScale,
    ];

    const invRoot = new THREE.Matrix4().copy(cloned.matrixWorld).invert();
    const localMat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();

    const meshes: BrainMeshDescriptor[] = [];
    let idx = 0;

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const reg = matchRegionForMeshName(mesh.name);
        const tissueColor =
          lightingPreset === "lavender"
            ? reg.id === "cerebellum"
              ? "#5e4cc4"
              : reg.id === "brainstem"
                ? "#6c5bd4"
                : reg.id === "deep" || reg.id === "limbic"
                  ? "#f59e0b"
                  : "#7c6ee6"
            : reg.id === "cerebellum"
              ? "#d9a9a3"
              : reg.id === "brainstem"
                ? "#dfb7aa"
                : reg.id === "deep" || reg.id === "limbic"
                  ? "#e3958f"
                  : "#e4beb5";

        localMat.multiplyMatrices(invRoot, mesh.matrixWorld);
        localMat.decompose(pos, quat, scl);

        meshes.push({
          key: `${mesh.name || "mesh"}-${idx++}`,
          name: mesh.name,
          displayName: mesh.name.replace(/^Allen_/, "").replaceAll("_", " "),
          geometry: mesh.geometry,
          position: [pos.x, pos.y, pos.z],
          quaternion: [quat.x, quat.y, quat.z, quat.w],
          scale: [scl.x, scl.y, scl.z],
          regionId: reg.id,
          baseColor: tissueColor,
        });
      }
    });

    return { offset, fitScale, meshes };
  }, [gltf.scene, lightingPreset]);

  const activeMeta = React.useMemo(
    () => BRAIN_REGIONS.find((r) => r.id === activeRegion),
    [activeRegion]
  );

  React.useEffect(() => {
    if (resetSignal > 0 && controlsRef.current) {
      controlsRef.current.reset();
    }
  }, [resetSignal]);

  useFrame((_state, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.18;
    }
  });

  const isLavender = lightingPreset === "lavender";

  return (
    <>
      <ambientLight intensity={isLavender ? 0.22 : 0.45} />
      <directionalLight
        position={[4, 6, 4]}
        intensity={isLavender ? 1.5 : 1.15}
        color={isLavender ? "#ffffff" : "#fffaf5"}
      />
      <directionalLight
        position={[-4, -3, -3]}
        intensity={isLavender ? 1.05 : 0.45}
        color={isLavender ? "#4338ca" : "#7dd3fc"}
      />
      {isLavender && (
        <>
          <directionalLight position={[-3, 4, 2]} intensity={0.75} color="#38bdf8" />
          <pointLight position={[0.15, 0, 0.35]} intensity={2.4} color="#fb923c" distance={4.2} />
        </>
      )}
      <Environment preset="studio" environmentIntensity={isLavender ? 0.25 : 0.6} />

      <group ref={groupRef} onPointerMissed={() => onSelectRegion("all")}>
        <group position={brainParts.offset} scale={brainParts.fitScale}>
          {brainParts.meshes.map((item) => {
            const isSelected = activeRegion !== "all" && item.regionId === activeRegion;
            const isOuterCortex =
              item.regionId === "frontal" ||
              item.regionId === "temporal" ||
              item.regionId === "parietal" ||
              item.regionId === "occipital";
            const isGhosted = !isSelected && ghostCortex && isOuterCortex;
            const isDimmed = !isSelected && !isGhosted && activeRegion !== "all";
            // In hero/lavender mode keep surrounding tissue solid & visible unless Ghost Cortex is explicitly enabled.
            const isTransparent = isGhosted || (!isLavender && isDimmed);
            const opacity = isSelected
              ? 1
              : isGhosted
                ? isLavender
                  ? 0.22
                  : 0.16
                : !isLavender && isDimmed
                  ? 0.38
                  : 1;
            const depthWrite = !isGhosted;
            const color =
              isSelected && activeMeta
                ? activeMeta.color
                : isLavender && isDimmed
                  ? "#6b66a8"
                  : item.baseColor;
            const emissive =
              isSelected && activeMeta
                ? activeMeta.color
                : isLavender && isDimmed
                  ? "#1e1b4b"
                  : isLavender && (item.regionId === "limbic" || item.regionId === "deep")
                    ? "#f97316"
                    : isLavender
                      ? "#4338ca"
                      : "#000000";
            const emissiveIntensity = isSelected
              ? 0.42
              : isLavender && isDimmed
                ? 0.08
                : isLavender
                  ? 0.22
                  : 0;

            return (
              <mesh
                key={item.key}
                name={item.name}
                geometry={item.geometry}
                position={item.position}
                quaternion={item.quaternion}
                scale={item.scale}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  if (item.displayName) {
                    document.body.style.cursor = "pointer";
                    onHoverStructure(item.displayName);
                  }
                }}
                onPointerOut={() => {
                  document.body.style.cursor = "auto";
                  onHoverStructure(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRegion(item.regionId);
                }}
              >
                <meshPhysicalMaterial
                  key={isTransparent ? "transparent" : "opaque"}
                  color={color}
                  emissive={emissive}
                  emissiveIntensity={emissiveIntensity}
                  roughness={isLavender ? 0.42 : 0.42}
                  metalness={isLavender ? 0.06 : 0}
                  clearcoat={isLavender ? 0.48 : 0.45}
                  clearcoatRoughness={0.18}
                  sheen={0.55}
                  sheenRoughness={0.48}
                  sheenColor={isLavender ? "#c4b5fd" : "#f8d7d3"}
                  transparent={isTransparent}
                  opacity={opacity}
                  depthWrite={depthWrite}
                />
              </mesh>
            );
          })}
        </group>
      </group>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableZoom={!isLavender}
        enableDamping
        dampingFactor={0.06}
        minDistance={1.9}
        maxDistance={6.5}
      />
    </>
  );
}

export default function BrainViewerCanvas({
  activeRegion,
  ghostCortex,
  autoRotate,
  resetSignal,
  transparentCanvas = false,
  lightingPreset = "clinical",
  viewportClassName,
  onSelectRegion,
  onHoverStructure,
  onContextLost,
}: {
  activeRegion: BrainRegionId;
  ghostCortex: boolean;
  autoRotate: boolean;
  resetSignal: number;
  transparentCanvas?: boolean;
  lightingPreset?: "clinical" | "lavender";
  viewportClassName?: string;
  onSelectRegion: (id: BrainRegionId) => void;
  onHoverStructure: (name: string | null) => void;
  onContextLost: () => void;
}) {
  const canvasElRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const el = canvasElRef.current;
    if (!el) return;
    const handleLost = (event: Event) => {
      event.preventDefault();
      onContextLost();
    };
    el.addEventListener("webglcontextlost", handleLost);
    return () => {
      el.removeEventListener("webglcontextlost", handleLost);
      document.body.style.cursor = "auto";
    };
  }, [onContextLost]);

  return (
    <div
      aria-hidden="true"
      className={viewportClassName ?? "h-[340px] w-full sm:h-[400px]"}
    >
      <Canvas
        dpr={[1, 2]}
        camera={{
          position: lightingPreset === "lavender" ? [2.75, 1.15, 3.35] : [2.8, 1.35, 3.3],
          fov: 40,
        }}
        gl={{
          antialias: true,
          alpha: transparentCanvas,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          canvasElRef.current = gl.domElement;
        }}
      >
        <React.Suspense fallback={null}>
          <AnatomicalBrainScene
            activeRegion={activeRegion}
            ghostCortex={ghostCortex}
            autoRotate={autoRotate}
            resetSignal={resetSignal}
            lightingPreset={lightingPreset}
            onSelectRegion={onSelectRegion}
            onHoverStructure={onHoverStructure}
          />
        </React.Suspense>
      </Canvas>
    </div>
  );
}
