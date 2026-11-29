'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  BallCollider, CuboidCollider, RigidBody, useBeforePhysicsStep, type RapierRigidBody,
} from '@react-three/rapier';
import { BoxGeometry, Euler, MathUtils, MeshStandardMaterial, Object3D, Quaternion, ShaderMaterial, SphereGeometry, Vector2, Vector3, type SpotLight } from 'three';
import { sfx } from '../audio';
import { ST, type LabKind } from '../content';
import { desk, setDesk, useDesk } from '../store';
import { matTexture, tileTexture } from '../textures';
import { FLOOR_Y, LAB } from './world';
import BenchTools from './BenchTools';
import { CursorBall, makeStir } from './CursorBall';

const MAT = { w: 11, d: 7.4 };
const pointer = makeStir();

function inspectPrint(kind: LabKind, event: ThreeEvent<MouseEvent>) {
  if (desk.station !== ST.lab || event.delta > 5) return;
  event.stopPropagation();
  setDesk({ inspect: kind, cursor: '' });
}

/** Spring Type: letter tiles in zero gravity, sprung back to their slots. */
function SpringType() {
  const letters = useMemo(() => [['K', 5], ['R', 1], ['I', 1], ['S', 1], ['H', 4], ['U', 1]] as const, []);
  const refs = useRef<(RapierRigidBody | null)[]>([]);
  const homes = useMemo(() => letters.map((_, i) => new Vector3(LAB.x - 1.5 + i * 0.98, FLOOR_Y + 0.55, LAB.z - 2.4)), [letters]);
  const geometry = useMemo(() => new BoxGeometry(0.8, 0.26, 0.8), []);
  const materials = useMemo(() => {
    const side = new MeshStandardMaterial({ color: '#d9cdb6', roughness: 0.6 });
    return letters.map(([l, n]) => [side, side, new MeshStandardMaterial({ map: tileTexture(l, n), roughness: 0.55 }), side, side, side]);
  }, [letters]);
  const inv = useMemo(() => new Quaternion(), []);

  useBeforePhysicsStep((world) => {
    const dt = world.timestep;
    refs.current.forEach((b, i) => {
      if (!b) return;
      const p = b.translation(), v = b.linvel(), h = homes[i];
      // Under-damped spring (k=40, c=5) so tiles wobble home.
      b.setLinvel({ x: v.x + ((h.x - p.x) * 40 - v.x * 5) * dt, y: v.y + ((h.y - p.y) * 40 - v.y * 5) * dt, z: v.z + ((h.z - p.z) * 40 - v.z * 5) * dt }, true);
      const r = b.rotation();
      inv.set(-r.x, -r.y, -r.z, r.w); // rotation still needed to reach upright
      if (inv.w < 0) inv.set(-inv.x, -inv.y, -inv.z, -inv.w);
      const w = b.angvel();
      b.setAngvel({ x: w.x + (2 * inv.x * 30 - w.x * 4) * dt, y: w.y + (2 * inv.y * 30 - w.y * 4) * dt, z: w.z + (2 * inv.z * 30 - w.z * 4) * dt }, true);
    });
  });

  return (
    <>
      {letters.map(([l], i) => (
        <RigidBody key={l + i} ref={(b) => { refs.current[i] = b; }} position={homes[i].toArray()} gravityScale={0} colliders={false}>
          <CuboidCollider args={[0.4, 0.13, 0.4]} restitution={0.3} />
          <mesh onClick={(e) => inspectPrint('spring-type', e)} geometry={geometry} material={materials[i]} castShadow receiveShadow />
        </RigidBody>
      ))}
    </>
  );
}

/** Block Stack: a seven-layer tower that can be rebuilt from the Lab panel. */
function BlockStack() {
  const reset = useDesk((d) => d.labReset);
  const refs = useRef<(RapierRigidBody | null)[]>([]);
  const layout = useMemo(() => {
    const out: { p: [number, number, number]; r: [number, number, number] }[] = [];
    const base = new Vector3(LAB.x + 3.75, FLOOR_Y + 0.151, LAB.z + 0.3);
    for (let l = 0; l < 7; l++) {
      for (let k = -1; k <= 1; k++) {
        const along = l % 2 === 0;
        out.push({ p: [base.x + (along ? 0 : k * 0.52), base.y + l * 0.302, base.z + (along ? k * 0.52 : 0)], r: [0, along ? 0 : Math.PI / 2, 0] });
      }
    }
    return out;
  }, []);
  const geometry = useMemo(() => new BoxGeometry(1.5, 0.3, 0.5), []);
  const woods = useMemo(() => ['#c9a47e', '#bf9a72', '#d1ae88'].map((color) => new MeshStandardMaterial({ color, roughness: 0.7 })), []);

  useEffect(() => {
    if (!reset) return;
    const q = new Quaternion(), e = new Euler();
    refs.current.forEach((b, i) => {
      if (!b) return;
      const { p, r } = layout[i];
      b.setTranslation({ x: p[0], y: p[1], z: p[2] }, true);
      b.setRotation(q.setFromEuler(e.set(...r)), true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    });
  }, [reset, layout]);

  return (
    <>
      {layout.map((b, i) => (
        <RigidBody key={i} ref={(r) => { refs.current[i] = r; }} position={b.p} rotation={b.r} colliders={false}>
          <CuboidCollider args={[0.75, 0.15, 0.25]} friction={0.8} />
          <mesh onClick={(e) => inspectPrint('block-stack', e)} geometry={geometry} material={woods[i % 3]} castShadow receiveShadow />
        </RigidBody>
      ))}
    </>
  );
}

const sheetVertex = /* glsl */ `
uniform float uTime;
uniform vec2 uPointer;
uniform float uPress;
varying vec3 vWorld;
varying float vHeight;

// 3D simplex noise, Ashima Arts / Stefan Gustavson (MIT).
vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 1.0 / 7.0;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

void main() {
  vec3 p = position;
  float h = snoise(vec3(p.xy * 0.9, uTime * 0.22)) * 0.16 + snoise(vec3(p.xy * 2.4, uTime * 0.4)) * 0.045;
  float d = distance(p.xy, uPointer);
  h -= uPress * 0.3 * exp(-d * d * 3.0) * (0.65 + 0.35 * sin(d * 12.0 - uTime * 5.0));
  p.z += h;
  vHeight = h;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const sheetFragment = /* glsl */ `
uniform vec3 uLight;
varying vec3 vWorld;
varying float vHeight;
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
  float diffuse = max(dot(n, normalize(uLight)), 0.0);
  vec3 base = mix(vec3(0.62, 0.7, 0.78), vec3(0.98, 0.92, 0.84), smoothstep(-0.18, 0.16, vHeight));
  float rim = pow(1.0 - max(dot(n, normalize(cameraPosition - vWorld)), 0.0), 3.0);
  gl_FragColor = vec4(base * (0.22 + 0.85 * diffuse) + rim * vec3(0.55, 0.75, 1.0) * 0.45, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Noise Sheet: vertex-shader displacement with a cursor ripple. */
function NoiseSheet() {
  const size = useMemo(() => new Vector2(3.8, 2.2), []);
  const material = useMemo(() => new ShaderMaterial({
    vertexShader: sheetVertex,
    fragmentShader: sheetFragment,
    uniforms: { uTime: { value: 0 }, uPointer: { value: new Vector2(99, 99) }, uPress: { value: 0 }, uLight: { value: new Vector3(0.4, 1, 0.5) } },
  }), []);
  const pressing = useRef(false);
  useFrame((state, dt) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uPress.value = MathUtils.damp(material.uniforms.uPress.value, pressing.current ? 1 : 0, 6, dt);
  });
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!e.uv) return;
    pressing.current = true;
    material.uniforms.uPointer.value.set((e.uv.x - 0.5) * size.x, (e.uv.y - 0.5) * size.y);
  };
  return (
    <mesh onClick={(e) => inspectPrint('noise-sheet', e)} material={material} position={[LAB.x + 0.7, FLOOR_Y + 0.32, LAB.z + 1.3]} rotation-x={-Math.PI / 2} onPointerMove={move} onPointerOut={() => { pressing.current = false; }}>
      <planeGeometry args={[size.x, size.y, 168, 96]} />
    </mesh>
  );
}

const ballGeometry = new SphereGeometry(0.28, 32, 16);
const steel = new MeshStandardMaterial({ color: '#d8dde2', metalness: 1, roughness: 0.22 });

export default function Lab() {
  const mat = useMemo(matTexture, []);
  const light = useRef<SpotLight>(null);
  const target = useMemo(() => { const o = new Object3D(); o.position.copy(LAB); return o; }, []);
  const reset = useDesk((d) => d.labReset);
  const [balls, setBalls] = useState<{ id: number; x: number; z: number }[]>([]);
  useEffect(() => { if (reset) setBalls([]); }, [reset]);

  // Light sweep: the lamp slides across the mat as the camera arrives, and away as it leaves.
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    l.intensity = MathUtils.clamp(1 - Math.abs(desk.s - ST.lab) * 1.1, 0, 1) * 4.2;
    l.position.x = LAB.x + MathUtils.clamp((desk.s - ST.lab) * 14, -9, 9);
  });

  const inBounds = (p: Vector3) => Math.abs(p.x - LAB.x) < MAT.w / 2 - 0.4 && Math.abs(p.z - LAB.z) < MAT.d / 2 - 0.4;
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    pointer.active = inBounds(e.point);
    pointer.p.copy(e.point);
    if (desk.station === ST.lab && desk.cursor !== 'Play') setDesk({ cursor: 'Play' });
  };
  const onOut = () => { pointer.active = false; if (desk.cursor === 'Play') setDesk({ cursor: '' }); };
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (desk.station !== ST.lab || !inBounds(e.point)) return;
    pointer.lastDrop = performance.now();
    sfx.drop();
    setBalls((list) => [...list.slice(-5), { id: pointer.lastDrop, x: e.point.x, z: e.point.z }]);
  };

  return (
    <>
      <mesh position={[LAB.x, FLOOR_Y + 0.004, LAB.z]} rotation-x={-Math.PI / 2} receiveShadow onPointerMove={onMove} onPointerOut={onOut} onPointerDown={onDown}>
        <planeGeometry args={[MAT.w, MAT.d]} />
        <meshStandardMaterial map={mat} roughness={0.8} />
      </mesh>
      <primitive object={target} />
      <spotLight ref={light} position={[LAB.x, 10, LAB.z + 3]} target={target} angle={0.55} penumbra={0.6} decay={0} intensity={0} color="#e4ecff" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <CursorBall stir={pointer} home={LAB} />
      <BenchTools />
      <SpringType />
      <BlockStack />
      <NoiseSheet />
      {balls.map((b) => (
        <RigidBody key={b.id} position={[b.x, FLOOR_Y + 4.5, b.z]} colliders={false} linearVelocity={[0, -3, 0]}>
          <BallCollider args={[0.28]} density={8} restitution={0.25} friction={0.6} />
          <mesh geometry={ballGeometry} material={steel} castShadow />
        </RigidBody>
      ))}
    </>
  );
}
