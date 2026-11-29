'use client';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BallCollider, RigidBody, type RapierCollider, type RapierRigidBody } from '@react-three/rapier';
import { Vector3 } from 'three';
import { FLOOR_Y } from './world';

export type Stir = { p: Vector3; active: boolean; lastDrop: number; height: number; radius: number };
export const makeStir = (height = 0.45, radius = 0.42): Stir => ({ p: new Vector3(), active: false, lastDrop: 0, height, radius });

/** Shared pointer collider, independent of the lab's shaders and experiments. */
export function CursorBall({ stir, home }: { stir: Stir; home: Vector3 }) {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const goal = useMemo(() => new Vector3(home.x, FLOOR_Y - 2, home.z), [home]);
  useFrame(() => {
    const active = stir.active && performance.now() - stir.lastDrop > 1200;
    collider.current?.setSensor(!active);
    if (active) goal.set(stir.p.x, FLOOR_Y + stir.height, stir.p.z);
    body.current?.setNextKinematicTranslation(goal);
  });
  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[home.x, FLOOR_Y - 2, home.z]}>
      <BallCollider ref={collider} args={[stir.radius]} />
    </RigidBody>
  );
}
