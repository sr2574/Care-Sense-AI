"use client";

import * as React from "react";
import { Line } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";

export interface ContinuumNodeSpec {
  id: string;
  label: string;
  color: string;
  position: [number, number, number];
}

interface CareContinuumCanvasProps {
  nodes: ContinuumNodeSpec[];
  activeId: string;
  onSelect: (id: string) => void;
  onContextLost: () => void;
}

function SceneContent({
  nodes,
  activeId,
  onSelect,
}: {
  nodes: ContinuumNodeSpec[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const { invalidate } = useThree();

  React.useEffect(() => {
    invalidate();
  }, [activeId, invalidate]);

  const points = React.useMemo(
    () => nodes.map((n) => new THREE.Vector3(...n.position)),
    [nodes]
  );

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 6, 5]} intensity={1.1} />
      <pointLight position={[-4, -2, 4]} intensity={0.5} color="#0ea5e9" />

      <Line
        points={points}
        color="#64748b"
        lineWidth={2}
        dashed
        dashSize={0.18}
        gapSize={0.1}
      />

      {nodes.map((node) => {
        const isActive = node.id === activeId;
        return (
          <group
            key={node.id}
            position={node.position}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(node.id);
              invalidate();
            }}
            onPointerOver={() => {
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              document.body.style.cursor = "auto";
            }}
          >
            <mesh scale={isActive ? 1.24 : 1}>
              <icosahedronGeometry args={[0.42, 1]} />
              <meshStandardMaterial
                color={node.color}
                roughness={0.25}
                metalness={0.15}
                emissive={isActive ? node.color : "#000000"}
                emissiveIntensity={isActive ? 0.35 : 0}
              />
            </mesh>
            {isActive && (
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.66, 0.03, 12, 48]} />
                <meshStandardMaterial color={node.color} roughness={0.3} />
              </mesh>
            )}
          </group>
        );
      })}
    </>
  );
}

export default function CareContinuumCanvas({
  nodes,
  activeId,
  onSelect,
  onContextLost,
}: CareContinuumCanvasProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const el = canvasRef.current;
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
    <div aria-hidden="true" className="h-60 w-full">
      <Canvas
        dpr={[1, 2]}
        frameloop="demand"
        camera={{ position: [0, 0.6, 6.4], fov: 42 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          canvasRef.current = gl.domElement;
        }}
      >
        <SceneContent nodes={nodes} activeId={activeId} onSelect={onSelect} />
      </Canvas>
    </div>
  );
}
