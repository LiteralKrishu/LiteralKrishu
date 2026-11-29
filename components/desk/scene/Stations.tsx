'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { BallCollider, CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import {
  BoxGeometry, DoubleSide, LatheGeometry, MathUtils, MeshStandardMaterial, Object3D,
  SphereGeometry, TorusGeometry, Vector2, Vector3, type Group, type Mesh, type SpotLight,
} from 'three';
import { achievements, credentials } from '@/app/data/portfolio';
import { certificateImage } from '@/components/ui/certificateImage';
import shelfAtlas from '@/public/images/desk/credential-shelf.json';
import { technologies } from '@/components/interactive/technologies';
import { sfx } from '../audio';
import { about, PALETTE, ST, work } from '../content';
import { bindCredentialStamp, openSection, stampCredential } from '../select';
import { desk, reducedMotion, setDesk } from '../store';
import {
  awardCardTexture, certificateTexture, concreteTexture, keyboardTexture, leafGoboTexture, paintChipTexture,
  shelfWoodTexture, stampCertificate, stickyNoteTexture, techBallTexture, terminalScreen,
} from '../textures';
import { frame, rimMaterial, SlabLettering } from './Desk';
import { CursorBall, makeStir } from './CursorBall';
import PrepareStation from './PrepareStation';
import { ABOUT, CREDENTIALS, FLOOR_Y, SKILLS, STATION_TOP, TERMINAL, WINS } from './world';

const TOP = STATION_TOP;
const paper = new MeshStandardMaterial({ color: '#efe9dd', roughness: 0.85 });
const topOnly = (map: MeshStandardMaterial) => [paper, paper, map, paper, paper, paper];
const near = (station: number) => Math.max(0, 1 - Math.abs(desk.s - station) * 1.1);
const label = (text: string) => () => { if (desk.cursor !== text) setDesk({ cursor: text }); };
const clearLabel = (text: string) => () => { if (desk.cursor === text) setDesk({ cursor: '' }); };
const hover = (key: string, cursor: string) => ({
  onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (desk.hovered !== key) setDesk({ hovered: key, cursor }); },
  onPointerOut: () => { if (desk.hovered === key) setDesk({ hovered: null, cursor: '' }); },
});

/** A warm lamp with the leaf cookie that follows the camera, so every station gets the home slab's dappled light. */
const LAMPS: Record<number, { target: Vector3; intensity: number }> = {
  [ST.wins]: { target: WINS, intensity: 3.6 },
  [ST.credentials]: { target: CREDENTIALS, intensity: 3.6 },
  [ST.skills]: { target: SKILLS, intensity: 3.8 },
  [ST.terminal]: { target: TERMINAL, intensity: 3 },
  [ST.about]: { target: new Vector3(ABOUT.x + 2.2, ABOUT.y, ABOUT.z), intensity: 3.4 },
};
function RoamingLamp() {
  const light = useRef<SpotLight>(null);
  const target = useMemo(() => new Object3D(), []);
  const spot = useMemo(() => new Vector3(), []);
  const gobo = useMemo(leafGoboTexture, []);
  useFrame((_, dt) => {
    const l = light.current;
    if (!l) return;
    const lamp = LAMPS[Math.round(desk.s)];
    l.intensity = lamp ? near(Math.round(desk.s)) * lamp.intensity : 0;
    if (!lamp) return;
    const k = 1 - Math.exp(-dt * 6);
    target.position.lerp(lamp.target, k);
    l.position.lerp(spot.set(lamp.target.x + 7.4, 13.1, lamp.target.z - 9.8), k);
  });
  return (
    <>
      <primitive object={target} />
      <spotLight ref={light} target={target} map={gobo} angle={0.62} penumbra={0.7} decay={0} intensity={0} color="#fff1df" shadow-intensity={0.86} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-camera-near={6} shadow-camera-far={30} />
    </>
  );
}

/** Lifts whichever prop is hovered, in the 3D view or in the panel list (both write `desk.hovered`). */
function useLift(count: number, height: number, key: (i: number) => string) {
  const meshes = useRef<(Group | Mesh | null)[]>([]);
  const base = useRef<number[]>([]);
  useFrame((_, dt) => {
    meshes.current.forEach((m, i) => {
      if (!m) return;
      if (base.current[i] === undefined) base.current[i] = m.position.y;
      const goal = base.current[i] + (desk.hovered === key(i) ? height : 0);
      m.position.y += (goal - m.position.y) * (1 - Math.exp(-dt * 10));
    });
  });
  meshes.current.length = count;
  return meshes;
}

/** A lower concrete slab with a rim and the station's name in worn type, like the home table. */
function StationSlab({ at, center, size, tint, word, wordBox, collider }: {
  at: Vector3;
  center: [number, number];
  size: [number, number];
  tint: string;
  word: string;
  wordBox: [number, number, number, number]; // x, z, width, depth relative to the station
  collider?: boolean;
}) {
  const [w, d] = size;
  const x = at.x + center[0], z = at.z + center[1];
  const materials = useMemo(() => {
    const side = new MeshStandardMaterial({ color: '#5e5045', roughness: 0.95 });
    const concrete = concreteTexture();
    const top = new MeshStandardMaterial({ map: concrete, bumpMap: concrete, bumpScale: 0.5, roughness: 0.92, color: tint });
    return [side, side, top, side, side, side];
  }, [tint]);
  const rim = useMemo(() => frame(w - 0.3, d - 0.3, w - 0.95, d - 0.95, 0.45, 0.1), [w, d]);
  return (
    <>
      <mesh position={[x, FLOOR_Y + (TOP - FLOOR_Y) / 2, z]} material={materials} castShadow receiveShadow>
        <boxGeometry args={[w, TOP - FLOOR_Y, d]} />
      </mesh>
      <mesh geometry={rim} material={rimMaterial} position={[x, TOP, z]} castShadow receiveShadow />
      {collider && (
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[w / 2, (TOP - FLOOR_Y) / 2, d / 2]} position={[x, FLOOR_Y + (TOP - FLOOR_Y) / 2, z]} />
        </RigidBody>
      )}
      <SlabLettering lines={[word]} width={wordBox[2]} depth={wordBox[3]} position={[at.x + wordBox[0], TOP + 0.004, at.z + wordBox[1]]} />
    </>
  );
}

// ---- Wins: award cards around a trophy that bursts into confetti ---------------------------
const cardGeo = new BoxGeometry(2.5, 0.012, 1.56);
const gold = new MeshStandardMaterial({ color: '#d4a54c', metalness: 0.9, roughness: 0.38, envMapIntensity: 0.8 });
const walnut = new MeshStandardMaterial({ color: '#4a3326', roughness: 0.6 });
const cupGeo = new LatheGeometry(
  [[0, 0], [0.46, 0], [0.46, 0.1], [0.2, 0.17], [0.1, 0.32], [0.1, 0.62], [0.24, 0.74], [0.5, 0.98], [0.62, 1.42], [0.57, 1.45], [0.45, 1.06], [0, 1.0]]
    .map(([r, y]) => new Vector2(r, y)),
  48,
);
const handleGeo = new TorusGeometry(0.24, 0.045, 12, 24, Math.PI);
const confettiGeo = new BoxGeometry(0.11, 0.006, 0.17);
const confettiMats = ['#6e2412', '#d4a54c', '#f2ede4', '#e9a77a', '#877869'].map((color) => new MeshStandardMaterial({ color, roughness: 0.7, side: DoubleSide }));

function Burst({ seed, origin }: { seed: number; origin: [number, number, number] }) {
  const pieces = useMemo(() => Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2 + seed;
    const r = 1.2 + Math.random() * 2.2;
    return {
      v: [Math.cos(a) * r, 4.5 + Math.random() * 3, Math.sin(a) * r] as [number, number, number],
      w: [Math.random() * 12, Math.random() * 12, Math.random() * 12] as [number, number, number],
      m: confettiMats[i % confettiMats.length],
    };
  }), [seed]);
  return (
    <>
      {pieces.map((p, i) => (
        <RigidBody key={i} position={origin} linearVelocity={p.v} angularVelocity={p.w} colliders={false} linearDamping={1.4} angularDamping={0.4} ccd>
          <CuboidCollider args={[0.055, 0.01, 0.085]} />
          <mesh geometry={confettiGeo} material={p.m} castShadow />
        </RigidBody>
      ))}
    </>
  );
}

function Wins() {
  const trophy = useRef<Group>(null);
  const celebrated = useRef(false);
  const [bursts, setBursts] = useState<number[]>([]);
  const cards = useMemo(() => achievements.map((a, i) => topOnly(new MeshStandardMaterial({ map: awardCardTexture(a, i), roughness: 0.8 }))), []);
  const lift = useLift(achievements.length, 0.25, (i) => `win:${i}`);
  const cx = 0.6, cz = -0.4;
  const slots = [[-2.05, -1.25], [2.05, -1.25], [-2.05, 1.25], [2.05, 1.25]];

  const celebrate = () => {
    const id = performance.now();
    setBursts((list) => [...list.slice(-1), id]);
    setTimeout(() => setBursts((list) => list.filter((b) => b !== id)), 8000);
    sfx.whoosh();
  };
  useFrame((_, dt) => {
    if (trophy.current) trophy.current.rotation.y += dt * (desk.hovered === 'trophy' ? 2.4 : 0.35);
    // First arrival at the station is worth a little celebration.
    if (!celebrated.current && !reducedMotion() && desk.loaded && desk.station === ST.wins && near(ST.wins) > 0.92) {
      celebrated.current = true;
      celebrate();
    }
  });

  return (
    <>
      <StationSlab at={WINS} center={[-0.6, 0.3]} size={[11, 8]} tint="#ab9b8a" word="WINS" wordBox={[0.7, 3.05, 4.6, 1.4]} collider />
      <group position={[WINS.x + cx, TOP, WINS.z + cz]}>
        {achievements.map((a, i) => {
          const [x, z] = slots[i % slots.length];
          return (
            <mesh
              key={a.title}
              ref={(m) => { lift.current[i] = m; }}
              geometry={cardGeo}
              material={cards[i]}
              position={[x, 0.01 + i * 0.002, z]}
              rotation-y={(i % 2 ? -1 : 1) * 0.025}
              castShadow
              receiveShadow
              {...hover(`win:${i}`, 'Win')}
              onClick={() => openSection('/achievements')}
            />
          );
        })}
        <mesh material={walnut} position={[0, 0.17, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.05, 0.34, 1.05]} />
        </mesh>
        <group ref={trophy} position={[0, 0.34, 0]} scale={0.95} {...hover('trophy', 'Celebrate')} onClick={celebrate}>
          <mesh geometry={cupGeo} material={gold} castShadow receiveShadow />
          <mesh geometry={handleGeo} material={gold} position={[0.56, 1.1, 0]} rotation-z={-Math.PI / 2} castShadow />
          <mesh geometry={handleGeo} material={gold} position={[-0.56, 1.1, 0]} rotation-z={Math.PI / 2} castShadow />
        </group>
      </group>
      {bursts.map((id) => <Burst key={id} seed={id} origin={[WINS.x + cx, TOP + 2.2, WINS.z + cz]} />)}
    </>
  );
}

// ---- Credentials: a stepped print shelf and a rubber stamp ----------------------------------
const sheetGeo = new BoxGeometry(0.84, 0.032, 0.60);
const shelfColumns = 8;
const shelfWidth = 7.58;
const printTilt = 0.64;
const rowCount = Math.ceil(credentials.length / shelfColumns);
const shelves = Array.from({ length: rowCount }, (_, row) => ({
  height: 0.16 + (rowCount - row - 1) * 0.20,
  z: (row - (rowCount - 1) / 2) * 1.17 - 0.22,
}));
const shelfPrints = credentials.map((_, i) => {
  const shelf = shelves[Math.floor(i / shelfColumns)];
  return new Vector3(((i % shelfColumns) - (shelfColumns - 1) / 2) * 0.92,
    shelf.height + 0.02 + 0.30 * Math.sin(printTilt), shelf.z);
});
const inkRed = new MeshStandardMaterial({ color: '#7d1f15', roughness: 0.5 });
const stampWood = new MeshStandardMaterial({ color: '#9b6f48', roughness: 0.55 });
const STAMP_REST = new Vector3(3.28, 0, 2.62);

function Credentials() {
  const textures = useMemo(() => credentials.map((c, i) => certificateTexture(c, i)), []);
  const sheets = useMemo(() => textures.map((t) => topOnly(new MeshStandardMaterial({ map: t, roughness: 0.8 }))), [textures]);
  const lift = useLift(credentials.length, 0.095, (i) => `cert:${i}`);
  const timber = useMemo(() => new MeshStandardMaterial({ map: shelfWoodTexture(), roughness: 0.72 }), []);
  const stamped = useRef(new Set<number>());
  useEffect(() => {
    let active = true;
    const atlas = new Image();
    atlas.onload = () => {
      if (!active) return;
      credentials.forEach((credential, i) => {
        const file = certificateImage(credential.certificateUrl)?.split('/').pop();
        const cell = file ? shelfAtlas.files.indexOf(file) : -1;
        if (cell < 0) return;
        const { width, height, columns } = shelfAtlas;
        const surface = textures[i].image as HTMLCanvasElement;
        surface.getContext('2d')!.drawImage(atlas, cell % columns * width, Math.floor(cell / columns) * height,
          width, height, 0, 0, surface.width, surface.height);
        if (stamped.current.has(i)) stampCertificate(textures[i], i);
        textures[i].needsUpdate = true;
      });
    };
    atlas.src = '/images/desk/credential-shelf.webp';
    return () => { active = false; atlas.onload = null; };
  }, [textures]);
  useEffect(() => () => {
    textures.forEach(texture => texture.dispose());
    sheets.forEach(materials => materials[2].dispose());
    timber.map?.dispose();
    timber.dispose();
  }, [sheets, textures, timber]);
  const stamp = useRef<Group>(null);
  const job = useRef<{ i: number; t0: number; pressed: boolean } | null>(null);
  const tmp = useMemo(() => new Vector3(), []);
  useEffect(() => {
    bindCredentialStamp(i => {
      if (desk.station !== ST.credentials || desk.inspect || desk.caseOpen || desk.selected) return;
      if (job.current && !job.current.pressed) return;
      job.current = { i, t0: performance.now(), pressed: false };
    });
    return () => bindCredentialStamp(null);
  }, []);

  useFrame(() => {
    const s = stamp.current;
    if (!s) return;
    const j = job.current;
    if (!j) { s.position.lerp(STAMP_REST, 0.2); s.rotation.x = MathUtils.lerp(s.rotation.x, 0, 0.2); return; }
    // Glide over, press, lift, glide home.
    const t = (performance.now() - j.t0) / 1000;
    if (!j.pressed && (desk.station !== ST.credentials || desk.caseOpen || desk.selected || desk.inspect)) {
      job.current = null;
      return;
    }
    if (t >= 0.6 && !j.pressed) {
      j.pressed = true;
      stamped.current.add(j.i);
      stampCertificate(textures[j.i], j.i);
      sfx.thunk();
      setDesk({ inspect: `cert:${j.i}`, cursor: '', hovered: null });
    }
    const target = lift.current[j.i]?.position ?? shelfPrints[j.i];
    const high = target.y + 0.88;
    if (t < 0.45) {
      const travel = MathUtils.smoothstep(t, 0, 0.45);
      tmp.lerpVectors(STAMP_REST, target, travel).setY(high * MathUtils.smoothstep(t, 0, 0.18));
    }
    else if (t < 0.6) tmp.copy(target).setY(MathUtils.lerp(high, target.y + 0.015, (t - 0.45) / 0.15));
    else if (t < 0.85) tmp.copy(target).setY(MathUtils.lerp(target.y + 0.015, high, (t - 0.6) / 0.25));
    else if (t < 1.35) tmp.lerpVectors(target, STAMP_REST, MathUtils.smoothstep(t, 0.85, 1.35)).setY(high * (1 - MathUtils.smoothstep(t, 1.1, 1.35)));
    else { job.current = null; return; }
    s.position.copy(tmp);
    s.rotation.x = printTilt * MathUtils.smoothstep(t, 0, 0.45) * (1 - MathUtils.smoothstep(t, 0.85, 1.35));
  });

  return (
    <>
      <StationSlab at={CREDENTIALS} center={[-0.6, 0.3]} size={[11, 8]} tint="#a09a8e" word="CREDENTIALS" wordBox={[0.6, 3.15, 5.0, 0.95]} />
      <group position={[CREDENTIALS.x - 0.14, TOP, CREDENTIALS.z]}>
        {shelves.map(({ height, z }) => (
          <group key={z}>
            <mesh material={timber} position={[0, height / 2, z]} castShadow receiveShadow>
              <boxGeometry args={[shelfWidth, height, 1.17]} />
            </mesh>
            <mesh material={timber} position={[0, height + 0.045, z + 0.30]} castShadow receiveShadow>
              <boxGeometry args={[shelfWidth + 0.07, 0.09, 0.095]} />
            </mesh>
            <mesh material={gold} position={[0, height + 0.07, z + 0.35]} receiveShadow>
              <boxGeometry args={[shelfWidth - 0.09, 0.012, 0.012]} />
            </mesh>
          </group>
        ))}
        {credentials.map((c, i) => (
          <mesh
            key={`${c.title}-${i}`}
            ref={(m) => { lift.current[i] = m; }}
            geometry={sheetGeo}
            material={sheets[i]}
            position={shelfPrints[i]}
            rotation-x={printTilt}
            castShadow
            receiveShadow
            {...hover(`cert:${i}`, 'Stamp')}
            onClick={(e) => { e.stopPropagation(); stampCredential(i); }}
          />
        ))}
        <mesh material={inkRed} position={[STAMP_REST.x, 0.03, STAMP_REST.z]} receiveShadow>
          <boxGeometry args={[1.0, 0.06, 0.7]} />
        </mesh>
        <group ref={stamp} position={STAMP_REST.toArray()}>
          <mesh material={inkRed} position={[0, 0.1, 0]} castShadow><boxGeometry args={[0.72, 0.08, 0.46]} /></mesh>
          <mesh material={stampWood} position={[0, 0.22, 0]} castShadow><boxGeometry args={[0.66, 0.16, 0.4]} /></mesh>
          <mesh material={stampWood} position={[0, 0.5, 0]} castShadow><cylinderGeometry args={[0.09, 0.11, 0.42, 16]} /></mesh>
          <mesh material={stampWood} position={[0, 0.76, 0]} castShadow><sphereGeometry args={[0.17, 20, 12]} /></mesh>
        </group>
      </group>
    </>
  );
}

// ---- Skills: a tray of tech balls you can stir and jolt -------------------------------------
const TRAY = { w: 7, d: 4.4, wall: 0.35 };
const wood = new MeshStandardMaterial({ color: '#8a6a4d', roughness: 0.75 });
const ballGeo = new SphereGeometry(0.34, 32, 16);
const stir = makeStir(TOP - FLOOR_Y + 0.46, 0.42); // at ball-centre height, so it shoves sideways
function Skills() {
  const balls = useMemo(() => technologies.map((t) => new MeshStandardMaterial({ map: techBallTexture(t.mark, t.color), roughness: 0.35 })), []);
  const bodies = useRef<(RapierRigidBody | null)[]>([]);
  const start = useMemo(() => technologies.map((_, i) => [
    SKILLS.x - TRAY.w / 2 + 0.6 + (i % 7) * 0.95, TOP + 0.6 + Math.floor(i / 7) * 0.5, SKILLS.z - 1.2 + Math.floor(i / 7) * 1.1,
  ] as [number, number, number]), []);
  const inTray = (p: Vector3) => Math.abs(p.x - SKILLS.x) < TRAY.w / 2 - 0.3 && Math.abs(p.z - SKILLS.z) < TRAY.d / 2 - 0.3;
  const move = (e: ThreeEvent<PointerEvent>) => {
    stir.active = inTray(e.point);
    stir.p.copy(e.point);
    if (desk.station === ST.skills && (desk.cursor === '' || desk.cursor === 'Stir · click to shake')) label('Stir · click to shake')();
  };
  // Click the tray to jolt every ball into the air.
  const jolt = () => {
    bodies.current.forEach((b) => {
      if (!b) return;
      const m = b.mass();
      b.applyImpulse({ x: (Math.random() - 0.5) * 1.6 * m, y: (3 + Math.random() * 2) * m, z: (Math.random() - 0.5) * 1.6 * m }, true);
    });
    sfx.whoosh();
  };
  const half = { x: TRAY.w / 2, z: TRAY.d / 2 };
  const y = TOP + 0.06;
  return (
    <>
      <StationSlab at={SKILLS} center={[-0.4, 0.55]} size={[11.6, 8.4]} tint="#a6977f" word="SKILLS" wordBox={[0.6, 3.35, 4.6, 1.2]} />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[half.x, 0.06, half.z]} position={[SKILLS.x, y, SKILLS.z]} />
        <CuboidCollider args={[0.1, 1.2, half.z]} position={[SKILLS.x - half.x, y + 1.2, SKILLS.z]} />
        <CuboidCollider args={[0.1, 1.2, half.z]} position={[SKILLS.x + half.x, y + 1.2, SKILLS.z]} />
        <CuboidCollider args={[half.x, 1.2, 0.1]} position={[SKILLS.x, y + 1.2, SKILLS.z - half.z]} />
        <CuboidCollider args={[half.x, 1.2, 0.1]} position={[SKILLS.x, y + 1.2, SKILLS.z + half.z]} />
        {/* Invisible lid: a hard shove can never throw a ball out of the tray. */}
        <CuboidCollider args={[half.x, 0.1, half.z]} position={[SKILLS.x, y + 1.6, SKILLS.z]} />
      </RigidBody>
      <mesh
        position={[SKILLS.x, y, SKILLS.z]}
        material={wood}
        receiveShadow
        onPointerMove={move}
        onPointerOut={() => { stir.active = false; clearLabel('Stir · click to shake')(); }}
        onClick={jolt}
      >
        <boxGeometry args={[TRAY.w, 0.12, TRAY.d]} />
      </mesh>
      {[[-1, 0], [1, 0], [0, -1], [0, 1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} material={wood} castShadow receiveShadow position={[SKILLS.x + sx * half.x, y + TRAY.wall / 2, SKILLS.z + sz * half.z]}>
          <boxGeometry args={sx ? [0.2, TRAY.wall, TRAY.d + 0.2] : [TRAY.w + 0.2, TRAY.wall, 0.2]} />
        </mesh>
      ))}
      <CursorBall stir={stir} home={SKILLS} />
      {technologies.map((t, i) => (
        <RigidBody key={t.name} ref={(b) => { bodies.current[i] = b; }} position={start[i]} colliders={false} linearDamping={0.3} angularDamping={0.3}>
          <BallCollider args={[0.34]} restitution={0.5} friction={0.4} />
          <mesh
            geometry={ballGeo}
            material={balls[i]}
            castShadow
            receiveShadow
            onPointerOver={(e) => { e.stopPropagation(); setDesk({ cursor: t.name }); }}
            onPointerOut={() => { if (desk.cursor === t.name) setDesk({ cursor: '' }); }}
            onClick={(e) => { e.stopPropagation(); const b = bodies.current[i]; if (b) b.applyImpulse({ x: 0, y: 5 * b.mass(), z: 0 }, true); sfx.tick(); }}
          />
        </RigidBody>
      ))}
    </>
  );
}

// ---- Terminal: an old monitor that types out the real data, and echoes your keyboard ---------
const plastic = new MeshStandardMaterial({ color: '#cfc6b6', roughness: 0.6 });
const ceramic = new MeshStandardMaterial({ color: '#7d2a1a', roughness: 0.35 });
const titles = work.map((w) => w.title);
const SESSION: { cmd: string; out: string[] }[] = [
  { cmd: 'whoami', out: [about.name, 'COO at Vedonyx and ODT'] },
  { cmd: 'ls projects', out: [titles.slice(0, 3).join('  '), titles.slice(3, 6).join('  '), titles.slice(6).join('  ')] },
  { cmd: 'wins --count', out: [`${achievements.length} results and milestones`] },
  { cmd: 'credentials | wc -l', out: [String(credentials.length)] },
  { cmd: 'help', out: ['type on your keyboard, Enter opens the terminal'] },
];
function Terminal() {
  const screen = useMemo(terminalScreen, []);
  const keys = useMemo(() => topOnly(new MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.7 })), []);
  const note = useMemo(() => new MeshStandardMaterial({ map: stickyNoteTexture(['Type on your', 'keyboard.', 'Enter runs it ↵']), roughness: 0.8 }), []);
  const keyboard = useRef<Mesh>(null);
  const state = useRef({ t: 0, drawn: '', typed: '', pressedAt: 0 });

  useEffect(() => {
    screen.draw(['$ '], true);
    const onKey = (e: KeyboardEvent) => {
      if (desk.station !== ST.terminal || desk.caseOpen || desk.selected || e.metaKey || e.ctrlKey || e.altKey) return;
      const active = document.activeElement?.tagName;
      if (active === 'INPUT' || active === 'TEXTAREA') return;
      const s = state.current;
      if (e.key === 'Enter') { if (s.typed) { s.typed = ''; openSection('/terminal'); } return; }
      if (e.key === 'Backspace') s.typed = s.typed.slice(0, -1);
      else if (e.key.length === 1 && s.typed.length < 34) s.typed += e.key;
      else return;
      e.preventDefault(); // typed space must not scroll the page
      s.pressedAt = performance.now();
      sfx.tick();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  useFrame((_, dt) => {
    if (near(ST.terminal) <= 0) return;
    const s = state.current;
    if (keyboard.current) keyboard.current.position.y = 0.07 - (performance.now() - s.pressedAt < 90 ? 0.025 : 0);
    s.t += dt;
    let lines: string[];
    if (s.typed) {
      lines = ['# you are typing on the desk', `$ ${s.typed}`];
    } else {
      // Replay the session: type each command at ~18 chars/s, print its output, pause, loop.
      let t = s.t % 16;
      lines = [];
      for (const step of SESSION) {
        const cmd = `$ ${step.cmd}`;
        lines.push(cmd.slice(0, Math.min(cmd.length, 2 + Math.floor(t * 18))));
        t -= (cmd.length - 2) / 18;
        if (t < 0) break;
        lines.push(...step.out);
        t -= 0.9;
        if (t < 0) break;
      }
      if (t >= 0) lines.push('$ ');
    }
    const caret = Math.floor(s.t * 2) % 2 === 0;
    const key = lines.join('\n') + caret;
    if (key !== s.drawn) { s.drawn = key; screen.draw(lines, caret); }
  });
  const open = () => openSection('/terminal');
  return (
    <>
      <StationSlab at={TERMINAL} center={[-0.4, 0.4]} size={[11, 8]} tint="#8d8274" word="TERMINAL" wordBox={[0.6, 3.15, 5.0, 1.1]} />
      <group position={[TERMINAL.x, TOP, TERMINAL.z]}>
        <mesh material={plastic} position={[0, 1.4, -0.7]} castShadow receiveShadow onClick={open} onPointerOver={label('Open')} onPointerOut={clearLabel('Open')}>
          <boxGeometry args={[3.3, 2.6, 2.1]} />
        </mesh>
        <mesh position={[0, 1.45, 0.36]} onClick={open} onPointerOver={label('Open')} onPointerOut={clearLabel('Open')}>
          <planeGeometry args={[2.8, 1.97]} />
          <meshStandardMaterial color="#000" emissive="#ffffff" emissiveMap={screen.texture} emissiveIntensity={1.15} roughness={0.25} />
        </mesh>
        <mesh material={plastic} position={[0, 0.1, -0.7]} castShadow receiveShadow>
          <boxGeometry args={[1.4, 0.2, 1.2]} />
        </mesh>
        <mesh ref={keyboard} material={keys} position={[0, 0.07, 1.55]} castShadow receiveShadow onClick={open}>
          <boxGeometry args={[3.2, 0.14, 1.2]} />
        </mesh>
        <group position={[2.55, 0, 1.15]}>
          <mesh material={ceramic} position={[0, 0.3, 0]} castShadow receiveShadow><cylinderGeometry args={[0.32, 0.28, 0.6, 28]} /></mesh>
          <mesh material={ceramic} position={[0.36, 0.32, 0]} castShadow><torusGeometry args={[0.15, 0.045, 10, 20]} /></mesh>
        </group>
        <mesh material={note} position={[-2.55, 0.012, 1.15]} rotation={[-Math.PI / 2, 0, 0.12]} receiveShadow castShadow>
          <planeGeometry args={[1.1, 1.1]} />
        </mesh>
      </group>
    </>
  );
}

// ---- About: a slab under the card, with paint chips that lift -------------------------------
const chipGeo = new BoxGeometry(0.72, 0.008, 1.0);
function AboutSlab() {
  const chips = useMemo(() => PALETTE.map((p) => topOnly(new MeshStandardMaterial({ map: paintChipTexture(p.name, p.hex), roughness: 0.8 }))), []);
  const lift = useLift(PALETTE.length, 0.22, (i) => `chip:${i}`);
  return (
    <>
      <StationSlab at={ABOUT} center={[1.6, 0.75]} size={[11, 7.8]} tint="#ab9e8d" word="ABOUT" wordBox={[0.9, 3.55, 4.2, 1.0]} />
      <group position={[ABOUT.x - 0.2, TOP + 0.005, ABOUT.z + 2.35]}>
        {PALETTE.map((p, i) => (
          <mesh
            key={p.hex}
            ref={(m) => { lift.current[i] = m; }}
            geometry={chipGeo}
            material={chips[i]}
            position={[i * 0.82, i * 0.002, Math.sin(i * 1.7) * 0.08]}
            rotation-y={MathUtils.degToRad((i % 3) - 1) * 4}
            castShadow
            receiveShadow
            {...hover(`chip:${i}`, p.name)}
          />
        ))}
      </group>
    </>
  );
}

export default function Stations({ initialStation }: { initialStation: number }) {
  return (
    <>
      <RoamingLamp />
      <PrepareStation at={ST.wins} initialStation={initialStation}><Wins /></PrepareStation>
      <PrepareStation at={ST.credentials} initialStation={initialStation}><Credentials /></PrepareStation>
      <PrepareStation at={ST.skills} initialStation={initialStation}><Skills /></PrepareStation>
      <PrepareStation at={ST.terminal} initialStation={initialStation}><Terminal /></PrepareStation>
      <PrepareStation at={ST.about} initialStation={initialStation}><AboutSlab /></PrepareStation>
    </>
  );
}
