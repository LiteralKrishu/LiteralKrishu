'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useDesk } from '../store';

/** Prepare nearby stations, then keep them mounted so physics and interactions retain their state. */
export default function PrepareStation({ at, initialStation, children }: {
  at: number | readonly number[];
  initialStation: number;
  children: ReactNode;
}) {
  const station = useDesk((d) => d.station);
  const loaded = useDesk((d) => d.loaded);
  const indices = typeof at === 'number' ? [at] : at;
  const needed = indices.some((i) => loaded ? Math.abs(station - i) <= 1 : i === initialStation);
  const [prepared, setPrepared] = useState(needed);
  useEffect(() => { if (needed) setPrepared(true); }, [needed]);
  return prepared || needed ? children : null;
}
