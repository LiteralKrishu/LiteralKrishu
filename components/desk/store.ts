'use client';
import { useSyncExternalStore } from 'react';
import type { LabKind } from './content';
import type Lenis from 'lenis';
import { families } from './fonts';
import { PORTRAIT, work } from './content';

// Hot values (s, velocity, pointer speed) are mutated directly and read in frame loops;
// UI values go through setDesk so React subscribers re-render.
export const desk = {
  s: 0, // camera position along the stations, 0 (home) .. 3 (about)
  velocity: 0,
  station: 0,
  progress: 0,
  assetsReady: false, // fonts + photos, needed before canvas textures are drawn
  loaded: false, // preloader finished
  intro: 0,
  hovered: null as string | null,
  draggingPrint: false,
  overWell: false,
  wellFloorY: -0.014,
  selected: null as string | null, // the open project; only ever set from the URL (/projects/<slug>)
  strip: 0, // scroll progress through the projected slides, 0..1
  scanAt: -1e9, // performance.now() when a polaroid entered the well
  returnTo: 1, // station to land on when a project closes
  caseOpen: false, // readable drawer: a project's case file, or a section's full page
  routeStation: -1, // station whose section page is the current URL, or -1
  openSheet: false, // set just before navigating to a section so its sheet opens on arrival
  cursor: '',
  sound: false,
  labReset: 0,
  caliper: 18,
  caliperOn: true,
  caliperZero: 0,
  inches: false,
  plugged: false,
  inspect: null as 'gallery' | LabKind | `cert:${number}` | null,
  slide: 0,
};
export type Desk = typeof desk;

const listeners = new Set<() => void>();
export function setDesk(patch: Partial<Desk>) {
  if ((Object.keys(patch) as (keyof Desk)[]).every((key) => desk[key] === patch[key])) return;
  Object.assign(desk, patch);
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useDesk<T extends string | number | boolean | null>(pick: (d: Desk) => T): T {
  return useSyncExternalStore(subscribe, () => pick(desk), () => pick(desk));
}

export const reducedMotion = () => typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- scrolling between stations -------------------------------------------------------
let lenis: Lenis | null = null;
let stationTops: number[] = [0, 0, 0, 0];
export function bindLenis(instance: Lenis | null) { lenis = instance; }
export function lockDeskScroll(lock: boolean) {
  if (lock) lenis?.stop();
  else if (desk.loaded) lenis?.start();
}
export function setStationTops(tops: number[]) { stationTops = tops; }
type Travel = (index: number, scroll: (immediate: boolean) => void) => void;
let travel: Travel | null = null;
export function bindTravel(handler: Travel | null) { travel = handler; }
export function goTo(index: number) {
  const top = stationTops[index] ?? 0;
  const scroll = (immediate: boolean) => {
    if (lenis) lenis.scrollTo(top, { immediate: immediate || reducedMotion(), duration: 1.35, force: true });
    else window.scrollTo({ top });
  };
  if (travel) travel(index, scroll);
  else scroll(false);
}
// Hold on each station for the first 40% of its section, then travel to the next one.
export function stationFromScroll(scroll: number) {
  for (let i = 0; i < stationTops.length - 1; i++) {
    const a = stationTops[i], b = stationTops[i + 1];
    if (scroll < b) {
      const t = Math.min(Math.max((scroll - a) / (b - a) - 0.4, 0) / 0.6, 1);
      return i + t * t * (3 - 2 * t);
    }
  }
  return stationTops.length - 1;
}

// Keep the HTML shell free of Three.js. Only the dynamically loaded scene needs it.
export const images: Record<string, HTMLImageElement> = {};
const WORLD = 'world'; // physics ready + first frame rendered
let started = false;
let worldReady = false;
let total = 0;
const completed = new Set<string>();
function complete(item: string) {
  if (completed.has(item)) return;
  completed.add(item);
  if (total) setDesk({ progress: completed.size / total });
}

export function startLoading() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const urls = [PORTRAIT, ...work.flatMap((w) => (w.photo ? [w.photo] : []))];
  total = urls.length + 2; // photos, fonts, first rendered scene
  let pending = urls.length + 1; // images + the font batch
  const settle = (item: string) => {
    if (completed.has(item)) return;
    complete(item);
    if (--pending === 0) setDesk({ assetsReady: true });
  };
  // A missing image counts as progress and the texture falls back to a drawn cover.
  for (const url of urls) {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      image.decode().catch(() => undefined).then(() => { images[url] = image; settle(url); });
    };
    image.onerror = () => settle(url);
    image.src = url;
  }
  Promise.all([
    document.fonts.load(`800 120px ${families.display}`),
    document.fonts.load(`600 40px ${families.hand}`),
    document.fonts.load(`400 20px ${families.mono}`),
  ]).catch(() => undefined).finally(() => settle('fonts'));
  if (worldReady) complete(WORLD);
}
export function markWorldReady() {
  if (worldReady) return;
  worldReady = true;
  if (started) complete(WORLD);
}
