'use client';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { desk } from '../store';
import { insideWell, SLAB, WELL } from './world';

const plane = new PlaneGeometry(1, 1);

/** Short-range, soft contact shade. The sun casts the longer shadow from the actual curved sheet. */
export default function PrintShadow({ print, width, depth }: { print: RefObject<Mesh>; width: number; depth: number }) {
  const shadow = useRef<Mesh>(null);
  const material = useMemo(() => new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      footprint: { value: new Vector2() }, softness: { value: 0 }, opacity: { value: 0 },
      recessed: { value: false }, onPlug: { value: false },
    },
    vertexShader: `
      varying vec2 localPoint;
      varying vec2 deskPoint;
      void main() {
        localPoint = position.xy;
        vec4 p = modelMatrix * vec4(position, 1.);
        deskPoint = p.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 localPoint;
      varying vec2 deskPoint;
      uniform vec2 footprint;
      uniform float softness, opacity;
      uniform bool recessed, onPlug;
      void main() {
        if (abs(deskPoint.x) > ${(SLAB.innerW / 2).toFixed(3)} || abs(deskPoint.y) > ${(SLAB.innerD / 2).toFixed(3)}) discard;
        vec2 lip = abs(deskPoint - vec2(${WELL.x}, ${WELL.z})) - vec2(${WELL.w / 2 - 0.16}, ${WELL.d / 2 - 0.16});
        bool inside = length(max(lip, 0.0)) + min(max(lip.x, lip.y), 0.0) < 0.16;
        if (recessed && inside != onPlug) discard;
        vec2 q = abs(localPoint) - footprint;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        gl_FragColor = vec4(0.024, 0.018, 0.013, opacity * (1.0 - smoothstep(-softness, softness, d)));
        #include <colorspace_fragment>
      }`,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const mesh = shadow.current, paper = print.current;
    if (!mesh || !paper) return;
    const p = paper.position;
    mesh.visible = paper.visible && Math.abs(p.x) < SLAB.w / 2 && Math.abs(p.z) < SLAB.d / 2;
    if (!mesh.visible) return;
    const onPlug = insideWell(p.x, p.z);
    const receiver = onPlug ? desk.wellFloorY : 0;
    const height = Math.max(0, p.y - receiver);
    const u = material.uniforms;
    mesh.position.set(p.x - 0.07 * height - 0.030, receiver + 0.003, p.z + 0.10 * height + 0.039);
    mesh.rotation.set(-Math.PI / 2, 0, paper.rotation.y);
    const w = width * paper.scale.x, d = depth * paper.scale.x;
    const spread = 0.095 + height * 0.35;
    mesh.scale.set(w + spread * 2, d + spread * 2, 1);
    u.footprint.value.set(w / (2 * mesh.scale.x), d / (2 * mesh.scale.y));
    u.softness.value = spread / mesh.scale.x;
    u.opacity.value = 0.46 * Math.exp(-height * 2.5);
    u.onPlug.value = onPlug;
    u.recessed.value = desk.wellFloorY < -0.02;
  });
  return <mesh ref={shadow} geometry={plane} material={material} raycast={() => {}} />;
}
