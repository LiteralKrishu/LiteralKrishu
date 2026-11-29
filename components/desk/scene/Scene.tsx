'use client';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Object3D, PMREMGenerator, Vector2, Vector3, type SpotLight } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ST, STATIONS, stationForRoute } from '../content';
import { desk, markWorldReady, reducedMotion, useDesk } from '../store';
import { deskSunTexture } from '../textures';
import { camPath, FLOOR_Y, LAB, lookPath, pathParam } from './world';
import Desk from './Desk';
import { projectLayout } from './projectLayout';
import StationTravel from './StationTravel';
import DeskAtmosphere from './DeskAtmosphere';
import Polaroids from './Polaroids';
import Projection from './Projection';
import PrepareStation from './PrepareStation';

const Lab = lazy(() => import('./Lab'));
const Stations = lazy(() => import('./Stations'));
const Effects = lazy(() => import('./Effects'));

function firstStation() {
  const route = stationForRoute(window.location.pathname);
  const hash = STATIONS.findIndex((s) => `#${s.id}` === window.location.hash);
  return Math.max(0, route >= 0 ? route : window.location.pathname === '/' ? hash : 0);
}

/** Studio image-based lighting, prefiltered with PMREMGenerator (no HDR download). */
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return null;
}

/** Afternoon sun through leaves: a spot light with a procedural cookie. */
function Sun() {
  const light = useRef<SpotLight>(null);
  const gobo = useMemo(deskSunTexture, []);
  useEffect(() => () => gobo.dispose(), [gobo]);
  const reduce = useMemo(reducedMotion, []);
  const target = useMemo(() => { const o = new Object3D(); o.position.set(0, 0, 0.5); return o; }, []);
  useFrame((state, dt) => {
    const l = light.current;
    if (!l) return;
    const time = state.clock.elapsedTime;
    const minute = Math.floor(Math.max(0, time - 28) / 60);
    const cloudAge = (time - 28) % 60;
    const passing = !reduce && cloudAge > 0 && cloudAge < 8 && ((minute * 31 + 7) % 20 < 7 || minute === 0);
    const cloud = passing ? Math.sin(Math.PI * cloudAge / 8) ** 2 : 0;
    const goal = (desk.selected ? 2.3 : 3.07) * (1 - .52 * cloud);
    l.shadow.intensity = .86 * (1 - .7 * cloud);
    l.intensity += (goal - l.intensity) * (1 - Math.exp(-dt * 3));
    const t = reduce ? 0 : state.clock.elapsedTime * 0.14;
    l.position.x = 7.4 + Math.sin(t) * 0.43;
    l.position.z = -9.8 + Math.sin(t * 0.63) * 0.38;
    target.position.x = Math.sin(t * 1.3) * 0.42;
    target.position.z = 0.5 + Math.sin(t * 0.84) * 0.28;
  });
  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={light}
        position={[7.4, 13.1, -9.8]}
        target={target}
        angle={0.68}
        penumbra={0.75}
        decay={0}
        intensity={3.4}
        color="#fff1df"
        map={gobo}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.012}
        shadow-radius={4.0}
        shadow-intensity={0.86}
        shadow-camera-near={8}
        shadow-camera-far={40}
      />
    </>
  );
}

/** Pull back from the desk on entry, then follow the scroll path between stations. */
function CameraRig() {
  const { camera, size } = useThree();
  const pos = useMemo(() => new Vector3(), []);
  const goal = useMemo(() => new Vector3(), []);
  const look = useMemo(() => new Vector3(), []);
  const focus = useMemo(() => new Vector3(), []);
  const first = useRef(true);
  const pointer = useMemo(() => new Vector2(), []);
  const aim = useMemo(() => new Vector2(), []);
  const opening = useRef(false);
  const project = useMemo(() => projectLayout(size.width, size.height), [size.width, size.height]);
  const reduce = useMemo(reducedMotion, []);
  // Screen-up = far edge of the table; with the default (0,1,0) a near-vertical view rolls wildly.
  useEffect(() => {
    camera.up.set(0, 0, -1);
    if (reduce) return;
    const center = () => { aim.set(0, 0); };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') { center(); return; }
      if (!desk.draggingPrint) aim.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('blur', center);
    document.documentElement.addEventListener('pointerleave', center);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('blur', center);
      document.documentElement.removeEventListener('pointerleave', center);
    };
  }, [camera, aim, reduce]);
  useFrame((_, dt) => {
    const u = pathParam(desk.s);
    camPath.getPoint(u, goal);
    lookPath.getPoint(u, focus);
    // Frame the settled desk first so the entrance lands at the same pose at every aspect ratio.
    const aspect = size.width / size.height;
    const home = desk.selected ? 0 : Math.max(0, 1 - desk.s);
    const sideBySide = (size.width >= 900 && aspect > 1.25) || size.height <= 540;
    // At home the table and the calling card occupy separate parts of the viewport.
    const homeFit = sideBySide ? Math.max(1.22, 2.31 / aspect) : Math.max(2.03, 1.55 / aspect);
    const stationFit = Math.max(1, 1.45 / aspect);
    const fit = stationFit + (homeFit - stationFit) * home;
    goal.sub(focus).multiplyScalar(fit).add(focus);
    const viewHeight = goal.distanceTo(focus) * 2 * Math.tan(32 * Math.PI / 360);
    const shiftX = -(sideBySide ? viewHeight * aspect * 0.16 * home : 0);
    const shiftZ = sideBySide ? 0 : -viewHeight * 0.12 * home;
    const stationLift = size.width <= 760 && size.height > 540 && !desk.selected ? viewHeight * 0.17 * (1 - home) : 0;
    goal.x += shiftX;
    focus.x += shiftX;
    goal.z += shiftZ + stationLift;
    focus.z += shiftZ + stationLift;
    const entrance = !reduce && desk.s === 0 && !desk.selected && desk.routeStation < 0 && desk.intro < 1;
    if (entrance) {
      const close = 1 - desk.intro;
      // Start low over the plaster. Pull back past the resting height, then settle over the tray.
      goal.x -= shiftX * close;
      focus.x -= shiftX * close;
      goal.z += (2.0 - shiftZ) * close;
      focus.z -= shiftZ * close;
      goal.y *= 1 - 0.35 * close + 0.15 * Math.sin(desk.intro * Math.PI);
    }
    if (desk.selected) {
      focus.set(project.x, 0, project.z);
      goal.copy(focus);
      goal.y = project.h / (2 * Math.tan(16 * Math.PI / 180));
      goal.z += 0.04;
    }
    if (!reduce) {
      pointer.lerp(aim, 1 - Math.exp(-dt * 5.4));
      const amount = desk.selected ? project.w * 0.018 : 0.46 + home * 0.32;
      goal.x += pointer.x * amount;
      goal.z -= pointer.y * amount;
      focus.x += pointer.x * amount * 0.28;
      focus.z -= pointer.y * amount * 0.28;
    }
    // Inspect the live object in world space. Its physics and shader keep running.
    const inspecting = desk.inspect === 'spring-type' || desk.inspect === 'block-stack' || desk.inspect === 'noise-sheet';
    if (inspecting) {
      const spring = desk.inspect === 'spring-type', tower = desk.inspect === 'block-stack';
      const targetX = LAB.x + (spring ? 0.95 : tower ? 3.75 : 0.7);
      const targetZ = LAB.z + (spring ? -2.4 : tower ? 0.3 : 1.3);
      const mobile = aspect < 0.9;
      const span = spring ? 7 : tower ? 3.1 : 4.7;
      const height = span / ((mobile ? 0.87 : 0.54) * aspect);
      const up = height / (2 * Math.tan(16 * Math.PI / 180));
      focus.set(targetX + (mobile ? 0 : height * aspect * 0.20), FLOOR_Y + (tower ? 0.75 : 0.32), targetZ + (mobile ? height * 0.13 : 0));
      goal.copy(focus);
      goal.y += up * 0.91;
      goal.z += up * 0.41;
    }
    const k = first.current || reduce || entrance || opening.current ? 1 : 1 - Math.exp(-dt * (inspecting ? 5.4 : 3.2));
    opening.current = entrance;
    first.current = false;
    pos.copy(camera.position).lerp(goal, k);
    look.lerp(focus, k);
    camera.position.copy(pos);
    camera.lookAt(look);
  });
  return null;
}

function DeferredEffects() {
  const loaded = useDesk((d) => d.loaded);
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!loaded) return;
    let idle: number | undefined;
    // Let the loader finish fading before compiling optional screen effects.
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(() => setEnabled(true), { timeout: 1200 });
      else setEnabled(true);
    }, 650);
    return () => {
      clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, [loaded]);
  return enabled ? <Suspense fallback={null}><Effects /></Suspense> : null;
}

// Sample sustained frame time. Short asset uploads and background tabs do not set the quality.
function FrameBudget() {
  const setDpr = useThree((s) => s.setDpr);
  const sample = useRef({ time: 0, count: 0, slow: 0, fast: 0 });
  useFrame(({ viewport }, dt) => {
    if (!desk.loaded || document.hidden || dt <= 0 || dt > 0.18) return;
    const budget = sample.current;
    budget.time += dt;
    budget.count++;
    if (budget.time < 2) return;
    const ms = budget.time * 1000 / budget.count;
    budget.slow = ms > 30 ? budget.slow + 1 : 0;
    budget.fast = ms < 18 ? budget.fast + 1 : 0;
    const cap = Math.min(devicePixelRatio || 1, 1.75);
    if (budget.slow >= 2 && viewport.dpr > 1) setDpr(Math.max(1, viewport.dpr - 0.25));
    else if (budget.fast >= 5 && viewport.dpr < cap) setDpr(Math.min(cap, viewport.dpr + 0.25));
    else { budget.time = budget.count = 0; return; }
    budget.time = budget.count = budget.fast = budget.slow = 0;
  });
  return null;
}

function WorldReady() {
  useFrame(() => markWorldReady());
  return null;
}

export default function Scene() {
  const assetsReady = useDesk((d) => d.assetsReady);
  const initialStation = useMemo(firstStation, []);
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: 32, near: 0.5, far: 120, position: [0, 30, 4] }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      style={{ touchAction: 'pan-y' }}
    >
      <color attach="background" args={['#241d18']} />
      <StudioEnvironment />
      <hemisphereLight args={['#fff4e6', '#3b2f26', 0.35]} />
      <directionalLight position={[-4.2, 5.5, -3.1]} color="#e5ebf5" intensity={0.22} />
      <Sun />
      <CameraRig />
      <StationTravel />
      <FrameBudget />
      <Suspense fallback={null}>
        <Physics gravity={[0, -9.81, 0]}>
          <Desk initialStation={initialStation} />
          {assetsReady && (
            <>
              <PrepareStation at={[ST.top, ST.work]} initialStation={initialStation}>
                <DeskAtmosphere />
                <Polaroids />
                <Projection />
                {initialStation <= ST.work && <WorldReady />}
              </PrepareStation>
              <PrepareStation at={[ST.wins, ST.credentials, ST.skills, ST.terminal, ST.about]} initialStation={initialStation}>
                <Suspense fallback={null}>
                  <Stations initialStation={initialStation} />
                  {initialStation > ST.work && initialStation !== ST.lab && <WorldReady />}
                </Suspense>
              </PrepareStation>
              <PrepareStation at={ST.lab} initialStation={initialStation}>
                <Suspense fallback={null}>
                  <Lab />
                  {initialStation === ST.lab && <WorldReady />}
                </Suspense>
              </PrepareStation>
            </>
          )}
        </Physics>
      </Suspense>
      <DeferredEffects />
    </Canvas>
  );
}
