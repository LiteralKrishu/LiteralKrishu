// Coordinates in desk metres. Each print has a resting position and a separate moving surface.
export const PAPER_WIDTH = 1.48;
export const PAPER_HEIGHT = 1.78;
export const PAPER_REST_Y = 0.018;

export type Paper = {
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  spin: number;
  stroke: number;
  exposure: number;
  lastWind: number;
  returning: boolean;
};
const placements = [
  [-3.65, -2.05, 0.13],
  [-1.35, -1.98, -0.12],
  [1.48, -2.55, 0.08],
  [3.38, -1.03, -0.19],
  [-4.38, 0.48, -0.12],
  [-2.44, 0.16, 0.18],
  [0.24, 0.78, -0.07],
  [2.5, 1.03, 0.14],
];
export function homePose(index: number) {
  const [x, z, yaw] = placements[index % placements.length];
  const extra = Math.floor(index / placements.length);
  return {
    x: x + Math.sin(extra) * 0.32,
    z: z + Math.sin(extra * 1.9) * 0.32,
    yaw: yaw + Math.sin(extra * 2.1) * 0.1,
  };
}
export function makePaper(index: number): Paper {
  return {
    ...homePose(index),
    vx: 0,
    vz: 0,
    spin: 0,
    stroke: -1,
    exposure: 0,
    lastWind: -Infinity,
    returning: false,
  };
}

export function boundPaper(p: Paper, halfWidth: number, halfDepth: number) {
  const c = Math.abs(Math.cos(p.yaw)),
    s = Math.abs(Math.sin(p.yaw));
  const edgeX = halfWidth - (c * PAPER_WIDTH + s * PAPER_HEIGHT) * 0.5;
  const edgeZ = halfDepth - (s * PAPER_WIDTH + c * PAPER_HEIGHT) * 0.5;
  if (Math.abs(p.x) > edgeX) {
    p.x = Math.sign(p.x) * edgeX;
    p.vx = 0;
  }
  if (Math.abs(p.z) > edgeZ) {
    p.z = Math.sign(p.z) * edgeZ;
    p.vz = 0;
  }
}

type Footprint = Pick<Paper, 'x' | 'z' | 'yaw'>;
const edgeGap = 0.055;
const maxContactDistanceSq = (Math.hypot(PAPER_WIDTH, PAPER_HEIGHT) + 2 * edgeGap) ** 2;
export const homePortrait = { x: 5.05, z: -2.7, yaw: -0.16, width: 1.25, depth: 1.5 };

// Test both local axes of each rectangle. The contact normal points from a to b.
function contact(a: Footprint, b: Footprint, width = PAPER_WIDTH, depth = PAPER_HEIGHT) {
  const dx = b.x - a.x, dz = b.z - a.z;
  if (dx * dx + dz * dz > maxContactDistanceSq) return null;
  const relative = a.yaw - b.yaw;
  const c = Math.abs(Math.cos(relative)), s = Math.abs(Math.sin(relative));
  let penetration = Infinity, nx = 0, nz = 0;
  for (let i = 0; i < 4; i++) {
    const own = i < 2, alongWidth = i % 2 === 0;
    const angle = (own ? a.yaw : b.yaw) - (alongWidth ? 0 : Math.PI / 2);
    const ax = Math.cos(angle), az = -Math.sin(angle);
    const w = own ? width : PAPER_WIDTH, d = own ? depth : PAPER_HEIGHT;
    const radius = alongWidth
      ? ((own ? PAPER_WIDTH : width) + c * w + s * d) / 2
      : ((own ? PAPER_HEIGHT : depth) + s * w + c * d) / 2;
    const projected = dx * ax + dz * az;
    const amount = radius + edgeGap - Math.abs(projected);
    if (amount <= 0) return null;
    if (amount < penetration) {
      penetration = amount;
      const sign = projected < 0 ? -1 : 1;
      nx = ax * sign;
      nz = az * sign;
    }
  }
  return { nx, nz };
}

function obstacle(p: Paper, papers: Paper[]) {
  const portrait = contact(p, homePortrait, homePortrait.width, homePortrait.depth);
  if (portrait) return { ...portrait, other: null };
  for (const other of papers) {
    if (other === p) continue;
    const hit = contact(p, other);
    if (hit) return { ...hit, other };
  }
  return null;
}

// Sweep in short steps so even a fast gust cannot move a print through another one.
export function movePaper(
  p: Paper, x: number, z: number, yaw: number,
  papers: Paper[], halfWidth: number, halfDepth: number, held: Paper | null = null
) {
  const steps = Math.max(1, Math.ceil((Math.hypot(x - p.x, z - p.z) + Math.abs(yaw - p.yaw)) / 0.12));
  const dx = (x - p.x) / steps, dz = (z - p.z) / steps, turn = (yaw - p.yaw) / steps;
  for (let i = 0; i < steps; i++) {
    const oldX = p.x, oldZ = p.z, oldYaw = p.yaw;
    p.x += dx;
    p.z += dz;
    p.yaw += turn;
    boundPaper(p, halfWidth, halfDepth);
    const hit = obstacle(p, papers);
    if (!hit) continue;
    const { nx, nz } = hit;
    const other = hit.other === held ? null : hit.other;
    const closing = (p.vx - (other?.vx ?? 0)) * nx + (p.vz - (other?.vz ?? 0)) * nz;
    if (closing > 0) {
      const impulse = other ? closing * 0.55 : closing;
      p.vx -= impulse * nx;
      p.vz -= impulse * nz;
      if (other) {
        other.vx += impulse * nx;
        other.vz += impulse * nz;
      }
    }
    // Keep the tangential movement if the neighbouring cards and rim leave room for it.
    const inward = Math.max(0, dx * nx + dz * nz);
    p.x = oldX + dx - inward * nx;
    p.z = oldZ + dz - inward * nz;
    p.yaw = oldYaw;
    p.spin = 0;
    boundPaper(p, halfWidth, halfDepth);
    if (obstacle(p, papers)) {
      p.x = oldX;
      p.z = oldZ;
    }
    break;
  }
}

// An occupied drop lands on the nearest available patch. Its old footprint stays reserved
// while the card is in the air and is always a valid fallback.
export function placePaper(p: Paper, x: number, z: number, papers: Paper[], halfWidth: number, halfDepth: number) {
  const oldX = p.x, oldZ = p.z;
  p.x = x;
  p.z = z;
  boundPaper(p, halfWidth, halfDepth);
  x = p.x;
  z = p.z;
  if (!obstacle(p, papers)) return;
  const maxRadius = Math.hypot(x - oldX, z - oldZ);
  const direction = Math.atan2(oldZ - z, oldX - x);
  for (let radius = 0.14; radius < maxRadius; radius += 0.14) {
    const samples = Math.ceil(2 * Math.PI * radius / 0.23);
    for (let i = 0; i < samples; i++) {
      const angle = direction + i * 2 * Math.PI / samples;
      p.x = x + radius * Math.cos(angle);
      p.z = z + radius * Math.sin(angle);
      boundPaper(p, halfWidth, halfDepth);
      if (!obstacle(p, papers)) return;
    }
  }
  p.x = oldX;
  p.z = oldZ;
}

export function dockDistance(x: number, z: number, well: { x: number; z: number; w: number; d: number }) {
  return Math.hypot((x - well.x) / (0.42 * well.w), (z - well.z) / (0.42 * well.d));
}

export function windImpulse(
  p: Paper,
  stroke: number,
  exposure: number,
  dx: number,
  dz: number,
  torque: number
) {
  if (p.stroke !== stroke) {
    p.stroke = stroke;
    p.exposure = 0;
  }
  const added = Math.max(0, exposure - p.exposure);
  p.exposure = Math.max(p.exposure, exposure);
  p.vx += dx * added;
  p.vz += dz * added;
  p.spin += torque * added * 0.55;
}

export function advanceWind(
  p: Paper, dt: number, papers: Paper[], halfWidth: number, halfDepth: number, held: Paper | null = null
) {
  if (!p.vx && !p.vz && !p.spin) return;
  const friction = 2.75 / 0.7,
    decay = Math.exp(-friction * dt);
  const distance = -Math.expm1(-friction * dt) / friction;
  movePaper(p, p.x + p.vx * distance, p.z + p.vz * distance, p.yaw + p.spin * distance, papers, halfWidth, halfDepth, held);
  p.vx *= decay;
  p.vz *= decay;
  p.spin *= decay;
  if (Math.abs(p.vx) + Math.abs(p.vz) + Math.abs(p.spin) < 0.001) {
    p.vx = 0;
    p.vz = 0;
    p.spin = 0;
  }
}
