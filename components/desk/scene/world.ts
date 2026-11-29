import { CatmullRomCurve3, Vector3 } from 'three';

// World layout, in metres. The slab top sits at y = 0 on a floor at FLOOR_Y.
export const FLOOR_Y = -0.6;
export const SLAB = { w: 13, d: 9, innerW: 12, innerD: 8 };
/** Top of the lower concrete slabs the section stations stand on. */
export const STATION_TOP = FLOOR_Y + 0.25;
export const WELL = { x: 4.55, z: 2.35, w: 2.2, d: 2.6, depth: 0.32 };
// Station areas on the floor, looping around the slab in scroll order (see STATIONS in content.ts).
// Each sits far enough out to stay hidden from the home view, portrait screens included.
export const WINS = new Vector3(-19, FLOOR_Y, 0);
export const CREDENTIALS = new Vector3(-19, FLOOR_Y, 15);
export const SKILLS = new Vector3(0, FLOOR_Y, 21);
export const TERMINAL = new Vector3(19, FLOOR_Y, 15);
export const LAB = new Vector3(19, FLOOR_Y, 0);
export const ABOUT = new Vector3(19, FLOOR_Y, -18);

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
// Text panels sit on the left, so most stations aim the camera left of the props to frame them right of centre.
const look = (t: Vector3, dx = -2.2) => v(t.x + dx, t.y, t.z + 0.4);
const cam = (t: Vector3, dx = -2.2, h = 11.6, back = 6.6) => v(t.x + dx, t.y + h, t.z + 0.4 + back);

// Camera spline through every station, with raised swoops between distant ones. Camera z always stays
// greater than look z, so the view never flips with camera.up = (0, 0, -1).
export const camPath = new CatmullRomCurve3([
  v(0, 15.5, 1.2), v(0, 12.4, 3.4),
  v(-10, 17, 5), cam(WINS), cam(CREDENTIALS),
  v(-10, 15, 27), cam(SKILLS),
  v(9, 15, 27), cam(TERMINAL), cam(LAB, -0.6),
  v(19, 14, -4), cam(ABOUT, 0, 9.1, 7),
]);
export const lookPath = new CatmullRomCurve3([
  v(0, 0, 0), v(0, 0, 0.35),
  v(-10, -0.3, 0.5), look(WINS), look(CREDENTIALS),
  v(-10, FLOOR_Y, 19), look(SKILLS),
  v(9, FLOOR_Y, 19), look(TERMINAL), look(LAB, -0.6),
  v(19, FLOOR_Y, -9), look(ABOUT, 0),
]);
const KNOTS = [0, 1, 3, 4, 6, 8, 9, 11]; // spline point index of each station, in STATIONS order

/** Station float (0..stations-1) to spline parameter. getPoint() is index-uniform, so knots land exactly. */
export function pathParam(s: number) {
  const i = Math.min(Math.floor(s), KNOTS.length - 2);
  const f = Math.min(Math.max(s - i, 0), 1);
  return (KNOTS[i] + (KNOTS[i + 1] - KNOTS[i]) * f) / (KNOTS[KNOTS.length - 1]);
}

export const insideWell = (x: number, z: number) => Math.abs(x - WELL.x) < WELL.w / 2 && Math.abs(z - WELL.z) < WELL.d / 2;
