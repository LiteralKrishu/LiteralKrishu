'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { CanvasTexture, DoubleSide, FrontSide, Group, MathUtils, MeshBasicMaterial, Mesh, BoxGeometry, ExtrudeGeometry, MeshStandardMaterial, Path, Shape } from 'three';
import { paperEase } from '../motion';
import DeskCamera, { meterDesk } from './DeskCamera';
import { about, PORTRAIT, ST, work } from '../content';
import { openSection } from '../select';
import { desk, images, reducedMotion, setDesk, useDesk } from '../store';
import { concreteTexture, coverCanvas, indexCardTexture, polaroidTexture, slabText } from '../textures';
import { ABOUT, FLOOR_Y, SLAB, STATION_TOP, WELL } from './world';
import { homePortrait } from './paperPhysics';
import { projectLayout } from './projectLayout';
import { makeBoardGeometry } from './boardGeometry';
import PrepareStation from './PrepareStation';

function roundedRect<T extends Path>(path: T, w: number, d: number, r: number) {
  const x = -w / 2, y = -d / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + d - r);
  path.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  path.lineTo(x + r, y + d);
  path.quadraticCurveTo(x, y + d, x, y + d - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  return path;
}

/** Raised rounded-rectangle rim (the slab border and the well). */
export function frame(outerW: number, outerD: number, innerW: number, innerD: number, r: number, h: number) {
  const shape = roundedRect(new Shape(), outerW, outerD, r);
  shape.holes.push(roundedRect(new Path(), innerW, innerD, r * 0.7));
  const g = new ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  return g;
}

export const rimMaterial = new MeshStandardMaterial({ color: '#5e5045', roughness: 0.9 });

/** Worn display lettering printed on the slab. */
export function SlabLettering({ lines, width, depth, position, align = 'left', reveal = false, opacityAt }: {
  lines: string[];
  width: number;
  depth: number;
  position: [number, number, number];
  align?: CanvasTextAlign;
  reveal?: boolean;
  opacityAt?: (s: number) => number;
}) {
  const text = useMemo(() => slabText(2048, Math.round((2048 * depth) / width)), [width, depth]);
  const material = useRef<MeshStandardMaterial>(null);
  const surface = useRef<Mesh>(null);
  const age = useRef(0);
  const still = useMemo(reducedMotion, []);
  const key = lines.join('|');
  useEffect(() => { age.current = 0; text.draw(lines, align, key.length * 7); }, [text, key, align]); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    if (!material.current || !surface.current) return;
    age.current += dt;
    const blend = reveal && !still ? paperEase(Math.min(1, age.current / .3)) : 1;
    material.current.opacity = (opacityAt?.(desk.s) ?? 1) * blend;
    surface.current.position.z = position[2] + .2 * (1 - blend);
  });
  return (
    <mesh ref={surface} position={position} rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial ref={material} map={text.texture} transparent depthWrite={false} roughness={0.95} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/** Bottom-left lettering: the site headline, or the open project's name in worn type. */
function Headline() {
  const selected = useDesk((d) => d.selected);
  const title = work.find((w) => w.slug === selected)?.title;
  return (
    <SlabLettering
      lines={[title ?? 'Selected work']}
      width={6.4}
      depth={1.22}
      position={[-2.55, 0.005, 2.85]}
      opacityAt={(s) => Math.max(0, 1 - s * 2.2)}
    />
  );
}

function WorkTitle() {
  const hovered = useDesk((d) => d.hovered);
  const title = (work.find((w) => w.slug === hovered) ?? work[0]).title.toUpperCase();
  return (
    <SlabLettering
      lines={[title]}
      width={11.4}
      depth={2.2}
      position={[0, 0.006, -2.55]}
      reveal align="center"
      opacityAt={(s) => Math.max(0, 1 - Math.abs(s - ST.work) * 1.8)}
    />
  );
}

/** Index card and a portrait polaroid at the About station. */
function AboutProps({ home = false }: { home?: boolean }) {
  const [card, portrait] = useMemo(() => {
    const cover = coverCanvas({ slug: 'portrait', title: about.name, category: '', year: '' }, images[PORTRAIT]);
    return [
      indexCardTexture([about.name, 'COO at Vedonyx & ODT', 'B.Tech CSE (AI/ML)', 'Newton School of Technology', about.email]),
      polaroidTexture(cover, 'Sousnigdho', 'portrait'),
    ];
  }, []);
  const paper = useMemo(() => new MeshStandardMaterial({ color: '#efe9dd', roughness: 0.85 }), []);
  const cardGeo = useMemo(() => new BoxGeometry(3.8, 0.008, 2.37), []);
  const photoGeo = useMemo(() => new BoxGeometry(homePortrait.width, 0.014, homePortrait.depth), []);
  const cardFace = useMemo(() => new MeshStandardMaterial({ map: card, roughness: .8 }), [card]);
  const photoFace = useMemo(() => new MeshStandardMaterial({ map: portrait, roughness: .55 }), [portrait]);
  const photo = useRef<Mesh>(null);
  const hover = useRef(false);
  const still = useMemo(reducedMotion, []);
  useFrame((_, dt) => {
    if (!photo.current) return;
    const base = home ? 0.035 : STATION_TOP + 0.035;
    const to = base + (hover.current ? .16 : 0);
    photo.current.position.y += (to - photo.current.position.y) * (still ? 1 : 1 - Math.exp(-dt * 10));
    photo.current.rotation.z = still || !hover.current ? 0 : -.045;
    if (home) photo.current.visible = desk.s < .45 && !desk.selected;
  });
  return <>
    {!home && <mesh geometry={cardGeo} position={[ABOUT.x + 1.25, STATION_TOP + 0.005, ABOUT.z + 0.3]} rotation-y={0.06} castShadow receiveShadow
      material={[paper, paper, cardFace, paper, paper, paper]} />}
    <mesh ref={photo} geometry={photoGeo} position={home ? [homePortrait.x, .035, homePortrait.z] : [ABOUT.x + 4.05, STATION_TOP + .035, ABOUT.z - .45]}
      rotation-y={homePortrait.yaw} castShadow receiveShadow material={[paper, paper, photoFace, paper, paper, paper]}
      onPointerDown={(e) => { if (e.object.visible) e.stopPropagation(); }}
      onPointerOver={(e) => { if (e.object.visible) { e.stopPropagation(); hover.current = true; setDesk({ cursor: 'About' }); } }}
      onPointerOut={() => { hover.current = false; if (desk.cursor === 'About') setDesk({ cursor: '' }); }}
      onClick={(e) => { if (e.object.visible && e.delta < 6) { e.stopPropagation(); openSection('/identity'); } }} />
  </>;
}

function WellGuide() {
  const fill = useRef<MeshBasicMaterial>(null), label = useRef<MeshBasicMaterial>(null);
  const still = useMemo(reducedMotion, []);
  const lettering = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff8e7'; ctx.textAlign = 'center'; ctx.font = '500 43px Georgia, serif';
    ctx.fillText('Drop here to inspect', 256, 62);
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => lettering.dispose(), [lettering]);
  useFrame(({clock},dt) => {
    if (!fill.current || !label.current) return;
    const breathe = still ? 0 : Math.sin(clock.elapsedTime * 1.7) * .035;
    const target = desk.draggingPrint ? (desk.overWell ? .20 : .045) + breathe : 0;
    fill.current.opacity = MathUtils.damp(fill.current.opacity, target, 12, dt);
    label.current.opacity = MathUtils.damp(label.current.opacity, desk.draggingPrint ? .92 : 0, 12, dt);
  });
  return <>
    <mesh rotation-x={-Math.PI/2} position-y={.007} raycast={() => {}}>
      <planeGeometry args={[WELL.w-.18,WELL.d-.18]} /><meshBasicMaterial ref={fill} transparent opacity={0} color="#f7e9da" depthWrite={false} />
    </mesh>
    <mesh rotation-x={-Math.PI/2} position={[0,.012,.78]} raycast={() => {}}>
      <planeGeometry args={[WELL.w*.93,.36]} /><meshBasicMaterial ref={label} map={lettering} transparent opacity={0} depthWrite={false} />
    </mesh>
  </>;
}

export default function Desk({ initialStation }: { initialStation: number }) {
  const assetsReady = useDesk((d) => d.assetsReady);
  const concrete = useMemo(concreteTexture, []);
  const project = useDesk(d => !!d.selected);
  const { width, height } = useThree(s => s.size);
  const layout = useMemo(() => project ? projectLayout(width, height) : null, [project, width, height]);
  const slab = layout?.cast ?? SLAB, well = layout?.well ?? WELL;
  const board = useMemo(() => makeBoardGeometry(slab, well), [slab, well]);
  const plug = useRef<Group>(null);
  const still = useMemo(reducedMotion, []);
  const travel = useRef({ open: false, from: -0.014, time: 1 });
  const plaster = useMemo(() => {
    // The tray and well cover share world-space grain. Darken the narrow strip where
    // the curved wall meets the bed, which receives less ambient light even in shade.
    const bed = new MeshStandardMaterial({ color: '#e5ded5', map: concrete, bumpMap: concrete, bumpScale: 0.045, roughness: 0.94 });
    bed.shadowSide = FrontSide;
    bed.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 q = abs((vMapUv - 0.5) * vec2(${slab.w.toFixed(1)}, ${slab.d.toFixed(1)}))
          - vec2(${(slab.innerW / 2 - 0.44).toFixed(2)}, ${(slab.innerD / 2 - 0.44).toFixed(2)});
        float edge = 0.44 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
        diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(0.0, 0.39, edge));
      `);
    };
    const lip = new MeshStandardMaterial({ color: '#d9d1c6', map: concrete, vertexColors: true, roughness: 0.93 });
    lip.shadowSide = DoubleSide;
    bed.customProgramCacheKey = () => [slab.w, slab.d].join(',');
    return { bed, lip };
  }, [concrete, slab]);
  useEffect(() => () => {
    Object.values(board).forEach(geometry => geometry.dispose());
    plaster.bed.dispose();
    plaster.lip.dispose();
  }, [board, plaster]);
  useFrame((_, dt) => {
    const open = desk.draggingPrint || !!desk.selected;
    const motion = travel.current;
    if (motion.open !== open) {
      motion.open = open;
      motion.from = desk.wellFloorY;
      motion.time = 0;
    }
    motion.time += dt;
    const t = still ? 1 : paperEase(Math.min(1, motion.time / (open ? 0.55 : 0.4)));
    desk.wellFloorY = MathUtils.lerp(motion.from, open ? -WELL.depth : -0.014, t);
    if (plug.current) plug.current.position.y = desk.wellFloorY;
  }, -2);

  // Click the bare table to blow the photos around.
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (!desk.loaded || desk.station !== ST.top || desk.selected) return;
    meterDesk(e);
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const bare = desk.station === ST.top && !desk.selected && !desk.hovered && !e.buttons;
    const label = bare ? 'Hold for camera' : '';
    if (!desk.hovered && desk.cursor !== label) setDesk({ cursor: label });
  };
  const onOut = () => { if (desk.cursor === 'Hold for camera') setDesk({ cursor: '' }); };

  const wallY = 1.5, half = { x: SLAB.innerW / 2, z: SLAB.innerD / 2 };
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[40, 0.5, 40]} position={[0, FLOOR_Y - 0.5, 0]} />
        <CuboidCollider args={[SLAB.w / 2, 0.3, SLAB.d / 2]} position={[0, -0.3, 0]} />
        {/* Invisible walls along the rim keep thrown photos on the table. */}
        <CuboidCollider args={[0.2, wallY, half.z]} position={[half.x + 0.2, wallY, 0]} />
        <CuboidCollider args={[0.2, wallY, half.z]} position={[-half.x - 0.2, wallY, 0]} />
        <CuboidCollider args={[half.x, wallY, 0.2]} position={[0, wallY, half.z + 0.2]} />
        <CuboidCollider args={[half.x, wallY, 0.2]} position={[0, wallY, -half.z - 0.2]} />
      </RigidBody>

      <mesh position-y={FLOOR_Y} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#3a2f27" roughness={0.95} />
      </mesh>
      <group position={[layout?.x ?? 0, 0, layout?.z ?? 0]}>
      <mesh geometry={board.lip} material={plaster.lip} castShadow receiveShadow
        onPointerDown={onDown} onPointerMove={onMove} onPointerOut={onOut} />
      <mesh geometry={board.bed} material={plaster.bed} castShadow receiveShadow
        onPointerDown={onDown} onPointerMove={onMove} onPointerOut={onOut} />
      <mesh geometry={board.throat} material={plaster.lip} castShadow receiveShadow />
      <group ref={plug} position-y={-0.014}>
        <mesh geometry={board.plug} material={plaster.bed} receiveShadow
          onPointerDown={onDown} onPointerMove={onMove} onPointerOut={onOut} />
        {!project && <group position={[WELL.x, 0, WELL.z]}><WellGuide /></group>}
      </group>

      </group>

      {assetsReady && (
        <>
          <PrepareStation at={[ST.top, ST.work]} initialStation={initialStation}>
            <DeskCamera />
            <AboutProps home />
            {!project && <><Headline /><WorkTitle /></>}
          </PrepareStation>
          <PrepareStation at={ST.about} initialStation={initialStation}>
            <AboutProps />
          </PrepareStation>
        </>
      )}
    </>
  );
}
