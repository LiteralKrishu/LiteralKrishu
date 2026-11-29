'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { addAfterEffect, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CanvasTexture, Group, MathUtils, MeshBasicMaterial, Plane, SRGBColorSpace, Vector3 } from 'three';
import { sfx } from '../audio';
import { ST } from '../content';
import { paperEase } from '../motion';
import { gust } from '../select';
import { desk, reducedMotion, setDesk, useDesk } from '../store';
import { SLAB } from './world';

type Exposure = { id: number; x: number; y: number; worldX: number; worldZ: number };
type Shot = { time: number; texture: CanvasTexture; x: number; z: number };
export function meterDesk(event: ThreeEvent<PointerEvent>) {
  if (event.button || !event.isPrimary) return;
  window.dispatchEvent(
    new CustomEvent<Exposure>('desk-meter', {
      detail: {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        worldX: event.point.x,
        worldZ: event.point.z,
      },
    })
  );
}

const paperPlane = new Plane(new Vector3(0, 1, 0), -0.48);
function DevelopedPrint({ shot, slot }: { shot: Shot; slot: number }) {
  const frame = useRef<Group>(null),
    emulsion = useRef<MeshBasicMaterial>(null);
  const { camera, raycaster } = useThree();
  const target = useMemo(
    () => new Vector3(-1.8 + slot * 1.28, 0.055 + slot * 0.02, 2.2 + (slot % 2) * 0.24),
    [slot]
  );
  const hit = useMemo(() => new Vector3(), []);
  const holding = useRef<number | null>(null),
    development = useRef(0),
    flight = useRef(0);
  const still = useMemo(reducedMotion, []);
  useEffect(() => () => shot.texture.dispose(), [shot.texture]);
  useFrame((state, dt) => {
    const group = frame.current;
    if (!group) return;
    flight.current += dt;
    const t = still ? 1 : Math.min(1, flight.current / 1.7164);
    if (holding.current !== null) {
      raycaster.setFromCamera(state.pointer, camera);
      if (raycaster.ray.intersectPlane(paperPlane, hit)) {
        hit.x = MathUtils.clamp(hit.x, -SLAB.innerW / 2 + 1, SLAB.innerW / 2 - 1);
        hit.z = MathUtils.clamp(hit.z, -SLAB.innerD / 2 + 1, SLAB.innerD / 2 - 1);
        development.current += Math.min(3 * dt, target.distanceTo(hit) * 0.12);
        target.copy(hit);
      }
    } else target.y = 0.06 + slot * 0.02;
    const eased = paperEase(t);
    if (t < 1) {
      group.position.set(
        MathUtils.lerp(shot.x, target.x, eased),
        target.y + Math.sin(Math.PI * t) * 1.1,
        MathUtils.lerp(shot.z, target.z, eased)
      );
    } else group.position.lerp(target, still ? 1 : 1 - Math.exp(-dt * 18));
    group.rotation.y = -0.12 + slot * 0.11;
    development.current += dt;
    if (emulsion.current) emulsion.current.opacity = still ? 0 : Math.max(0, 1 - development.current / 7.5);
  });
  const release = (e: ThreeEvent<PointerEvent>) => {
    if (holding.current !== e.pointerId) return;
    holding.current = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
    setDesk({ cursor: '' });
  };
  return (
    <group ref={frame} position={[shot.x, 0.4, shot.z]}>
      <mesh
        castShadow
        receiveShadow
        onPointerDown={(e) => {
          if (desk.station !== ST.top || desk.selected) return;
          e.stopPropagation();
          holding.current = e.pointerId;
          (e.target as Element).setPointerCapture(e.pointerId);
          setDesk({ cursor: 'Shake to develop' });
        }}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <boxGeometry args={[1.38, 0.025, 1.62]} />
        <meshStandardMaterial color="#faf4e3" roughness={0.75} />
      </mesh>
      <group position={[0, 0.017, -0.09]} rotation-x={-Math.PI / 2}>
        <mesh raycast={() => {}}>
          <planeGeometry args={[1.2, 1.2]} />
          <meshBasicMaterial map={shot.texture} toneMapped={false} />
        </mesh>
        <mesh raycast={() => {}} position-z={0.002}>
          <planeGeometry args={[1.2, 1.2]} />
          <meshBasicMaterial ref={emulsion} color="#c8c1b3" transparent depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

export default function DeskCamera() {
  const gl = useThree((s) => s.gl);
  const home = useDesk((d) => d.station === ST.top && !d.selected);
  const [shots, setShots] = useState<Shot[]>([]);
  useEffect(() => {
    if (!home) return;
    let press: Exposure | null = null,
      since = 0,
      zoom = 2.1,
      locked = false;
    let timer: number | undefined, lock: number | undefined, meter: HTMLDivElement | undefined;
    let capture: (() => void) | undefined;
    const clear = () => {
      window.clearTimeout(timer);
      window.clearTimeout(lock);
      meter?.remove();
      meter = undefined;
      press = null;
      locked = false;
    };
    const side = () => (Math.min(innerWidth, innerHeight) * 0.42) / zoom;
    const position = () => {
      if (!meter || !press) return;
      meter.style.width = meter.style.height = side() + 'px';
      meter.style.left = press.x + 'px';
      meter.style.top = press.y + 'px';
    };
    const begin = (e: Event) => {
      clear();
      press = (e as CustomEvent<Exposure>).detail;
      since = performance.now();
      zoom = 2.1;
      timer = window.setTimeout(() => {
        meter = document.createElement('div');
        meter.className = 'desk-exposure';
        meter.textContent = 'Hold';
        document.body.append(meter);
        position();
      }, 170);
      lock = window.setTimeout(() => {
        locked = true;
        if (meter) {
          meter.dataset.locked = '';
          meter.textContent = 'Release shutter';
        }
      }, 1000);
    };
    const move = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      if (!locked && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 24) {
        clear();
        return;
      }
      if (locked) {
        press.x = e.clientX;
        press.y = e.clientY;
        position();
      }
    };
    const wheel = (e: WheelEvent) => {
      if (!locked) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      zoom = MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.0015), 1.25, 3.4);
      position();
    };
    const release = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return;
      const point = press,
        size = side(),
        shoot = locked && e.type === 'pointerup';
      clear();
      if (!shoot) {
        if (e.type === 'pointerup' && performance.now() - since < 360) {
          gust(point.worldX, point.worldZ, 3.6, 2.4);
          sfx.whoosh();
        }
        return;
      }
      sfx.thunk();
      if (!reducedMotion()) {
        const flash = document.createElement('div');
        flash.className = 'desk-camera-flash';
        flash.setAttribute('aria-hidden', 'true');
        document.body.append(flash);
        const fade = flash.animate(
          [{ opacity: 0 }, { opacity: 0.78, offset: 0.05 }, { opacity: 0.42, offset: 0.24 }, { opacity: 0 }],
          { duration: 640, easing: 'cubic-bezier(.2,0,.4,1)' }
        );
        fade.onfinish = () => flash.remove();
      }
      capture?.();
      capture = addAfterEffect(() => {
        capture?.();
        capture = undefined;
        const source = gl.domElement,
          rect = source.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const film = document.createElement('canvas');
        film.width = film.height = 512;
        const ctx = film.getContext('2d');
        if (!ctx) return;
        const ratio = source.width / rect.width;
        const x = MathUtils.clamp(point.x - rect.left - size / 2, 0, Math.max(0, rect.width - size));
        const y = MathUtils.clamp(point.y - rect.top - size / 2, 0, Math.max(0, rect.height - size));
        ctx.drawImage(source, x * ratio, y * ratio, size * ratio, size * ratio, 0, 0, 512, 512);
        const texture = new CanvasTexture(film);
        texture.colorSpace = SRGBColorSpace;
        const shot = { time: performance.now(), texture, x: point.worldX, z: point.worldZ };
        setShots((old) => [...old.slice(-2), shot]);
      });
    };
    window.addEventListener('desk-meter', begin);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', clear);
    window.addEventListener('wheel', wheel, { passive: false, capture: true });
    return () => {
      clear();
      capture?.();
      window.removeEventListener('desk-meter', begin);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', clear);
      window.removeEventListener('wheel', wheel, true);
    };
  }, [gl, home]);
  return (
    <group visible={home}>
      {shots.map((shot, i) => (
        <DevelopedPrint key={shot.time} shot={shot} slot={i} />
      ))}
    </group>
  );
}
