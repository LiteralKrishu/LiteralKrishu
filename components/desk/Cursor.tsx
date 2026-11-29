'use client';
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { sfx } from './audio';
import { useDesk } from './store';

/** Viewfinder reticle. Only on fine pointers; touch keeps the native behaviour. */
export default function Cursor() {
  const ref = useRef<HTMLDivElement>(null);
  const label = useDesk((d) => d.cursor);

  useEffect(() => {
    const el = ref.current;
    if (!el || !matchMedia('(pointer: fine)').matches) return;
    const root = document.documentElement;
    root.classList.add('desk-reticle');
    const x = gsap.quickTo(el, 'x', { duration: 0.22, ease: 'power3.out' });
    const y = gsap.quickTo(el, 'y', { duration: 0.22, ease: 'power3.out' });
    let link: Element | null = null;
    const move = (e: PointerEvent) => {
      x(e.clientX);
      y(e.clientY);
      el.classList.toggle('is-away', !!(e.target as Element).closest?.('.desk-casefile, .desk-menu, .desk-station-card, .desk-intro-card, .desk-pv-info'));
    };
    const over = (e: PointerEvent) => {
      const next = (e.target as Element).closest?.('a,button') ?? null;
      if (next && next !== link) sfx.tick();
      link = next;
      el.classList.toggle('is-link', !!next);
    };
    const leave = () => el.classList.add('is-away');
    const down = () => el.classList.add('is-down');
    const up = () => el.classList.remove('is-down');
    window.addEventListener('pointermove', move);
    document.addEventListener('pointerover', over);
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    return () => {
      root.classList.remove('desk-reticle');
      window.removeEventListener('pointermove', move);
      document.removeEventListener('pointerover', over);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    };
  }, []);

  return (
    <div ref={ref} className={'desk-cursor is-away' + (label ? ' has-label' : '')} aria-hidden="true">
      <span className="desk-cursor-ring" />
      <span className="desk-cursor-dot" />
      <span className="desk-cursor-label">{label}</span>
    </div>
  );
}
