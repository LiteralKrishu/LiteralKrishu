'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { EffectComposer, Noise, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ChromaticAberrationEffect } from 'postprocessing';
import { Vector2 } from 'three';
import { desk, reducedMotion } from '../store';

/** Film effects load after the desk is usable, outside the startup path. */
export default function Effects() {
  const reduce = useMemo(reducedMotion, []);
  const chroma = useMemo(() => new ChromaticAberrationEffect({ offset: new Vector2(), radialModulation: true, modulationOffset: 0.15 }), []);
  const amount = useRef(0);
  useEffect(() => () => chroma.dispose(), [chroma]);
  useFrame((_, dt) => {
    const goal = Math.min(Math.abs(desk.velocity) * 0.00018, 0.007);
    amount.current += (goal - amount.current) * (1 - Math.exp(-dt * 8));
    chroma.offset.set(amount.current, amount.current * 0.6);
  });
  if (reduce) return <EffectComposer multisampling={4}><Vignette offset={0.28} darkness={0.65} /></EffectComposer>;
  return (
    <EffectComposer multisampling={4}>
      <primitive object={chroma} />
      <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.1} />
      <Vignette offset={0.28} darkness={0.65} />
    </EffectComposer>
  );
}
