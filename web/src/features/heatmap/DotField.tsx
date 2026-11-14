import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, ShaderMaterial, Vector2, Vector3 } from 'three';
import vertexShader from './shaders/dots.vert.glsl?raw';
import fragmentShader from './shaders/dots.frag.glsl?raw';

export interface DotFieldProps {
  nx: number;
  ny: number;
  /** Layer values in physical units (NaN = excluded / no data). */
  values: Float32Array;
  elevation: Float32Array;
  range: [number, number];
  ramp: [string, string, string];
  /** Cell indices of ranked areas (rings + pulsing dots). */
  marks?: number[];
  /** Changing this key fires the shockwave (layer switch). */
  swapKey: string;
  reducedMotion: boolean;
  onProbe?: (index: number | null) => void;
  /** Screen positions of ranked areas, written every frame for HTML labels (no React state). */
  labelRefs?: MutableRefObject<(HTMLElement | null)[]>;
}

const SPAN = 2; // field spans [-1, 1] in x and z

function Field({ nx, ny, values, elevation, range, ramp, marks = [], swapKey, reducedMotion, onProbe, labelRefs }: DotFieldProps) {
  const group = useRef<Group>(null);
  const target = useRef(new Vector2(9, 9));
  const hovering = useRef(false);
  const swapAt = useRef(-10);
  const lastProbe = useRef<number | null>(null);
  const { size, camera, clock } = useThree();

  const material = useMemo(() => new ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uCursor: { value: new Vector2(9, 9) }, uHover: { value: 0 }, uReveal: { value: 0 }, uSwapAge: { value: 10 },
      uRelief: { value: 0.32 }, uSize: { value: 5.5 }, uPixelRatio: { value: Math.min(2, window.devicePixelRatio || 1) }, uMotion: { value: 1 },
      uC0: { value: new Color() }, uC1: { value: new Color() }, uC2: { value: new Color() },
    },
  }), []);
  useEffect(() => () => material.dispose(), [material]);

  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const n = nx * ny;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const col = i % nx; const row = Math.floor(i / nx);
      pos[i * 3] = (col / (nx - 1) - 0.5) * SPAN;
      pos[i * 3 + 2] = -(row / (ny - 1) - 0.5) * SPAN; // row grows with +y (map north-ish) → away from camera
    }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aValue', new BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aElev', new BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aMark', new BufferAttribute(new Float32Array(n), 1));
    return g;
  }, [nx, ny]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useEffect(() => {
    let lo = Infinity; let hi = -Infinity;
    for (const v of elevation) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const attr = geometry.getAttribute('aElev') as BufferAttribute;
    for (let i = 0; i < elevation.length; i++) attr.array[i] = Number.isFinite(elevation[i]) ? (elevation[i] - lo) / Math.max(1, hi - lo) : 0;
    attr.needsUpdate = true;
  }, [elevation, geometry]);

  useEffect(() => {
    const attr = geometry.getAttribute('aValue') as BufferAttribute;
    const [lo, hi] = range;
    for (let i = 0; i < values.length; i++) attr.array[i] = Number.isFinite(values[i]) ? Math.min(1, Math.max(0, (values[i] - lo) / Math.max(1e-9, hi - lo))) : -1;
    attr.needsUpdate = true;
    material.uniforms.uC0.value.set(ramp[0]); material.uniforms.uC1.value.set(ramp[1]); material.uniforms.uC2.value.set(ramp[2]);
  }, [values, range, ramp, geometry, material]);

  useEffect(() => {
    const attr = geometry.getAttribute('aMark') as BufferAttribute;
    (attr.array as Float32Array).fill(0);
    for (const m of marks) {
      const c0 = m % nx; const r0 = Math.floor(m / nx);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const c = c0 + dx; const r = r0 + dy;
        if (c >= 0 && c < nx && r >= 0 && r < ny) attr.array[r * nx + c] = 1;
      }
    }
    attr.needsUpdate = true;
  }, [marks, geometry, nx, ny]);

  useEffect(() => { swapAt.current = clock.elapsedTime; }, [swapKey, clock]);

  const local = useMemo(() => new Vector3(), []);
  const project = useMemo(() => new Vector3(), []);
  useFrame((state, delta) => {
    const u = material.uniforms;
    const t = state.clock.elapsedTime;
    u.uTime.value = t;
    u.uMotion.value = reducedMotion ? 0 : 1;
    u.uReveal.value = reducedMotion ? 1 : Math.min(1, u.uReveal.value + delta / 1.4);
    u.uSwapAge.value = t - swapAt.current;
    u.uHover.value += ((hovering.current ? 1 : 0) - u.uHover.value) * Math.min(1, delta * 5);
    (u.uCursor.value as Vector2).lerp(target.current, Math.min(1, delta * 10));
    if (group.current && !reducedMotion) group.current.rotation.y = Math.sin(t * 0.12) * 0.12;
    const labels = labelRefs?.current;
    if (labels && group.current) {
      marks.forEach((m, k) => {
        const el = labels[k];
        if (!el) return;
        const col = m % nx; const row = Math.floor(m / nx);
        project.set((col / (nx - 1) - 0.5) * SPAN, 0.36, -(row / (ny - 1) - 0.5) * SPAN);
        group.current!.localToWorld(project).project(camera);
        el.style.transform = `translate(${((project.x + 1) / 2 * size.width).toFixed(1)}px, ${((1 - project.y) / 2 * size.height).toFixed(1)}px)`;
      });
    }
  });

  const move = (event: ThreeEvent<PointerEvent>) => {
    if (!group.current) return;
    local.copy(event.point); group.current.worldToLocal(local);
    target.current.set(local.x, local.z);
    if (!hovering.current) { hovering.current = true; u0(); }
    const col = Math.round((local.x / SPAN + 0.5) * (nx - 1));
    const row = Math.round((-local.z / SPAN + 0.5) * (ny - 1));
    const index = col >= 0 && col < nx && row >= 0 && row < ny ? row * nx + col : null;
    if (index !== lastProbe.current) { lastProbe.current = index; onProbe?.(index); }
  };
  const u0 = () => { /* snap the wave origin on entry so it does not slide in from far away */ material.uniforms.uCursor.value.copy(target.current); };
  const leave = () => { hovering.current = false; lastProbe.current = null; onProbe?.(null); };

  return <group ref={group}>
    <points geometry={geometry} material={material} frustumCulled={false} />
    <mesh rotation-x={-Math.PI / 2} position-y={0.12} onPointerMove={move} onPointerOut={leave}>
      <planeGeometry args={[SPAN * 1.04, SPAN * 1.04]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
    <gridHelper args={[SPAN * 1.1, 22, '#1d5a3c', '#0f2b1f']} position-y={-0.02} />
  </group>;
}

/** Holographic dot-matrix heatmap of one grid layer. Transparent canvas so the Moon stays visible behind it. */
export function DotField(props: DotFieldProps) {
  return <Canvas className="dot-field-canvas" resize={{ offsetSize: true }} dpr={[1, 2]} gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
    camera={{ position: [0, 1.55, 2.05], fov: 42, near: 0.05, far: 20 }} onCreated={({ camera }) => camera.lookAt(0, 0.05, 0)}>
    <Field {...props} />
  </Canvas>;
}
