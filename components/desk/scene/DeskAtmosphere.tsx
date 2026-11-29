'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three';
import { desk, reducedMotion } from '../store';
import { ST } from '../content';

export default function DeskAtmosphere() {
  const dust = useRef<Points>(null);
  const still = useMemo(reducedMotion, []);
  const motes = useMemo(() => {
    const geometry = new BufferGeometry();
    const positions = new Float32Array(240 * 3);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = Math.sin(i * 87.915) * 7;
      positions[i + 1] = 0.15 + (Math.cos(i * 1.383) + 1) * 1.4;
      positions[i + 2] = Math.cos(i * 13.77) * 5;
    }
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    return geometry;
  }, []);
  useEffect(() => () => motes.dispose(), [motes]);
  useFrame(({ clock }) => {
    const t = still ? 0 : clock.elapsedTime;
    if (dust.current) {
      dust.current.visible = !still && desk.s < ST.work + 0.6;
      dust.current.position.set(
        Math.sin(t * 0.08) * 0.2,
        Math.sin(t * 0.035) * 0.13,
        Math.cos(t * 0.06) * 0.16
      );
      (dust.current.material as PointsMaterial).opacity = 0.14 + Math.sin(t * 0.38) * 0.035;
    }
  });
  return (
    <points ref={dust} geometry={motes} raycast={() => {}}>
      <pointsMaterial size={0.012} color="#f0e6d8" transparent depthWrite={false} />
    </points>
  );
}
