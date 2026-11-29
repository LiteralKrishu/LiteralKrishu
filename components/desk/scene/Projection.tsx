'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { MathUtils, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3, Vector4 } from 'three';
import { nextWork, projectSlides, workBySlug, type WorkItem } from '../content';
import { markSlideOrigin, projectionMedia } from '../projectionMedia';
import { timing } from '../motion';
import { select } from '../select';
import { desk, images, reducedMotion, setDesk, useDesk } from '../store';
import { slideTexture } from '../textures';
import { projectLayout } from './projectLayout';

function ProjectStrip({ item }: { item: WorkItem }) {
  const { size, gl, camera } = useThree();
  const layout = useMemo(() => projectLayout(size.width, size.height), [size.width, size.height]);
  const slides = useMemo(() => projectSlides(item), [item]);
  const [photos, setPhotos] = useState<Record<string, HTMLImageElement>>({});
  useEffect(() => {
    let active = true;
    const urls = slides.flatMap((slide) =>
      'image' in slide && slide.image && !images[slide.image] ? [slide.image] : []
    );
    if (urls.length)
      void Promise.all(
        urls.map(async (url) => {
          const image = new Image();
          image.src = url;
          try {
            await image.decode();
            return [url, image] as const;
          } catch {
            return null;
          }
        })
      ).then((entries) => {
        if (active) setPhotos(Object.fromEntries(entries.filter((entry) => entry !== null)));
      });
    return () => {
      active = false;
    };
  }, [slides]);
  const maps = useMemo(
    () =>
      slides.map((slide, i) => {
        const src = 'image' in slide ? slide.image : undefined;
        return slideTexture(slide, item, i, slides.length, src ? (photos[src] ?? images[src]) : undefined);
      }),
    [item, slides, photos]
  );
  useEffect(() => {
    projectionMedia.set(
      item.slug,
      maps.map((t) => t.image)
    );
    return () => {
      projectionMedia.set(item.slug);
      maps.forEach((t) => t.dispose());
    };
  }, [maps, item]);
  const still = useMemo(reducedMotion, []);
  const meshes = useRef<(Mesh | null)[]>([]);
  const motion = useMemo(
    () => ({
      extra: 0,
      velocity: 0,
      scroll: 0,
      lastScroll: 0,
      lastInput: performance.now(),
      hover: -1,
      grip: null as { id: number; index: number; x: number; y: number; last: number; time: number } | null,
      suppressClick: false,
    }),
    []
  );
  const geometry = useMemo(() => new PlaneGeometry(1, 1, 24, 12), []);
  const materials = useMemo(() => {
    const bounds = { value: new Vector4(layout.left, layout.right, layout.top, layout.bottom) };
    return maps.map((map) => {
      const material = new MeshStandardMaterial({
        map,
        emissiveMap: map,
        emissive: '#ffffff',
        emissiveIntensity: 0.14,
        transparent: true,
        roughness: 1,
        depthWrite: false,
      });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.projectBounds = bounds;
        shader.vertexShader = 'varying vec2 deskXZ;\nuniform vec4 projectBounds;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec4 flatPoint = modelMatrix * vec4(position, 1.0);
          float lateral = clamp((2.0 * flatPoint.x - projectBounds.x - projectBounds.y) / (projectBounds.y - projectBounds.x), -1.0, 1.0);
          transformed.y *= 1.0 - 0.065 * lateral * lateral;
          deskXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`
        );
        shader.fragmentShader = 'varying vec2 deskXZ;\nuniform vec4 projectBounds;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <alphamap_fragment>',
          `
          #include <alphamap_fragment>
          vec2 edge = min(deskXZ - projectBounds.xz, projectBounds.yw - deskXZ);
          float mask = smoothstep(0.0, 0.12, min(edge.x, edge.y));
          if (mask < 0.003) discard;
          diffuseColor.a *= mask;`
        );
      };
      return material;
    });
  }, [layout, maps]);
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // Touch scrolling follows the page. A mouse can also pull the projected strip directly.
  useEffect(() => {
    const canvas = gl.domElement;
    const axis = (e: PointerEvent) => (layout.compact ? e.clientY : e.clientX);
    const move = (e: PointerEvent) => {
      const g = motion.grip;
      if (!g || g.id !== e.pointerId) return;
      const next = axis(e),
        now = performance.now();
      if (!motion.suppressClick && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
      motion.suppressClick = true;
      if (e.pointerType === 'touch' || next === g.last) return;
      const distance = ((g.last - next) * layout.unit) / layout.step;
      motion.extra += distance;
      motion.velocity = MathUtils.clamp(distance / Math.max((now - g.time) / 1000, 1 / 120), -4, 4);
      motion.lastInput = g.time = now;
      g.last = next;
    };
    const finish = (e?: PointerEvent) => {
      const g = motion.grip;
      if (!g || (e && e.pointerId !== g.id)) return;
      if (e?.type === 'pointerup') move(e);
      if (!e || e.type === 'pointercancel' || performance.now() - g.time > 90) motion.velocity = 0;
      if (canvas.hasPointerCapture(g.id)) canvas.releasePointerCapture(g.id);
      motion.grip = null;
      motion.lastInput = performance.now();
      if (e?.type !== 'pointerup' || motion.suppressClick || desk.inspect || desk.caseOpen) return;
      if (slides[g.index].kind === 'next') {
        select(nextWork(item.slug).slug);
        return;
      }
      const mesh = meshes.current[g.index];
      if (!mesh) return;
      const center = mesh.position.clone().project(camera);
      const edge = new Vector3(layout.slideWidth / 2, 0, 0).add(mesh.position).project(camera);
      markSlideOrigin({
        x: ((center.x + 1) * size.width) / 2,
        y: ((1 - center.y) * size.height) / 2,
        width: (edge.x - center.x) * size.width,
      });
      setDesk({ inspect: 'gallery', slide: g.index, cursor: '' });
    };
    const wheel = (e: WheelEvent) => {
      if (desk.inspect || desk.caseOpen || e.ctrlKey || e.metaKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY))
        return;
      e.preventDefault();
      motion.extra += (e.deltaX * (e.deltaMode === 1 ? 16 : 1) * layout.unit) / layout.step;
      motion.lastInput = performance.now();
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    const blur = () => finish();
    window.addEventListener('blur', blur);
    return () => {
      finish();
      canvas.removeEventListener('wheel', wheel);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('blur', blur);
    };
  }, [gl, camera, layout, motion, slides, item, size.width, size.height]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08),
      now = performance.now();
    const target = desk.strip * (slides.length - 1);
    if (target !== motion.lastScroll) {
      motion.lastInput = now;
      motion.lastScroll = target;
    }
    motion.scroll = still ? target : MathUtils.damp(motion.scroll, target, 12, dt);
    if (!still && !motion.grip && !desk.inspect && !desk.caseOpen && !document.hidden) {
      motion.extra += motion.velocity * dt;
      motion.velocity *= Math.exp(-dt * 5.6);
      if (motion.hover < 0 && now - motion.lastInput > 3000) motion.extra += dt * 0.048;
    }
    const opacity = still
      ? 1
      : MathUtils.smoothstep((now - desk.scanAt) / 1000, timing.enter * 0.45, timing.enter + 0.25);
    const { left, right, top, bottom, slideWidth, slideHeight, compact, step } = layout;
    meshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      const n = MathUtils.euclideanModulo(i - motion.scroll - motion.extra + 1, slides.length) - 1;
      const x = compact ? layout.x : left + slideWidth * 0.5 + n * step;
      const z = compact ? top + slideHeight / 2 + n * step : (top + bottom) / 2;
      mesh.position.set(x, 0.014, z);
      mesh.visible =
        opacity > 0.01 &&
        x + slideWidth / 2 > left &&
        x - slideWidth / 2 < right &&
        z + slideHeight / 2 > top &&
        z - slideHeight / 2 < bottom;
      materials[i].opacity = opacity;
    });
  });
  function inWindow(e: ThreeEvent<PointerEvent | MouseEvent>) {
    return (
      !desk.inspect &&
      !desk.caseOpen &&
      e.object.visible &&
      e.point.x >= layout.left &&
      e.point.x <= layout.right &&
      e.point.z >= layout.top &&
      e.point.z <= layout.bottom
    );
  }
  return (
    <>
      {slides.map((slide, i) => (
        <mesh
          key={i}
          ref={(m) => {
            meshes.current[i] = m;
          }}
          geometry={geometry}
          material={materials[i]}
          rotation-x={-Math.PI / 2}
          scale={[layout.slideWidth, layout.slideHeight, 1]}
          receiveShadow
          onPointerDown={(e) => {
            if (!inWindow(e) || !e.isPrimary || e.button !== 0) return;
            e.stopPropagation();
            motion.suppressClick = false;
            motion.velocity = 0;
            motion.lastInput = performance.now();
            const axis = layout.compact ? e.clientY : e.clientX;
            motion.grip = {
              id: e.pointerId,
              index: i,
              x: e.clientX,
              y: e.clientY,
              last: axis,
              time: motion.lastInput,
            };
            if (e.pointerType !== 'touch') gl.domElement.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!inWindow(e)) return;
            e.stopPropagation();
            motion.hover = e.pointerType === 'touch' ? -1 : i;
            setDesk({ cursor: slide.kind === 'next' ? 'Next project' : 'Enlarge' });
          }}
          onPointerOut={() => {
            if (motion.hover === i) {
              motion.hover = -1;
              setDesk({ cursor: '' });
            }
          }}
        />
      ))}
    </>
  );
}

export default function Projection() {
  const item = workBySlug(useDesk((d) => d.selected));
  return item ? <ProjectStrip key={item.slug} item={item} /> : null;
}
