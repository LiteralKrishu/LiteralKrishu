'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  CanvasTexture,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  MathUtils,
  MeshStandardMaterial,
  Object3D,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { ST } from '../content';
import { desk, reducedMotion, setDesk } from '../store';
import { FLOOR_Y, LAB } from './world';

const active = () => desk.station === ST.lab && !desk.inspect;
const steel = new MeshStandardMaterial({ color: '#bfc2c0', roughness: 0.34, metalness: 0.68 });
function railTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b7b9b5';
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#30352f';
  g.font = '13px monospace';
  for (let i = 0; i <= 50; i++) {
    const x = 6 + i * 10;
    g.fillRect(x, 0, 1.6, i % 5 ? 12 : 24);
    if (i % 5 === 0) g.fillText(String(i), x, 42);
  }
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function Caliper() {
  const x0 = LAB.x + 1.55,
    z0 = LAB.z - 3.39;
  const slider = useRef<Group>(null);
  const grab = useRef<{ id: number; screen: number; start: number } | null>(null);
  const rail = useMemo(railTexture, []);
  const display = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 100;
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    return { ctx: c.getContext('2d')!, map, last: '' };
  }, []);
  const animationTime = useRef(0);
  const buttons = useRef<(Group | null)[]>([]),
    times = useRef([-2, -2, -2]);
  useEffect(
    () => () => {
      rail.dispose();
      display.map.dispose();
    },
    [display, rail]
  );
  useFrame((state, dt) => {
    const group = slider.current;
    if (!group || Math.abs(desk.s - ST.lab) > 0.75) return;
    animationTime.current = state.clock.elapsedTime;
    group.position.x = MathUtils.damp(group.position.x, desk.caliper * 0.026, 14, dt);
    const value = desk.caliperOn
      ? ((group.position.x / 0.026 - desk.caliperZero) / (desk.inches ? 25.4 : 1)).toFixed(
          desk.inches ? 2 : 1
        ) + (desk.inches ? ' in' : ' mm')
      : '';
    if (display.last !== value) {
      const ctx = display.ctx;
      ctx.fillStyle = '#bbc3ad';
      ctx.fillRect(0, 0, 256, 100);
      ctx.fillStyle = '#243229';
      ctx.font = 'bold 46px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(value, 128, 62);
      display.map.needsUpdate = true;
      display.last = value;
    }
    buttons.current.forEach((button, i) => {
      if (button)
        button.position.y =
          0.197 -
          Math.sin(Math.min(1, (state.clock.elapsedTime - times.current[i]) / 0.22) * Math.PI) * 0.022;
    });
  });
  const release = (e: ThreeEvent<PointerEvent>) => {
    if (e.pointerId !== grab.current?.id) return;
    e.stopPropagation();
    grab.current = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
    setDesk({ cursor: '' });
  };
  return (
    <group position={[x0, FLOOR_Y + 0.05, z0]}>
      <mesh position-x={1.16} castShadow material={steel}>
        <boxGeometry args={[3.05, 0.07, 0.2]} />
      </mesh>
      <mesh position={[1.16, 0.037, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.05, 0.2]} />
        <meshStandardMaterial map={rail} />
      </mesh>
      <mesh position={[-0.3, 0, 0.19]} castShadow material={steel}>
        <boxGeometry args={[0.12, 0.11, 0.57]} />
      </mesh>
      <group ref={slider} position-x={desk.caliper * 0.026}>
        <mesh position-z={0.19} castShadow material={steel}>
          <boxGeometry args={[0.12, 0.12, 0.57]} />
        </mesh>
        <mesh
          position={[0.21, 0.1, 0]}
          castShadow
          onPointerOver={() => {
            if (active()) setDesk({ cursor: 'Slide' });
          }}
          onPointerOut={() => {
            if (!grab.current && desk.cursor === 'Slide') setDesk({ cursor: '' });
          }}
          onPointerDown={(e) => {
            if (!active()) return;
            e.stopPropagation();
            grab.current = { id: e.pointerId, screen: e.clientX, start: desk.caliper };
            (e.target as Element).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== grab.current?.id) return;
            e.stopPropagation();
            setDesk({
              caliper:
                Math.round(
                  MathUtils.clamp(grab.current.start + (e.clientX - grab.current.screen) * 0.48, 0, 60) * 2
                ) / 2,
            });
          }}
          onPointerCancel={release}
          onPointerUp={release}
        >
          <boxGeometry args={[0.84, 0.16, 0.52]} />
          <meshStandardMaterial color="#28322f" roughness={0.58} />
        </mesh>
        <mesh position={[0.2, 0.184, -0.07]} rotation-x={-Math.PI / 2} raycast={() => {}}>
          <planeGeometry args={[0.68, 0.22]} />
          <meshBasicMaterial map={display.map} toneMapped={false} />
        </mesh>
        {['#aa584c', '#ead59a', '#6d9fbb'].map((color, i) => (
          <group
            key={color}
            ref={(o) => {
              buttons.current[i] = o;
            }}
            position={[-0.03 + i * 0.22, 0.197, 0.15]}
          >
            <mesh
              onPointerDown={(e) => {
                if (active()) e.stopPropagation();
              }}
              onClick={(e) => {
                if (!active() || e.delta > 5) return;
                e.stopPropagation();
                times.current[i] = animationTime.current;
                if (i === 0) setDesk({ caliperOn: !desk.caliperOn });
                else if (i === 1) setDesk({ caliperZero: desk.caliper });
                else setDesk({ inches: !desk.inches });
              }}
            >
              <cylinderGeometry args={[0.067, 0.067, 0.027, 12]} />
              <meshStandardMaterial color={color} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

const up = new Vector3(0, 1, 0);
const cableGeometry = new CylinderGeometry(0.026, 0.026, 1, 8);
const segments = 18;
const socket = new Vector3(3.9, 0.19, 2.33);
const loose = new Vector3(2.9, 0.12, 3.0);
function PatchLead() {
  const cable = useRef<InstancedMesh>(null),
    tip = useRef<Group>(null);
  const wire = useRef<MeshStandardMaterial>(null);
  const led = useRef<MeshStandardMaterial>(null);
  const rig = useMemo(() => {
    const anchor = new Vector3(5.45, 0.11, 3.35);
    const nodes = Array.from({ length: segments + 1 }, (_, i) => anchor.clone().lerp(loose, i / segments));
    return {
      nodes,
      previous: nodes.map((n) => n.clone()),
      anchor,
      hand: loose.clone(),
      dir: new Vector3(),
      pose: new Object3D(),
    };
  }, []);
  const dragging = useRef<number | null>(null),
    hover = useRef(false);
  const still = useMemo(reducedMotion, []);
  useEffect(() => {
    cable.current?.instanceMatrix.setUsage(DynamicDrawUsage);
  }, []);
  useFrame((_, dt) => {
    if (Math.abs(desk.s - ST.lab) > 0.8 || !cable.current || !tip.current) return;
    const target = dragging.current !== null ? rig.hand : desk.plugged ? socket : loose;
    const { nodes, previous, dir } = rig;
    nodes[0].copy(rig.anchor);
    nodes[segments].lerp(target, still ? 1 : 1 - Math.exp(-dt * 22));
    // Keep adjacent pieces joined as the loose end follows the hand and settles onto the mat.
    const step = Math.min(dt, 1 / 30);
    for (let i = 1; i < segments; i++) {
      dir.subVectors(nodes[i], previous[i]).multiplyScalar(Math.exp(-step * 10));
      previous[i].copy(nodes[i]);
      nodes[i].add(dir);
      nodes[i].y = Math.max(0.055, nodes[i].y - 9.81 * step * step);
    }
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < segments; i++) {
        const a = nodes[i],
          b = nodes[i + 1];
        dir.subVectors(b, a);
        const length = dir.length();
        if (!length) continue;
        dir.multiplyScalar(((length - 0.19) / length) * (i === 0 || i === segments - 1 ? 1 : 0.5));
        if (i > 0) {
          a.add(dir);
          a.y = Math.max(0.055, a.y);
        }
        if (i + 1 < segments) {
          b.sub(dir);
          b.y = Math.max(0.055, b.y);
        }
      }
    }
    for (let i = 0; i < segments; i++) {
      const a = nodes[i],
        b = nodes[i + 1];
      dir.subVectors(b, a);
      rig.pose.position.addVectors(a, b).multiplyScalar(0.5);
      rig.pose.scale.set(1, dir.length() + 0.015, 1);
      rig.pose.quaternion.setFromUnitVectors(up, dir.normalize());
      rig.pose.updateMatrix();
      cable.current.setMatrixAt(i, rig.pose.matrix);
    }
    cable.current.instanceMatrix.needsUpdate = true;
    tip.current.position.copy(nodes[segments]);
    if (wire.current)
      wire.current.emissiveIntensity = MathUtils.damp(
        wire.current.emissiveIntensity,
        hover.current ? 0.45 : 0,
        14,
        dt
      );
    if (led.current)
      led.current.emissiveIntensity = MathUtils.damp(
        led.current.emissiveIntensity,
        desk.plugged ? 3 : 0,
        14,
        dt
      );
  });
  const end = (e: ThreeEvent<PointerEvent>) => {
    if (dragging.current !== e.pointerId) return;
    e.stopPropagation();
    const near = Math.hypot(rig.hand.x - socket.x, rig.hand.z - socket.z) < 0.46;
    setDesk({ plugged: e.type !== 'pointercancel' && near, cursor: '' });
    dragging.current = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
  };
  return (
    <group position={[LAB.x, FLOOR_Y, LAB.z]}>
      <mesh position={[4.2, 0.065, 2.35]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.13, 0.78]} />
        <meshStandardMaterial color="#d8d6c5" />
      </mesh>
      <mesh position={socket.toArray()}>
        <cylinderGeometry args={[0.12, 0.12, 0.09, 16]} />
        <meshStandardMaterial color="#263231" />
      </mesh>
      <mesh position={[4.47, 0.19, 2.32]}>
        <sphereGeometry args={[0.087, 12, 8]} />
        <meshStandardMaterial ref={led} color="#48725c" emissive="#71ffa1" emissiveIntensity={0} />
      </mesh>
      <instancedMesh ref={cable} args={[cableGeometry, undefined, segments]} frustumCulled={false} castShadow>
        <meshStandardMaterial ref={wire} color="#ae4437" emissive="#b43e23" emissiveIntensity={0} />
      </instancedMesh>
      <group ref={tip} position={loose.toArray()}>
        <mesh
          castShadow
          onPointerOver={() => {
            if (active()) {
              hover.current = true;
              setDesk({ cursor: 'Patch lead' });
            }
          }}
          onPointerOut={() => {
            hover.current = false;
            if (dragging.current === null && desk.cursor === 'Patch lead') setDesk({ cursor: '' });
          }}
          onPointerDown={(e) => {
            if (!active()) return;
            e.stopPropagation();
            dragging.current = e.pointerId;
            rig.hand.copy(rig.nodes[segments]);
            setDesk({ plugged: false, cursor: 'Drop on socket' });
            (e.target as Element).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragging.current !== e.pointerId) return;
            e.stopPropagation();
            const t = (FLOOR_Y + 0.2 - e.ray.origin.y) / e.ray.direction.y;
            rig.hand.copy(e.ray.direction).multiplyScalar(t).add(e.ray.origin).sub(LAB);
            rig.hand.x = MathUtils.clamp(rig.hand.x, 2.4, 5.5);
            rig.hand.z = MathUtils.clamp(rig.hand.z, 1.2, 3.6);
          }}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <boxGeometry args={[0.2, 0.17, 0.34]} />
          <meshStandardMaterial color="#343634" />
        </mesh>
      </group>
    </group>
  );
}

export default function BenchTools() {
  return (
    <>
      <Caliper />
      <PatchLead />
    </>
  );
}
