import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as three from 'three';

function load(name, dependencies = {}) {
  const file = new URL('../components/desk/scene/' + name + '.ts', import.meta.url);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: (id) => dependencies[id] });
  return exports;
}

const physics = load('paperPhysics');
const { makePaperSurface } = load('PaperSurface', { three, './paperPhysics': physics });
const { makePaper, windImpulse, advanceWind, movePaper, placePaper, boundPaper, dockDistance } = physics;

const travel = [30, 60, 144].map((fps) => {
  const p = makePaper(0);
  const origin = p.x;
  windImpulse(p, 1, 4, 1, 0, 0.3);
  for (let i = 0; i < 2 * fps; i++) advanceWind(p, 1 / fps, [p], 6, 4);
  return p.x - origin;
});
assert.ok(travel[0] > 0.9);
assert.ok(Math.max(...travel) - Math.min(...travel) < 0.001, 'Wind travel depends on elapsed time');

// Check footprints independently from the solver by projecting the four real corners.
function corners(p, w, h) {
  return [-1, 1].flatMap(sx => [-1, 1].map(sz =>
    new three.Vector3(sx * w / 2, 0, sz * h / 2).applyAxisAngle(new three.Vector3(0, 1, 0), p.yaw)
      .add(new three.Vector3(p.x, 0, p.z))));
}
function assertBoard(papers) {
  const prints = [...papers, physics.homePortrait].map(p => corners(p, p.width ?? physics.PAPER_WIDTH, p.depth ?? physics.PAPER_HEIGHT));
  for (const [i, a] of prints.entries()) {
    for (const v of a) assert.ok(Math.abs(v.x) <= 6.000001 && Math.abs(v.z) <= 4.000001, 'A corner crossed the rim');
    for (const b of prints.slice(i + 1)) {
      const axes = [a, b].flatMap(v => [v[1].clone().sub(v[0]).normalize(), v[2].clone().sub(v[0]).normalize()]);
      assert.ok(axes.some(n => {
        const aa = a.map(v => v.dot(n)), bb = b.map(v => v.dot(n));
        return Math.max(...aa) < Math.min(...bb) || Math.max(...bb) < Math.min(...aa);
      }), 'Card footprints must remain separate');
    }
  }
}

for (const fps of [30, 60, 144]) {
  const cards = Array.from({length: 8}, (_, i) => makePaper(i));
  assertBoard(cards);
  for (let i = 0; i < cards.length; i++) {
    const a = cards[i], b = cards[(i + 1) % cards.length];
    placePaper(a, b.x, b.z, cards, 6, 4);
    assertBoard(cards);
    placePaper(a, physics.homePortrait.x, physics.homePortrait.z, cards, 6, 4);
    assertBoard(cards);
  }
  for (let frame = 0; frame < fps * 2; frame++) {
    for (const [i, p] of cards.entries()) {
      if (frame % Math.floor(fps / 3) === 0) {
        windImpulse(p, frame, 28, Math.cos(i + frame), Math.sin(i - frame), 1);
      }
      advanceWind(p, 1 / fps, cards, 6, 4);
    }
    assertBoard(cards);
  }
}
const a = makePaper(0), b = makePaper(1);
Object.assign(a, {x: -4, z: 1, yaw: 0, vx: 16});
Object.assign(b, {x: 0, z: 1, yaw: 0});
movePaper(a, 4, 1, 0, [a, b], 6, 4);
assert.ok(a.x < b.x && b.vx > 0, 'Fast moves stop at the contacted edge and transfer momentum');
const x = a.x, z = a.z;
placePaper(a, x, z - 2, [a, b], 6, 4);
assert.equal(a.x, x);
assert.equal(a.z, z - 2, 'An open drop stays where it was released');
const p = makePaper(0);
windImpulse(p, 5, 2, 1, 0, 0);
windImpulse(p, 5, 2, 1, 0, 0);
assert.equal(p.vx, 2, 'A stroke cannot build infinite energy from repeated pointer events');
p.x = 40;
boundPaper(p, 6, 4);
assert.ok(p.x < 6 && p.vx === 0, 'The complete rotated print stays on the desk');

const well = { x: 4, z: 2, w: 2, d: 2 };
assert.ok(dockDistance(4.7, 2, well) < 1);
const edge = dockDistance(5, 2, well);
assert.ok(edge > 1 && edge < 1.6, 'The magnet can hold through small reversals at the boundary');

const { PAPER_WIDTH: W, PAPER_HEIGHT: H } = physics;
for (const fps of [30, 60, 144]) {
  const surface = makePaperSurface(), mesh = new three.Mesh(surface.geometry);
  const { position: pos, uv, normal } = surface.geometry.attributes;
  const rest = pos.array.slice(), originalUVs = uv.array.slice();
  const dt = 1 / fps;
  const printed = new Set();
  const index = surface.geometry.index.array;
  for (let i = 0; i < index.length; i += 3) {
    const tri = Array.from(index.slice(i, i + 3));
    const us = tri.map(j => uv.getX(j)), vs = tri.map(j => uv.getY(j));
    // Include every triangle that touches the ink, even when all its vertices are in the margin.
    if (Math.max(...us) < 34 / 512 || Math.min(...us) > 478 / 512 ||
        Math.max(...vs) < 31 / 614 || Math.min(...vs) > 580 / 614) continue;
    tri.forEach(j => printed.add(j));
  }
  assert.ok(printed.size > 3);
  const rim = Array.from({length: pos.count}, (_, i) => i).filter(i => uv.getX(i) === 0);
  const mid = rim.find(i => Math.abs(uv.getY(i) - 0.5) < 0.001);
  const tip = rim.find(i => uv.getY(i) === 1);
  const atMiddle = [], atTip = [];
  let maxRock = 0;
  mesh.position.y = 0.94;
  surface.gripAt(0.3, 0.65);
  surface.update(mesh, dt, false);
  for (let frame = 0; frame < fps * 3; frame++) {
    if (frame < Math.round(fps * 0.22)) mesh.position.x += 7 * dt;
    const rock = surface.update(mesh, dt, false);
    maxRock = Math.max(maxRock, rock.length());
    atMiddle.push(pos.getY(mid));
    atTip.push(pos.getY(tip));
    for (const i of printed) {
      assert.equal(pos.getX(i), rest[i * 3]);
      assert.equal(pos.getY(i), 0);
      assert.equal(pos.getZ(i), rest[i * 3 + 2]);
      assert.ok(normal.getY(i) > 0.99999, 'Lighting on the printed face stays flat');
    }
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Math.abs(pos.getX(i)) <= W / 2 + 1e-5 && Math.abs(pos.getZ(i)) <= H / 2 + 1e-5,
        'The waving border stays within its collision footprint');
    }
  }
  assert.deepEqual(uv.array, originalUVs);
  assert.ok(Math.max(...atMiddle) > 0.06 && Math.min(...atMiddle) < -0.01, 'The rim flexes and rebounds after a drag');
  assert.ok(atMiddle.some((h, i) => Math.abs(h - atTip[i]) > 0.018), 'Tips lag the middle of the edge');
  assert.ok(maxRock > 0.09, 'The rigid print rocks with the border');
  assert.deepEqual(pos.array, rest, 'The print settles flat when motion stops');
  mesh.position.x += 0.4;
  surface.update(mesh, dt, false);
  surface.update(mesh, dt, true);
  assert.deepEqual(pos.array, rest, 'Reduced motion flattens a ripple immediately');
  surface.geometry.dispose();
}
const world = load('world', { three });
const board = load('boardGeometry', { three, './world': world }).makeBoardGeometry();
const { WELL } = world;
const { projectLayout } = load('projectLayout', { './world': world });
for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [844, 390], [1280, 720]]) {
  const layout = projectLayout(width, height);
  assert.ok(Math.abs(layout.x + layout.well.x - WELL.x) < 1e-8, 'Reframing keeps the dock aligned on x');
  assert.ok(Math.abs(layout.z + layout.well.z - WELL.z) < 1e-8, 'Reframing keeps the dock aligned on z');
  assert.ok(layout.well.x + WELL.w / 2 < layout.cast.innerW / 2);
  assert.ok(layout.well.z + WELL.d / 2 < layout.cast.innerD / 2);
  assert.ok(layout.top < layout.bottom && layout.left < layout.right);
  assert.ok(layout.bottom < WELL.z - WELL.d / 2, 'The visible projection clears the dock');
}
const ray = new three.Raycaster(new three.Vector3(WELL.x, 2, WELL.z), new three.Vector3(0, -1, 0));
assert.equal(ray.intersectObject(new three.Mesh(board.bed)).length, 0, 'The tray has an open well');
const plug = new three.Mesh(board.plug);
plug.position.y = -WELL.depth;
plug.updateMatrixWorld();
assert.ok(Math.abs(ray.intersectObject(plug)[0].point.y + WELL.depth) < 1e-5, 'The lowered cover catches the ray');
const dockedSurface = makePaperSurface(), dockedPrint = new three.Mesh(dockedSurface.geometry);
dockedPrint.position.set(WELL.x, -WELL.depth + 0.027, WELL.z);
dockedSurface.update(dockedPrint, 1 / 60, false, -WELL.depth);
dockedPrint.position.y += 0.02;
dockedSurface.update(dockedPrint, 1 / 60, false, -WELL.depth);
const dockedVertices = dockedSurface.geometry.attributes.position;
for (let i = 0; i < dockedVertices.count; i++) {
  assert.ok(dockedPrint.position.y + dockedVertices.getY(i) > -WELL.depth, 'Docked paper clears the cover');
}
dockedSurface.geometry.dispose();
Object.values(board).forEach(geometry => geometry.dispose());
console.log('Project paper checks passed at 30, 60, and 144 Hz.');
