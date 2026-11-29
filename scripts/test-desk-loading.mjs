import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../components/desk/store.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

function setup() {
  const requests = [];
  let resolveFonts, rejectFonts;
  const fonts = new Promise((resolve, reject) => { resolveFonts = resolve; rejectFonts = reject; });
  class Image {
    constructor() { requests.push(this); }
    decode() { return Promise.resolve(); }
  }
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, Image, window: {},
    document: { fonts: { load: () => fonts } },
    require(name) {
      if (name === 'react') return { useSyncExternalStore() {} };
      if (name === './fonts') return { families: { display: 'display', hand: 'hand', mono: 'mono' } };
      if (name === './content') return { PORTRAIT: '/portrait.webp', work: [{ photo: '/project.webp' }] };
      throw new Error(`The UI store must not load a renderer: ${name}`);
    },
  });
  return { ...exports, requests, resolveFonts, rejectFonts };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

{
  const app = setup();
  app.startLoading();
  app.startLoading();
  assert.equal(app.requests.length, 2, 'Loading is idempotent');
  app.resolveFonts([]);
  await flush();
  assert.equal(app.desk.assetsReady, false, 'Fonts alone do not release photo textures');
  for (const image of app.requests) image.onload();
  await flush();
  assert.equal(app.desk.assetsReady, true, 'Decoded images and fonts release textures');
  assert.ok(app.desk.progress < 1, 'Assets alone do not dismiss the scene loader');
  app.markWorldReady();
  assert.equal(app.desk.progress, 1, 'A rendered scene completes startup');
  app.markWorldReady();
  app.requests[0].onload();
  await flush();
  assert.equal(app.desk.progress, 1, 'Repeated callbacks cannot overcount progress');
}

{
  const app = setup();
  app.markWorldReady();
  app.startLoading();
  app.rejectFonts(new Error('Font unavailable'));
  app.requests[0].onerror();
  app.requests[1].decode = () => Promise.reject(new Error('Decode unavailable'));
  app.requests[1].onload();
  await flush();
  assert.equal(app.desk.assetsReady, true, 'Failed assets still allow drawn covers and fallback fonts');
  assert.equal(app.desk.progress, 1, 'An early scene and failed assets cannot strand the loader');
  assert.equal(app.images['/portrait.webp'], undefined, 'A failed photo uses its drawn fallback');
}

console.log('Desk startup checks passed.');
