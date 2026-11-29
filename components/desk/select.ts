'use client';
import { desk, setDesk } from './store';

// The scene registers its gust so HTML controls can trigger it without importing physics code.
type Gust = (x: number, z: number, radius: number, strength: number) => void;
let gustImpl: Gust | null = null;
export const registerGust = (g: Gust | null) => { gustImpl = g; };
export const gust: Gust = (x, z, radius, strength) => gustImpl?.(x, z, radius, strength);

// Shelf prints and their keyboard-accessible index cards operate the same stamp.
type Stamp = (index: number) => void;
let stampImpl: Stamp | null = null;
export const bindCredentialStamp = (handler: Stamp | null) => { stampImpl = handler; };
export const stampCredential: Stamp = index => stampImpl?.(index);

// Projects are real pages (/projects/<slug>) on the same persistent desk, so opening one is a navigation.
let navigate: ((href: string) => void) | null = null;
export const bindNavigate = (fn: ((href: string) => void) | null) => { navigate = fn; };

/** Open a project: its polaroid drops into the well and the projector runs its slides. */
export function select(slug: string) {
  if (desk.selected === slug) return;
  if (!desk.selected) desk.returnTo = desk.station;
  navigate?.(`/projects/${slug}`);
}

/** Close the open project and go back to the station it was opened from. */
export function closeProject() {
  if (desk.selected) navigate?.('/');
}

/** Open a section's full page as a paper sheet over its station (the URL becomes that section's route). */
export function openSection(route: string) {
  if (window.location.pathname === route) { setDesk({ caseOpen: true }); return; }
  desk.openSheet = true;
  navigate?.(route);
}
