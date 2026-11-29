import { BufferGeometry, Float32BufferAttribute, Path, Shape, ShapeGeometry, Vector2 } from 'three';
import { FLOOR_Y, SLAB, WELL } from './world';

type Ring = { w: number; d: number; radius: number; y: number; shade: number };
const trayRadius = 0.44;
const wellRadius = 0.16;

function outline(w: number, d: number, radius: number) {
  const points: Vector2[] = [];
  for (let corner = 0; corner < 4; corner++) {
    const cx = (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - radius);
    const cz = (corner < 2 ? 1 : -1) * (d / 2 - radius);
    for (let step = 0; step <= 9; step++) {
      const angle = (corner + step / 9) * Math.PI / 2;
      points.push(new Vector2(cx + radius * Math.cos(angle), cz + radius * Math.sin(angle)));
    }
  }
  return points;
}

// A continuous section through the outer shoulder, rounded lip and inner wall of the casting.
function casting(rings: Ring[], slab: typeof SLAB, x = 0, z = 0) {
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = [];
  rings.forEach((ring, level) => {
    const points = outline(ring.w, ring.d, ring.radius);
    points.forEach((point, i) => {
      const px = point.x + x, pz = point.y + z;
      positions.push(px, ring.y, pz);
      colors.push(ring.shade, ring.shade, ring.shade);
      uvs.push(0.5 + px / slab.w, 0.5 - pz / slab.d);
      if (level === 0) return;
      const a = (level - 1) * points.length + i;
      const b = (level - 1) * points.length + (i + 1) % points.length;
      indices.push(a, a + points.length, b, b, a + points.length, b + points.length);
    });
  });
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function surface(plug: boolean, slab: typeof SLAB, well: typeof WELL) {
  const path = (w: number, d: number, radius: number, x = 0, z = 0) =>
    outline(w, d, radius).map(p => new Vector2(p.x + x, -(p.y + z)));
  const shape = new Shape(plug
    ? path(well.w - 0.064, well.d - 0.064, wellRadius - 0.032, well.x, well.z)
    : path(slab.innerW, slab.innerD, trayRadius));
  if (!plug) shape.holes.push(new Path(path(well.w, well.d, wellRadius, well.x, well.z)));
  const geometry = new ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + position.getX(i) / slab.w, 0.5 - position.getZ(i) / slab.d);
  }
  return geometry;
}

export function makeBoardGeometry(slab = SLAB, well = WELL) {
  const ring = (w: number, d: number, radius: number, y: number, shade: number): Ring =>
    ({ w, d, radius, y, shade });
  return {
    lip: casting([
      ring(slab.w - 0.12, slab.d - 0.12, 0.55, FLOOR_Y, 0.54),
      ring(slab.w, slab.d, 0.6, 0.27, 0.76),
      ring(slab.w - 0.03, slab.d - 0.03, 0.59, 0.37, 0.94),
      ring(slab.w - 0.13, slab.d - 0.13, 0.55, 0.42, 1),
      ring(slab.innerW + 0.29, slab.innerD + 0.29, 0.56, 0.42, 1),
      ring(slab.innerW + 0.17, slab.innerD + 0.17, 0.51, 0.395, 0.88),
      ring(slab.innerW + 0.08, slab.innerD + 0.08, 0.47, 0.30, 0.60),
      ring(slab.innerW + 0.04, slab.innerD + 0.04, 0.46, 0.065, 0.42),
      ring(slab.innerW, slab.innerD, trayRadius, 0, 0.43),
    ], slab),
    bed: surface(false, slab, well),
    throat: casting([
      ring(well.w, well.d, wellRadius, 0, 0.91),
      ring(well.w - 0.042, well.d - 0.042, wellRadius - 0.021, -0.025, 0.70),
      ring(well.w - 0.064, well.d - 0.064, wellRadius - 0.032, -well.depth - 0.06, 0.43),
    ], slab, well.x, well.z),
    plug: surface(true, slab, well),
  };
}
