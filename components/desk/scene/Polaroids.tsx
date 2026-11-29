'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  AdditiveBlending,
  DoubleSide,
  Euler,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Plane,
  Quaternion,
  ShaderChunk,
  Vector2,
  Vector3,
  type MeshBasicMaterial,
} from 'three';
import { sfx } from '../audio';
import { paperEase, timing } from '../motion';
import { ST, work, type WorkItem } from '../content';
import { closeProject, registerGust, select } from '../select';
import { desk, images, reducedMotion, setDesk } from '../store';
import { coverCanvas, polaroidTexture, softEdgeTexture } from '../textures';
import { SLAB, WELL } from './world';
import PrintShadow from './PrintShadow';
import { makePaperSurface } from './PaperSurface';
import {
  advanceWind,
  dockDistance,
  homePose,
  movePaper,
  placePaper,
  PAPER_REST_Y,
  makePaper,
  PAPER_HEIGHT as D,
  PAPER_WIDTH as W,
  windImpulse,
  type Paper,
} from './paperPhysics';

const carryHeight = 0.94;

type Field = { papers: Paper[]; held: Paper | null };
type Pose = 'home' | 'grid' | 'seat' | 'away';
function poseFor(slug: string): Pose {
  if (desk.selected) return desk.selected === slug ? 'seat' : 'away';
  return Math.abs(desk.s - ST.work) < 0.5 ? 'grid' : 'home';
}

function gridPose(i: number, count: number, wide: boolean, out: Vector3) {
  const columns = wide ? count : Math.ceil(count / 2);
  out.set(
    ((i % columns) - (columns - 1) / 2) * (wide ? 11.25 / count : W + 0.3),
    0.18,
    wide ? 0 : (Math.floor(i / columns) - 0.5) * (D + 0.4)
  );
}

function printMaterial(cover: HTMLCanvasElement, item: WorkItem) {
  const map = polaroidTexture(cover, item.title, item.slug);
  const material = new MeshStandardMaterial({ map, roughness: 0.66, side: DoubleSide });
  const preview = { value: 0 },
    time = { value: 0 };
  // Give the existing stills a moving crop. The paper border and the caption stay registered.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paperPreview = preview;
    shader.uniforms.paperTime = time;
    shader.fragmentShader = 'uniform float paperPreview;\nuniform float paperTime;\n' + shader.fragmentShader;
    const sample = ShaderChunk.map_fragment.replace(/\bvMapUv\b/g, 'photoUV');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec2 photoUV = vMapUv;
      vec2 lo = vec2(34.0/512.0, 136.0/614.0), hi = vec2(478.0/512.0, 580.0/614.0);
      if (paperPreview > 0.001 && all(greaterThan(photoUV,lo)) && all(lessThan(photoUV,hi))) {
        vec2 p = (photoUV-lo)/(hi-lo);
        vec2 centre = vec2(.5) + .13 * vec2(sin(paperTime*.65),cos(paperTime*.49));
        photoUV = lo + mix(p, centre + (p-centre)*.83, paperPreview)*(hi-lo);
      }
      ${sample}
    `
    );
  };
  return { material, preview, time, map };
}

type Grab = {
  id: number;
  mode: Pose;
  originYaw: number;
  startX: number;
  startY: number;
  offsetX: number;
  offsetZ: number;
  moved: number;
  targetX: number;
  targetZ: number;
  lastTime: number;
  leanX: number;
  leanZ: number;
  latched: boolean;
};

function Polaroid({
  item,
  index,
  field,
  cover,
}: {
  item: WorkItem;
  index: number;
  field: Field;
  cover: HTMLCanvasElement;
}) {
  const { gl, camera, raycaster, size } = useThree();
  const print = useRef<Mesh>(null);
  const p = field.papers[index];
  const start = useMemo(() => homePose(index), [index]);
  const surface = useMemo(makePaperSurface, []);
  const film = useMemo(() => printMaterial(cover, item), [cover, item]);
  const still = useMemo(reducedMotion, []);
  const tmp = useMemo(
    () => ({
      pointer: new Vector2(),
      plane: new Plane(new Vector3(0, 1, 0), 0),
      hit: new Vector3(),
      end: new Vector3(),
      q: new Quaternion(),
      e: new Euler(0, 0, 0, 'YXZ'),
    }),
    []
  );
  const animation = useMemo(
    () => ({
      mode: poseFor(item.slug),
      from: new Vector3(),
      rotation: new Quaternion(),
      age: Infinity,
      dwell: 0,
      hoverX: 0,
      hoverZ: 0,
      touch: false,
      settling: 0,
      releaseLift: 0,
      releasePitch: 0,
      releaseRoll: 0,
      releaseX: 0,
      releaseZ: 0,
    }),
    [item.slug]
  );
  const grab = useRef<Grab | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      cleanup.current?.();
      film.map.dispose();
      film.material.dispose();
      surface.geometry.dispose();
    },
    [film, surface]
  );

  function toPlane(x: number, y: number) {
    const rect = gl.domElement.getBoundingClientRect();
    tmp.pointer.set(((x - rect.left) * 2) / rect.width - 1, 1 - ((y - rect.top) * 2) / rect.height);
    raycaster.setFromCamera(tmp.pointer, camera);
    return raycaster.ray.intersectPlane(tmp.plane, tmp.hit);
  }

  function onDown(e: ThreeEvent<PointerEvent>) {
    const mesh = print.current,
      mode = poseFor(item.slug);
    if (
      !mesh ||
      !mesh.visible ||
      !desk.loaded ||
      desk.caseOpen ||
      desk.inspect ||
      mode === 'away' ||
      (!desk.selected && desk.s > 1.45)
    )
      return;
    e.stopPropagation();
    if (e.button !== 0 || !e.isPrimary || field.held) return;
    tmp.plane.constant = -mesh.position.y;
    const hit = toPlane(e.clientX, e.clientY);
    if (!hit) return;
    const g: Grab = {
      id: e.pointerId,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      moved: 0,
      originYaw: mesh.rotation.y,
      offsetX: hit.x - mesh.position.x,
      offsetZ: hit.z - mesh.position.z,
      targetX: mesh.position.x,
      targetZ: mesh.position.z,
      latched: mode === 'seat',
      lastTime: performance.now(),
      leanX: 0,
      leanZ: 0,
    };
    if (e.uv) surface.gripAt(e.uv.x, e.uv.y);
    grab.current = g;
    field.held = p;
    p.vx = p.vz = p.spin = 0;
    p.returning = false;
    p.lastWind = -Infinity;
    animation.age = Infinity;
    animation.settling = 0;
    desk.draggingPrint = mode !== 'seat';
    desk.overWell = g.latched;
    // Window listeners continue the drag if the browser transfers native capture.
    gl.domElement.setPointerCapture(e.pointerId);
    setDesk({ hovered: item.slug, cursor: 'Drop in the well' });
    sfx.paper();

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== g.id) return;
      const hit = toPlane(ev.clientX, ev.clientY);
      if (!hit) return;
      g.moved = Math.max(g.moved, Math.hypot(ev.clientX - g.startX, ev.clientY - g.startY));
      const rawX = hit.x - g.offsetX,
        rawZ = hit.z - g.offsetZ;
      const distance = dockDistance(rawX, rawZ, WELL);
      const latched = distance <= (g.latched ? 1.6 : 1);
      if (latched && !g.latched) sfx.tick();
      const x = latched ? WELL.x + (rawX - WELL.x) * 0.08 : rawX;
      const z = latched ? WELL.z + (rawZ - WELL.z) * 0.08 : rawZ;
      const now = performance.now(),
        dt = Math.max(1 / 90, (now - g.lastTime) / 1000);
      g.leanX = MathUtils.clamp(((z - g.targetZ) / dt) * 0.025, -0.12, 0.12);
      g.leanZ = MathUtils.clamp((-(x - g.targetX) / dt) * 0.025, -0.12, 0.12);
      g.targetX = x;
      g.targetZ = z;
      g.latched = latched;
      g.lastTime = now;
      desk.overWell = latched;
    };
    const finish = (cancelled: boolean, ev?: PointerEvent) => {
      if (ev && ev.pointerId !== g.id) return;
      if (ev && !cancelled) move(ev);
      cleanup.current?.();
      const tap = g.moved < 5;
      const current = print.current;
      const placedOnDesk = !cancelled && !tap && !g.latched;
      if ((g.mode === 'home' || g.mode === 'seat') && placedOnDesk) {
        placePaper(p, g.targetX, g.targetZ, field.papers, SLAB.innerW / 2, SLAB.innerD / 2);
      }
      if (current) {
        animation.settling = timing.lift;
        animation.releaseLift = current.position.y;
        animation.releaseX = current.position.x;
        animation.releaseZ = current.position.z;
        animation.releasePitch = current.rotation.x;
        animation.releaseRoll = current.rotation.z;
      }
      setDesk({ hovered: null, cursor: '' });
      if (cancelled) return;
      if (g.mode === 'seat') {
        if (tap || !g.latched) closeProject();
      } else if (tap || g.latched) select(item.slug);
      else sfx.paper();
    };
    const up = (ev: PointerEvent) => finish(false, ev);
    const abort = (ev: PointerEvent) => finish(true, ev);
    const abandon = () => finish(true);
    const escape = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopImmediatePropagation();
        abandon();
      }
    };
    const stopTouch = (ev: TouchEvent) => {
      if (ev.cancelable) ev.preventDefault();
    };
    const canvas = gl.domElement;
    cancel.current = abandon;
    cleanup.current = () => {
      grab.current = null;
      cancel.current = null;
      cleanup.current = null;
      field.held = null;
      desk.draggingPrint = desk.overWell = false;
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', abort, true);
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', abandon);
      canvas.removeEventListener('touchstart', stopTouch, true);
      canvas.removeEventListener('touchmove', stopTouch, true);
      if (canvas.hasPointerCapture(g.id)) canvas.releasePointerCapture(g.id);
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', abort, true);
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', abandon);
    canvas.addEventListener('touchstart', stopTouch, { capture: true, passive: false });
    canvas.addEventListener('touchmove', stopTouch, { capture: true, passive: false });
  }

  useFrame((_, delta) => {
    const mesh = print.current;
    if (!mesh) return;
    const dt = Math.min(0.06, delta),
      mode = poseFor(item.slug);
    if (
      grab.current &&
      (mode !== grab.current.mode || desk.caseOpen || desk.inspect || (!desk.selected && desk.s > 1.45))
    )
      cancel.current?.();
    const g = grab.current;
    const hovered = desk.hovered === item.slug && !animation.touch && !field.held && !desk.selected;
    animation.dwell = hovered ? animation.dwell + dt : 0;
    if (!g && animation.settling === 0) {
      const playing = !still && animation.dwell >= 0.14;
      film.preview.value = MathUtils.clamp(film.preview.value + (playing ? dt / 0.32 : -dt / 0.45), 0, 1);
      if (film.preview.value) film.time.value += dt;
      else film.time.value = 0;
    }
    if (mode !== animation.mode) {
      animation.mode = mode;
      animation.age = 0;
      animation.settling = 0;
      animation.from.copy(mesh.position);
      animation.rotation.copy(mesh.quaternion);
    }
    animation.age += dt;
    let yaw = p.yaw,
      pitch = 0,
      roll = 0,
      scale = 1;
    if (mode === 'grid') {
      gridPose(index, field.papers.length, size.width >= 900, tmp.end);
      yaw = Math.sin(index + 1) * 0.05;
      if (size.width >= 900) scale = Math.min(1, 10.3 / (field.papers.length * W));
      if (hovered && !still) {
        tmp.end.y += 0.2;
        pitch = animation.hoverZ * 0.32;
        roll = -animation.hoverX * 0.32;
      }
    } else if (mode === 'seat') {
      tmp.end.set(WELL.x, desk.wellFloorY + 0.027, WELL.z);
      yaw = 0;
    } else if (mode === 'away') {
      tmp.end.set(-14, 0.06 + index * 0.02, -1.2);
      yaw = -0.16 + index * 0.045;
    } else {
      const speed = Math.hypot(p.vx, p.vz);
      pitch = still ? 0 : MathUtils.clamp(p.vz * 0.055, -0.16, 0.16);
      roll = still ? 0 : MathUtils.clamp(-p.vx * 0.055, -0.16, 0.16);
      const clearance = (Math.abs(Math.sin(pitch)) * D) / 2 + (Math.abs(Math.sin(roll)) * W) / 2;
      tmp.end.set(p.x, PAPER_REST_Y + Math.max(clearance, Math.min(0.28, speed * 0.045)), p.z);
    }
    if (g) {
      yaw = g.latched ? 0 : g.originYaw;
      const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
      const dx = (SLAB.innerW - c * W - s * D) / 2, dz = (SLAB.innerD - s * W - c * D) / 2;
      const overDock = g.latched && Math.hypot(mesh.position.x - WELL.x, mesh.position.z - WELL.z) < 0.18;
      tmp.end.set(
        MathUtils.clamp(g.targetX, -dx, dx),
        overDock ? 0.18 : carryHeight,
        MathUtils.clamp(g.targetZ, -dz, dz)
      );
      const leanDecay = Math.exp(-Math.max(0, performance.now() - g.lastTime) / 100);
      pitch = still || g.latched ? 0 : 0.27 + g.leanX * leanDecay;
      roll = still || g.latched ? 0 : -0.14 + g.leanZ * leanDecay;
      const follow = still ? 1 : 1 - Math.exp(-dt * 22);
      mesh.position.y = MathUtils.lerp(mesh.position.y, tmp.end.y, follow);
      if (still || overDock || mesh.position.y > 0.65) {
        mesh.position.x = MathUtils.lerp(mesh.position.x, tmp.end.x, follow);
        mesh.position.z = MathUtils.lerp(mesh.position.z, tmp.end.z, follow);
      }
    } else if (animation.settling > 0) {
      animation.settling = still ? 0 : Math.max(0, animation.settling - dt);
      const t = 1 - animation.settling / timing.lift;
      const eased = paperEase(t);
      const relocating = mode === 'home' && Math.hypot(animation.releaseX - tmp.end.x, animation.releaseZ - tmp.end.z) > 0.06;
      const glide = relocating ? paperEase(MathUtils.clamp((t - 0.2) / 0.43, 0, 1)) : eased;
      const carry = Math.max(animation.releaseLift, carryHeight);
      const height = relocating
        ? MathUtils.lerp(animation.releaseLift, carry, paperEase(Math.min(1, t / 0.2)))
          + (tmp.end.y - carry) * paperEase(Math.max(0, (t - 0.63) / 0.37))
        : MathUtils.lerp(animation.releaseLift, tmp.end.y, eased);
      mesh.position.set(
        MathUtils.lerp(animation.releaseX, tmp.end.x, glide),
        height,
        MathUtils.lerp(animation.releaseZ, tmp.end.z, glide)
      );
      pitch = MathUtils.lerp(animation.releasePitch, pitch, eased);
      roll = MathUtils.lerp(animation.releaseRoll, roll, eased);
    } else {
      const delay = mode === 'seat' ? 0 : index * timing.stagger;
      const progress = still
        ? 1
        : MathUtils.clamp((animation.age - delay) / (mode === 'seat' ? timing.enter : timing.fly), 0, 1);
      mesh.position.lerpVectors(animation.from, tmp.end, paperEase(progress));
      if (progress < 1) mesh.position.y += Math.sin(progress * Math.PI) * (mode === 'seat' ? 0.85 : 0.38);
    }
    mesh.visible = mode !== 'away' || animation.age < timing.fly + index * timing.stagger;
    if (mesh.visible) {
      const floorY = mode === 'seat' ? desk.wellFloorY : 0;
      const rock = surface.update(mesh, dt, still, floorY);
      pitch += rock.x;
      roll += rock.y;
    }
    tmp.q.setFromEuler(tmp.e.set(pitch, yaw, roll, 'YXZ'));
    if (!g && animation.age < timing.fly && !still)
      tmp.q.slerp(animation.rotation, 1 - paperEase(Math.min(1, animation.age / timing.fly)));
    mesh.quaternion.slerp(tmp.q, still ? 1 : 1 - Math.exp(-dt * (g ? 13 : 18)));
    mesh.scale.setScalar(MathUtils.damp(mesh.scale.x, scale, still ? 1e5 : 12, dt));
    if (mode === 'home' && !g && animation.age >= timing.fly && !animation.settling) {
      mesh.rotation.y = p.yaw;
      // Actual orientation can lag a gust. Keep the lowest corner above the board throughout.
      mesh.updateMatrix();
      const m = mesh.matrix.elements;
      mesh.position.y = Math.max(mesh.position.y, PAPER_REST_Y + (Math.abs(m[1]) * W + Math.abs(m[9]) * D) / 2);
    }
  });
  return (
    <>
      <PrintShadow print={print} width={W} depth={D} />
      <mesh
        ref={print}
        name={'project-print-' + item.slug}
        geometry={surface.geometry}
        material={film.material}
        position={[start.x, PAPER_REST_Y, start.z]}
        rotation={[0, start.yaw, 0, 'YXZ']}
        castShadow
        receiveShadow
        onPointerDown={onDown}
        onPointerOver={(e) => {
          if (
            !e.object.visible ||
            field.held ||
            desk.caseOpen ||
            desk.inspect ||
            (!desk.selected && desk.s > 1.45)
          )
            return;
          e.stopPropagation();
          animation.touch = e.pointerType === 'touch';
          if (desk.hovered !== item.slug) sfx.tick();
          setDesk({ hovered: item.slug, cursor: 'Inspect' });
        }}
        onPointerMove={(e) => {
          if (e.uv) {
            animation.hoverX = e.uv.x * 2 - 1;
            animation.hoverZ = 1 - e.uv.y * 2;
          }
        }}
        onPointerOut={() => {
          if (!field.held && desk.hovered === item.slug) setDesk({ hovered: null, cursor: '' });
        }}
      />
    </>
  );
}
/** A light sweeping across the polaroid in the well, like a scanner reading it. */
function ScanLine() {
  const line = useRef<Mesh>(null);
  const glow = useRef<Mesh>(null);
  const reduce = useMemo(reducedMotion, []);
  const edge = useMemo(softEdgeTexture, []);
  useFrame(() => {
    const t = (performance.now() - desk.scanAt) / 1000;
    const on = !reduce && !!desk.selected && t > timing.enter && t < timing.enter + timing.scan;
    if (line.current) line.current.visible = on;
    if (glow.current) glow.current.visible = on;
    if (!on) return;
    const p = (t - timing.enter) / timing.scan; // down the well and back
    const z = WELL.z - WELL.d / 2 + 0.15 + (WELL.d - 0.3) * (p < 0.5 ? p * 2 : 2 - p * 2);
    const strength = Math.sin(p * Math.PI);
    for (const m of [line.current, glow.current]) {
      if (!m) continue;
      m.position.set(0, desk.wellFloorY + 0.063, z);
      (m.material as MeshBasicMaterial).opacity = strength * (m === line.current ? 1 : 0.4);
    }
  });
  return (
    <group position-x={WELL.x}>
      <mesh ref={line} rotation-x={-Math.PI / 2} visible={false}>
        <planeGeometry args={[WELL.w - 0.2, 0.035]} />
        <meshBasicMaterial
          color="#fffaf0"
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={glow} rotation-x={-Math.PI / 2} visible={false}>
        <planeGeometry args={[WELL.w, 0.6]} />
        <meshBasicMaterial
          color="#ffe6c4"
          alphaMap={edge}
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export default function Polaroids() {
  const covers = useMemo(() => work.map((w) => coverCanvas(w, w.photo ? images[w.photo] : undefined)), []);
  const field = useMemo<Field>(() => {
    const papers = work.map((_, i) => makePaper(i));
    return { papers, held: null };
  }, []);
  const { gl, camera } = useThree();
  const still = useMemo(reducedMotion, []);
  useEffect(() => {
    // Sample the whole pointer stroke, including its path across the faces of the prints.
    const canvas = gl.domElement,
      screen = new Vector3(),
      previous = new Vector2();
    let time = -1,
      stroke = 0,
      lastFast = -Infinity;
    const move = (e: PointerEvent) => {
      const now = e.timeStamp,
        dt = now - time;
      const dx = e.clientX - previous.x,
        dy = e.clientY - previous.y;
      const length = Math.hypot(dx, dy);
      if (
        time >= 0 &&
        dt > 0 &&
        dt < 160 &&
        length / dt > 1 &&
        !still &&
        !field.held &&
        !desk.selected &&
        desk.s < 0.5 &&
        desk.loaded &&
        !desk.caseOpen &&
        e.pointerType === 'mouse' &&
        !e.buttons
      ) {
        if (now - lastFast > 220) stroke++;
        lastFast = now;
        const rect = canvas.getBoundingClientRect();
        const nx = dx / length,
          nz = dy / length;
        const strength = 16 * Math.min(1, (length / dt - 1) / 11) ** 0.8;
        for (const p of field.papers) {
          screen.set(p.x, PAPER_REST_Y, p.z).project(camera);
          const cx = rect.left + (screen.x + 1) * 0.5 * rect.width - previous.x;
          const cy = rect.top + (1 - screen.y) * 0.5 * rect.height - previous.y;
          const along = MathUtils.clamp(cx * nx + cy * nz, 0, length);
          const offsetX = cx - along * nx,
            offsetY = cy - along * nz;
          const radius = Math.min(160, rect.width * 0.22);
          const distance = Math.hypot(offsetX, offsetY);
          if (distance >= radius) continue;
          const exposure =
            (1 - MathUtils.smoothstep(distance, 0, radius)) * strength;
          const torque = MathUtils.clamp((offsetX * nz - offsetY * nx) / (radius * 0.45), -1, 1);
          windImpulse(p, stroke, exposure, nx, nz, torque);
          p.lastWind = performance.now();
          p.returning = false;
        }
      }
      previous.set(e.clientX, e.clientY);
      time = now;
    };
    const leave = () => {
      time = -1;
    };
    canvas.addEventListener('pointermove', move, { passive: true });
    canvas.addEventListener('pointerleave', leave);
    registerGust((x, z, radius, strength) => {
      if (still || desk.selected || field.held || desk.s >= 0.5) return;
      for (const p of field.papers) {
        const dx = p.x - x,
          dz = p.z - z,
          d = Math.hypot(dx, dz);
        if (d >= radius || d < 0.001) continue;
        const force = (1 - d / radius) * strength * 1.8;
        p.vx += (dx / d) * force;
        p.vz += (dz / d) * force;
        p.spin += Math.sin(p.yaw + dx) * force * 0.24;
        p.lastWind = performance.now();
        p.returning = false;
      }
    });
    return () => {
      registerGust(null);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [gl, camera, field, still]);

  useFrame((_, delta) => {
    if (desk.s >= 0.5 || desk.selected) return;
    const dt = Math.min(0.06, delta),
      now = performance.now();
    field.papers.forEach((p, i) => {
      if (p === field.held) return;
      advanceWind(p, dt, field.papers, SLAB.innerW / 2, SLAB.innerD / 2, field.held);
      if (
        Number.isFinite(p.lastWind) &&
        now - p.lastWind > 5000 + i * 180 &&
        (Math.abs(p.x) > SLAB.innerW * 0.37 || Math.abs(p.z) > SLAB.innerD * 0.37)
      )
        p.returning = true;
      if (p.returning) {
        const home = homePose(i),
          k = 1 - Math.exp(-dt * 2.8);
        const oldX = p.x, oldZ = p.z;
        movePaper(p, p.x + (home.x - p.x) * k, p.z + (home.z - p.z) * k, p.yaw + (home.yaw - p.yaw) * k,
          field.papers, SLAB.innerW / 2, SLAB.innerD / 2, field.held);
        if (Math.hypot(home.x - p.x, home.z - p.z) < 0.004 || (oldX === p.x && oldZ === p.z)) {
          p.returning = false;
          p.lastWind = -Infinity;
        }
      }
    });
  }, -1);
  return (
    <>
      {work.map((item, i) => (
        <Polaroid key={item.slug} item={item} index={i} field={field} cover={covers[i]} />
      ))}
      <ScanLine />
    </>
  );
}
