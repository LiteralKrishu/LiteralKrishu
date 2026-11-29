import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector2, Vector3 } from 'three';
import { PAPER_HEIGHT as H, PAPER_WIDTH as W } from './paperPhysics';

// Four concentric outlines form the narrow paper margin. The innermost outline
// and the centre are coplanar and have flat normals across the entire printed area.
const outlines = [
  { inset: 0, bend: 1 },
  { inset: 0.48, bend: 0.32 },
  { inset: 0.87, bend: 0 },
  { inset: 1, bend: 0 },
];
const margin = 0.087;
const perimeter: Vector2[] = [];
for (let i = 0; i < 10; i++) perimeter.push(new Vector2(-1 + i / 5, -1));
for (let i = 0; i < 12; i++) perimeter.push(new Vector2(1, -1 + i / 6));
for (let i = 0; i < 10; i++) perimeter.push(new Vector2(1 - i / 5, 1));
for (let i = 0; i < 12; i++) perimeter.push(new Vector2(-1, 1 - i / 6));

export function makePaperSurface() {
  const count = perimeter.length;
  const center = count * outlines.length;
  const positions = new BufferAttribute(new Float32Array((center + 1) * 3), 3).setUsage(DynamicDrawUsage);
  const uv = new BufferAttribute(new Float32Array((center + 1) * 2), 2);
  const indices: number[] = [];
  outlines.forEach(({ inset }, ring) => {
    perimeter.forEach(({ x, y: z }, i) => {
      const vertex = ring * count + i;
      const next = ring * count + (i + 1) % count;
      const px = x * (W / 2 - margin * inset), pz = z * (H / 2 - margin * inset);
      positions.setXYZ(vertex, px, 0, pz);
      uv.setXY(vertex, 0.5 + px / W, 0.5 - pz / H);
      if (ring === outlines.length - 1) indices.push(vertex, center, next);
      else indices.push(vertex, vertex + count, next, next, vertex + count, next + count);
    });
  });
  uv.setXY(center, 0.5, 0.5);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('uv', uv);
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 0.13;

  const previous = new Vector3();
  const height = new Float32Array(count), velocity = new Float32Array(count), target = new Float32Array(count);
  const grip = new Vector2(), rock = new Vector2();
  let initialized = false, moving = false;

  function gripAt(u: number, v: number) {
    grip.set(2 * u - 1, 1 - 2 * v);
  }

  function update(mesh: Mesh, dt: number, still: boolean, floorY = 0) {
    const dx = mesh.position.x - previous.x, dy = mesh.position.y - previous.y, dz = mesh.position.z - previous.z;
    previous.copy(mesh.position);
    if (!initialized || dt <= 0) {
      initialized = true;
      return rock;
    }
    const speed = Math.hypot(dx, dy, dz) / dt;
    if (!moving && (still || speed < 0.003)) return rock;

    // Drive the rim in the paper's local axes. The tips farthest from the grip lag on pickup.
    const gain = still ? 0 : 1 / (dt * (speed + 2.4));
    const c = Math.cos(mesh.rotation.y), s = Math.sin(mesh.rotation.y);
    const vx = (c * dx - s * dz) * gain, vz = (s * dx + c * dz) * gain;
    for (let i = 0; i < count; i++) {
      const { x, y: z } = perimeter[i];
      const reach = Math.hypot(x - grip.x, z - grip.y);
      target[i] = -0.098 * (x * vx + z * vz) - 0.065 * dy * gain * reach;
    }

    // Each edge segment pulls on its two neighbours. The short substeps keep the
    // travelling ripple and its rebound consistent across different frame rates.
    const steps = Math.ceil(dt * 120), step = dt / steps;
    for (let sub = 0; sub < steps; sub++) {
      for (let i = 0; i < count; i++) {
        const prev = height[(i + count - 1) % count], next = height[(i + 1) % count];
        const corner = Math.abs(perimeter[i].x * perimeter[i].y);
        const spring = (target[i] - height[i]) * (265 - 155 * corner);
        velocity[i] += (spring + 370 * (prev + next - 2 * height[i]) - 8.5 * velocity[i]) * step;
      }
      for (let i = 0; i < count; i++) height[i] += velocity[i] * step;
    }

    moving = !still && height.some((h, i) => Math.abs(h) > 0.0002 || Math.abs(velocity[i]) > 0.002);
    const clearance = Math.max(0, mesh.position.y - floorY - 0.29);
    rock.set(0, 0);
    for (let i = 0; i < count; i++) {
      if (!moving) height[i] = velocity[i] = 0;
      const { x, y: z } = perimeter[i];
      const h = Math.max(-clearance, -0.12, Math.min(0.12, height[i]));
      rock.x -= z * h;
      rock.y += x * h;
      // A bending margin also shortens in projection. Move only its blank outer rows inward.
      const tuck = Math.min(margin * 0.64, h * h / (2 * margin));
      for (let ring = 0; ring < 2; ring++) {
        const { inset, bend } = outlines[ring];
        const insetAtTip = margin * inset + tuck * bend;
        positions.setXYZ(ring * count + i, x * (W / 2 - insetAtTip), h * bend, z * (H / 2 - insetAtTip));
      }
    }
    rock.multiplyScalar(3.6 / count * Math.min(1, clearance / 0.3));
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    return rock;
  }

  return { geometry, gripAt, update };
}
