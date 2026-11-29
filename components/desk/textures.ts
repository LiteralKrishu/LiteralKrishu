'use client';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { families } from './fonts';
import { drawLeaves } from './leaves';
import { splitWin, type Slide, type WorkItem } from './content';

// Every surface is drawn procedurally on a canvas; the only bitmaps are the user's own photos.

function rng(seed: number) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const hash = (text: string) => text.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}
function texture(c: HTMLCanvasElement, anisotropy = 8) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}
function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, rand: () => number, light: string, dark: string) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rand() > 0.5 ? light : dark;
    ctx.fillRect(rand() * w, rand() * h, rand() * 2 + 0.5, rand() * 2 + 0.5);
  }
}

/** Warm concrete slab: blotches, pores and a few hairline cracks. Built once and shared by every slab. */
let concrete: CanvasTexture | null = null;
export function concreteTexture() {
  return (concrete ??= buildConcrete());
}
function buildConcrete() {
  const S = 2048;
  const [c, ctx] = canvas(S, S);
  const rand = rng(11);
  ctx.fillStyle = '#877869';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const x = rand() * S, y = rand() * S, r = 60 + rand() * 320;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rand() > 0.5 ? '255,245,230' : '40,30,22';
    g.addColorStop(0, `rgba(${tone},${0.05 + rand() * 0.06})`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  speckle(ctx, S, S, 160000, rand, 'rgba(255,248,236,0.16)', 'rgba(30,22,16,0.2)');
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(28,20,14,${0.25 + rand() * 0.35})`;
    ctx.beginPath();
    ctx.arc(rand() * S, rand() * S, rand() * 3 + 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    let x = rand() * S, y = rand() * S, a = rand() * Math.PI * 2;
    ctx.strokeStyle = `rgba(30,22,16,${0.25 + rand() * 0.3})`;
    ctx.lineWidth = 1 + rand() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 40; k++) {
      a += (rand() - 0.5) * 0.9;
      x += Math.cos(a) * 14;
      y += Math.sin(a) * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return texture(c, 16);
}

/** Light cookie for the sun: dappled leaf shadows. White passes light, black blocks it. */
export function leafGoboTexture() {
  const c = drawLeaves(512);
  const ctx = c.getContext('2d')!;
  // Fade to white near the edge so the light pool has no hard square.
  const g = ctx.createRadialGradient(256, 256, 512 * 0.3, 256, 256, 512 * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0.65)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);
  return texture(c, 1);
}

/** A single branch mask projected by the home sunlight across every receiving surface. */
export function deskSunTexture() {
  const [canopy, ink] = canvas(512, 512);
  const [light, ctx] = canvas(512, 512);
  const rand = rng(37);
  function branch(x: number, y: number, angle: number, length: number, depth: number) {
    const bend = (rand() - 0.5) * 0.42;
    ink.fillStyle = ink.strokeStyle = '#403d39';
    ink.lineWidth = 0.55 + depth * 0.85;
    ink.lineCap = 'round';
    ink.beginPath();
    ink.moveTo(x, y);
    const endX = x + Math.cos(angle + bend) * length, endY = y + Math.sin(angle + bend) * length;
    ink.quadraticCurveTo(x + Math.cos(angle) * length / 2, y + Math.sin(angle) * length / 2, endX, endY);
    ink.stroke();
    if (depth > 0) {
      branch(endX, endY, angle + bend - 0.51, length * 0.7, depth - 1);
      branch(endX, endY, angle + bend + 0.62, length * 0.62, depth - 1);
    } else {
      for (let i = 1; i <= 5; i++) {
        const t = i / 5;
        const direction = angle + (i % 2 ? 1 : -1) * (0.55 + rand() * 0.6);
        const span = 4 + rand() * 6;
        ink.beginPath();
        ink.ellipse(x + (endX - x) * t + Math.cos(direction) * span * 0.7,
          y + (endY - y) * t + Math.sin(direction) * span * 0.7,
          span, span * 0.37, direction, 0, Math.PI * 2);
        ink.fill();
      }
    }
  }
  branch(51, 405, -0.65, 72, 3);
  branch(156, 470, -1.38, 65, 3);
  branch(232, 424, -1.38, 67, 3);
  branch(468, 116, 2.48, 63, 3);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 512, 512);
  ctx.filter = 'blur(1.6px)';
  ctx.drawImage(canopy, 0, 0);
  return texture(light, 1);
}

/** Self-healing cutting mat for the lab. */
export function matTexture() {
  const W = 2048, H = 1400;
  const [c, ctx] = canvas(W, H);
  const rand = rng(3);
  ctx.fillStyle = '#1d2724';
  ctx.fillRect(0, 0, W, H);
  speckle(ctx, W, H, 50000, rand, 'rgba(255,255,255,0.04)', 'rgba(0,0,0,0.18)');
  const step = W / 44;
  for (let i = 0; i * step <= W; i++) {
    ctx.fillStyle = i % 5 === 0 ? 'rgba(230,240,235,0.22)' : 'rgba(230,240,235,0.08)';
    ctx.fillRect(i * step, 0, i % 5 === 0 ? 2 : 1, H);
  }
  for (let j = 0; j * step <= H; j++) {
    ctx.fillStyle = j % 5 === 0 ? 'rgba(230,240,235,0.22)' : 'rgba(230,240,235,0.08)';
    ctx.fillRect(0, j * step, W, j % 5 === 0 ? 2 : 1);
  }
  ctx.strokeStyle = 'rgba(230,240,235,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(W * 0.62, H * 0.78);
    const a = (-Math.PI / 2) * (i / 5);
    ctx.lineTo(W * 0.62 + Math.cos(a) * 340, H * 0.78 + Math.sin(a) * 340);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(230,240,235,0.3)';
  ctx.font = `400 26px ${families.mono}`;
  ctx.fillText('LAB / NOTES FROM THE BENCH', step * 1.2, H - step * 0.9);
  return texture(c, 16);
}

// Two-ink bookplates for projects without a screenshot, drawn in a 100-unit print area.
const bookplates: Record<string, { ink: string; stock: string; drawing: string }> = {
  'agent-extension': {
    ink: '#253e53', stock: '#acd0db',
    drawing: 'M10 18h80v62H10z M10 33h80 M19 25h3m5 0h3 M24 48h17m-8-8v16 M24 68h17 M51 48h26m-26 20h19',
  },
  scopecheck: {
    ink: '#723e21', stock: '#edbf80',
    drawing: 'M26 19H16v70h65V19H69 M36 10h25v16H36z M27 44l4 5 10-12m7 7h18 M27 65l4 5 10-12m7 7h18',
  },
  saathi: {
    ink: '#224b40', stock: '#afd2b2',
    drawing: 'M11 36V22h29l9 10h30v9 M12 45h76l-9 37H17z M32 62h25m-25 9h16',
  },
  'nykaa-copilot': {
    ink: '#662e49', stock: '#eab4bb',
    drawing: 'M23 80V48h19v32z M25 48V31l15-13v30 M20 81h25v8H20z M58 28h23v11H58z M58 51h23v11H58z M58 74h23v11H58z',
  },
  wobble: {
    ink: '#3f3c68', stock: '#c5bddc',
    drawing: 'M12 20h76v62H12z M12 34h76 M22 47l8 7-8 7m17 0h13 M58 65l7 7 14-18',
  },
};

/** 512x512 cover for a project: the user's screenshot, or a drawn card when there is none. */
export function coverCanvas(item: Pick<WorkItem, 'slug' | 'title' | 'category' | 'year'>, photo?: HTMLImageElement) {
  const S = 512;
  const [c, ctx] = canvas(S, S);
  if (photo) {
    const scale = Math.max(S / photo.width, S / photo.height);
    const w = photo.width * scale, h = photo.height * scale;
    ctx.drawImage(photo, (S - w) / 2, (S - h) / 2, w, h);
  } else {
    const plate = bookplates[item.slug];
    ctx.fillStyle = plate?.stock ?? '#dfd2b3';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = ctx.strokeStyle = plate?.ink ?? '#29473a';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, S - 36, S - 36);
    ctx.font = `600 18px ${families.mono}`;
    ctx.fillText(item.category, 38, 59, S - 150);
    ctx.textAlign = 'right';
    ctx.fillText(item.year, S - 38, 59);
    if (plate) {
      ctx.save();
      ctx.translate(110, 74);
      ctx.scale(2.9, 2.9);
      ctx.lineWidth = 4.4;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.stroke(new Path2D(plate.drawing));
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.font = `400 68px ${families.display}`;
    ctx.fillText(item.title, S / 2, S - 63, S - 76);
  }
  // Warm film tint and a soft vignette so every cover feels like the same camera.
  ctx.fillStyle = 'rgba(255,190,120,0.08)';
  ctx.fillRect(0, 0, S, S);
  const v = ctx.createRadialGradient(S / 2, S / 2, S * 0.35, S / 2, S / 2, S * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, S, S);
  return c;
}

/** The printed side of a polaroid: paper frame, photo, handwritten caption. */
export function polaroidTexture(cover: CanvasImageSource, caption: string, seed: string) {
  const W = 512, H = 614;
  const [c, ctx] = canvas(W, H);
  const rand = rng(hash(seed));
  ctx.fillStyle = '#efe9dd';
  ctx.fillRect(0, 0, W, H);
  speckle(ctx, W, H, 9000, rand, 'rgba(255,255,255,0.5)', 'rgba(120,100,80,0.12)');
  ctx.drawImage(cover, 34, 34, 444, 444);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.strokeRect(34, 34, 444, 444);
  ctx.fillStyle = '#2b2520';
  ctx.font = `600 50px ${families.hand}`;
  ctx.textAlign = 'center';
  ctx.save();
  ctx.translate(W / 2, 560);
  ctx.rotate((rand() - 0.5) * 0.06);
  ctx.fillText(caption, 0, 0);
  ctx.restore();
  return texture(c);
}

/** Big worn lettering printed on the slab. Redraw with `draw` to change the words. */
export function slabText(width: number, height: number) {
  const [c, ctx] = canvas(width, height);
  const t = texture(c);
  const draw = (lines: string[], align: CanvasTextAlign = 'left', seed = 1) => {
    const rand = rng(seed);
    ctx.clearRect(0, 0, width, height);
    ctx.font = `800 100px ${families.display}`;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const size = Math.min((height / lines.length) * 0.86, (100 * width * 0.98) / widest);
    ctx.font = `800 ${size}px ${families.display}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ece6db';
    const x = align === 'center' ? width / 2 : 0;
    lines.forEach((line, i) => ctx.fillText(line, x, size * (i + 0.9)));
    // Wear: knock out specks and scuffs so the concrete shows through.
    ctx.globalCompositeOperation = 'destination-out';
    speckle(ctx, width, height, (width * height) / 90, rand, 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0.55)');
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.3 + rand() * 0.5})`;
      ctx.beginPath();
      ctx.ellipse(rand() * width, rand() * height, 4 + rand() * 30, 2 + rand() * 6, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    t.needsUpdate = true;
  };
  return { texture: t, draw };
}

/** Letter tile for the Spring Type experiment. */
export function tileTexture(letter: string, points: number) {
  const S = 256;
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = '#ebe2d0';
  ctx.fillRect(0, 0, S, S);
  speckle(ctx, S, S, 2500, rng(letter.charCodeAt(0)), 'rgba(255,255,255,0.5)', 'rgba(120,90,60,0.15)');
  ctx.fillStyle = '#1c1714';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 150px ${families.display}`;
  ctx.fillText(letter, S / 2, S / 2 + 8);
  ctx.font = `600 34px ${families.mono}`;
  ctx.fillText(String(points), S - 30, S - 30);
  return texture(c);
}

/** Ruled index card for the About station. */
export function indexCardTexture(lines: string[]) {
  const W = 1024, H = 640;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#f3eee4';
  ctx.fillRect(0, 0, W, H);
  speckle(ctx, W, H, 12000, rng(9), 'rgba(255,255,255,0.6)', 'rgba(120,100,80,0.1)');
  ctx.fillStyle = 'rgba(70,110,170,0.35)';
  for (let y = 150; y < H; y += 62) ctx.fillRect(0, y, W, 2);
  ctx.fillStyle = 'rgba(200,60,60,0.5)';
  ctx.fillRect(0, 108, W, 3);
  ctx.fillStyle = '#25201b';
  ctx.font = `600 64px ${families.hand}`;
  ctx.fillText(lines[0], 60, 88);
  ctx.font = `600 44px ${families.hand}`;
  lines.slice(1).forEach((line, i) => ctx.fillText(line, 60, 202 + i * 62));
  return texture(c);
}


// ---- projected project slides ------------------------------------------------------------

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(test).width > maxWidth) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest font size (down to `min`) at which `text` wraps into the box; long copy shrinks instead of clipping. */
function fitText(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, maxWidth: number, maxHeight: number, start: number, min: number, leading = 1.45) {
  for (let size = start; ; size -= 2) {
    ctx.font = font(size);
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length * size * leading <= maxHeight || size <= min) return { size, lines, step: size * leading };
  }
}

const SLIDE_W = 1200, SLIDE_H = 750, PAD = 84;

/** One projected slide: the project's photo or drawn cover, or a page of its own text. */
export function slideTexture(slide: Slide, item: WorkItem, index: number, total: number, photo?: HTMLImageElement) {
  const [c, ctx] = canvas(SLIDE_W, SLIDE_H);
  ctx.fillStyle = '#17120e';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
  const mono = (size: number, weight = 400) => `${weight} ${size}px ${families.mono}`;
  const display = (size: number) => `800 ${size}px ${families.display}`;

  if (slide.kind === 'cover' || slide.kind === 'image') {
    if (photo) {
      const scale = Math.min(SLIDE_W / photo.width, SLIDE_H / photo.height);
      ctx.fillStyle = item.slug === 'scopecheck' ? '#263eb1' : '#302e29';
      ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
      ctx.drawImage(photo, (SLIDE_W - photo.width * scale) / 2, (SLIDE_H - photo.height * scale) / 2, photo.width * scale, photo.height * scale);
    } else {
      const plate = bookplates[item.slug];
      ctx.fillStyle = plate?.stock ?? '#dfd2b3';
      ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
      const cover = coverCanvas(item);
      ctx.drawImage(cover, (SLIDE_W - SLIDE_H) / 2, 0, SLIDE_H, SLIDE_H);
    }
    return texture(c);
  } else {
    ctx.fillStyle = index % 2 ? '#f1e9dc' : '#e4ddcd';
    ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
    const width = SLIDE_W - PAD * 2;
    ctx.textAlign = slide.kind === 'next' ? 'center' : 'left';
    const x = slide.kind === 'next' ? SLIDE_W / 2 : PAD;
    ctx.fillStyle = '#785139';
    ctx.font = mono(26, 600);
    ctx.fillText(slide.kicker.toUpperCase(), x, slide.kind === 'next' ? 300 : 122);
    ctx.fillStyle = '#232c29';
    const heading = fitText(ctx, slide.heading, display, width, slide.kind === 'next' ? 240 : 110, slide.kind === 'next' ? 150 : 84, 40, 1.1);
    ctx.font = display(heading.size);
    heading.lines.forEach((l, i) => ctx.fillText(l, x, (slide.kind === 'next' ? 300 : 122) + heading.step * (i + 1)));
    const top = (slide.kind === 'next' ? 300 : 122) + heading.step * heading.lines.length + 54;
    const bottom = SLIDE_H - PAD - 40;
    if (slide.kind === 'text') {
      const bodyFont = (n: number) => `400 ${n}px Arial, sans-serif`;
      const body = fitText(ctx, slide.body, bodyFont, width, bottom - top, 48, 23);
      ctx.font = bodyFont(body.size);
      body.lines.forEach((l, i) => ctx.fillText(l, x, top + body.size + body.step * i));
    } else if (slide.kind === 'list') {
      const noteSpace = slide.note ? 110 : 0;
      const text = slide.items.map((i) => `— ${i}`).join('\n');
      let size = 56;
      let lines: string[] = [];
      for (; size >= 22; size -= 2) {
        ctx.font = mono(size);
        lines = text.split('\n').flatMap((l) => wrap(ctx, l, width));
        if (lines.length * size * 1.45 <= bottom - top - noteSpace) break;
      }
      ctx.font = mono(size);
      lines.forEach((l, i) => ctx.fillText(l, x, top + size + size * 1.45 * i));
      if (slide.note) {
        ctx.fillStyle = '#5d5b50';
        const note = fitText(ctx, slide.note, (n) => mono(n), width, noteSpace - 16, 24, 16);
        ctx.font = mono(note.size);
        note.lines.forEach((l, i) => ctx.fillText(l, x, bottom - noteSpace + 16 + note.size + note.step * i));
      }
    } else {
      ctx.fillStyle = '#5d5b50';
      ctx.font = mono(26);
      ctx.fillText('Click to open it  →', x, top + 40);
    }
  }
  ctx.fillStyle = '#615e54';
  ctx.font = mono(22);
  ctx.textAlign = 'right';
  ctx.fillText(`${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, SLIDE_W - PAD, 122);
  return texture(c);
}

/** Soft-edged mask so projected slides fade out like a beam rather than ending in a hard rectangle. */
export function softEdgeTexture() {
  const [c, ctx] = canvas(240, 160);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 240, 160);
  ctx.fillStyle = '#fff';
  ctx.fillRect(12, 12, 216, 136);
  const [small, sctx] = canvas(30, 20);
  sctx.drawImage(c, 0, 0, 30, 20);
  ctx.clearRect(0, 0, 240, 160);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, 240, 160);
  const t = new CanvasTexture(c);
  return t;
}

// ---- station props ----------------------------------------------------------------------

/** A win as a clean award card: date, headline and event in large type. The full write-up lives in the panel. */
export function awardCardTexture(win: { title: string; date: string }, index: number) {
  const W = 1024, H = 640;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#f3eee4';
  ctx.fillRect(0, 0, W, H);
  speckle(ctx, W, H, 2500, rng(index + 41), 'rgba(255,255,255,0.5)', 'rgba(120,100,80,0.06)');
  ctx.fillStyle = '#6e2412';
  ctx.fillRect(0, 0, 18, H); // ribbon-coloured spine
  const [head, event] = splitWin(win.title);
  ctx.font = `600 34px ${families.mono}`;
  ctx.fillText(win.date.toUpperCase(), 70, 96);
  ctx.fillStyle = '#171310';
  const title = fitText(ctx, head.toUpperCase(), (n) => `800 ${n}px ${families.display}`, W - 140, 250, 104, 52, 1.04);
  ctx.font = `800 ${title.size}px ${families.display}`;
  title.lines.forEach((l, i) => ctx.fillText(l, 70, 150 + title.step * (i + 0.85)));
  if (event) {
    ctx.fillStyle = '#3d342d';
    const sub = fitText(ctx, event, (n) => `500 ${n}px ${families.display}`, W - 320, 150, 44, 26, 1.2);
    ctx.font = `500 ${sub.size}px ${families.display}`;
    sub.lines.forEach((l, i) => ctx.fillText(l, 70, H - 70 - sub.step * (sub.lines.length - 1 - i)));
  }
  return texture(c);
}

/** Fallback face until the shelf thumbnails arrive. Artwork uses a 768 × 544 coordinate system. */
export function certificateTexture(cert: { title: string; issuer?: string; category: string; certificateRecordDate?: string; distinction?: string }, index: number) {
  const W = 768, H = 544;
  const [c, ctx] = canvas(W / 2, H / 2);
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = index % 3 === 0 ? '#f3eee2' : index % 3 === 1 ? '#efe7d6' : '#f5f1e8';
  ctx.fillRect(0, 0, W, H);
  speckle(ctx, W, H, 7000, rng(index + 7), 'rgba(255,255,255,0.6)', 'rgba(120,100,80,0.1)');
  ctx.strokeStyle = 'rgba(94,80,69,0.7)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, W - 36, H - 36);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, W - 64, H - 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6e2412';
  ctx.font = `600 18px ${families.mono}`;
  ctx.fillText(cert.category.toUpperCase(), W / 2, 86);
  ctx.fillStyle = '#171310';
  const title = fitText(ctx, cert.title, (n) => `800 ${n}px ${families.display}`, W - 140, 170, 44, 22, 1.15);
  ctx.font = `800 ${title.size}px ${families.display}`;
  title.lines.forEach((l, i) => ctx.fillText(l, W / 2, 130 + title.step * (i + 0.8)));
  ctx.fillStyle = '#3d342d';
  const issuer = fitText(ctx, cert.issuer ?? '', (n) => `400 ${n}px ${families.mono}`, W - 160, 70, 22, 14);
  ctx.font = `400 ${issuer.size}px ${families.mono}`;
  issuer.lines.forEach((l, i) => ctx.fillText(l, W / 2, 330 + issuer.step * i));
  ctx.font = `600 18px ${families.mono}`;
  ctx.fillText([cert.distinction, cert.certificateRecordDate].filter(Boolean).join(' · '), W / 2, 430);
  ctx.fillStyle = 'rgba(110,36,18,0.85)';
  ctx.beginPath();
  ctx.arc(W - 110, H - 100, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(241,235,223,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(W - 110, H - 100, 28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  return texture(c, 4);
}

export function shelfWoodTexture() {
  const [c, ctx] = canvas(768, 64);
  const rand = rng(132);
  ctx.fillStyle = '#92694a';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 150; i++) {
    const x = rand() * c.width, y = rand() * c.height;
    ctx.strokeStyle = i % 3 ? 'rgba(60,34,20,.16)' : 'rgba(240,201,153,.25)';
    ctx.lineWidth = 0.3 + rand();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 95, y - 2, x + 70 + rand() * 320, y + rand() * 2);
    ctx.stroke();
  }
  return texture(c);
}

/** Skill ball skin: its colour with the short mark printed on both sides. */
export function techBallTexture(mark: string, color: string) {
  const W = 512, H = 256;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#171310';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 64px ${families.display}`;
  ctx.font = `800 ${Math.min(64, (64 * 200) / ctx.measureText(mark).width)}px ${families.display}`;
  ctx.fillText(mark, W * 0.25, H / 2);
  ctx.fillText(mark, W * 0.75, H / 2);
  return texture(c, 4);
}

/** Green-on-black screen for the terminal station; call draw() to redraw its lines. */
export function terminalScreen() {
  const W = 1024, H = 720;
  const [c, ctx] = canvas(W, H);
  const t = texture(c);
  const draw = (lines: string[], caret: boolean) => {
    ctx.fillStyle = '#0d120e';
    ctx.fillRect(0, 0, W, H);
    ctx.font = `400 40px ${families.mono}`;
    ctx.textBaseline = 'top';
    const shown = lines.slice(-13);
    shown.forEach((line, i) => {
      ctx.fillStyle = line.startsWith('$') ? '#e9a77a' : '#b9e6c2';
      ctx.fillText(line, 40, 36 + i * 52);
    });
    if (caret) {
      const last = shown[shown.length - 1] ?? '';
      ctx.fillStyle = '#b9e6c2';
      ctx.fillRect(40 + ctx.measureText(last).width + 4, 36 + (shown.length - 1) * 52, 20, 42);
    }
    // Scanlines and a soft vignette sell the old monitor.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    t.needsUpdate = true;
  };
  return { texture: t, draw };
}

/** Top of a small keyboard. */
export function keyboardTexture() {
  const W = 1024, H = 384;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#2a2420';
  ctx.fillRect(0, 0, W, H);
  const rows = [14, 14, 13, 12];
  rows.forEach((n, r) => {
    const key = (W - 60) / 14.5;
    for (let k = 0; k < n; k++) {
      const x = 30 + k * key + r * key * 0.25;
      ctx.fillStyle = '#d9d0c2';
      ctx.fillRect(x + 4, 24 + r * 74 + 4, key - 8, 62);
    }
  });
  ctx.fillStyle = '#d9d0c2';
  ctx.fillRect(30 + (W - 60) / 14.5 * 3.5, 24 + 4 * 74 + 4, (W - 60) / 14.5 * 6.5, 50);
  return texture(c);
}

/** Paint chip for the palette at the About station. */
export function paintChipTexture(name: string, hex: string) {
  const W = 256, H = 360;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#f3eee4';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = hex;
  ctx.fillRect(16, 16, W - 32, 240);
  ctx.fillStyle = '#171310';
  ctx.font = `800 30px ${families.display}`;
  ctx.fillText(name, 18, 300);
  ctx.font = `400 22px ${families.mono}`;
  ctx.fillText(hex, 18, 336);
  return texture(c, 4);
}

/** Press an "ON RECORD" stamp onto a certificate's printed face. */
export function stampCertificate(t: CanvasTexture, seed: number) {
  const c = t.image as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  const rand = rng(seed + 97);
  ctx.save();
  ctx.translate(c.width * 0.68, c.height * 0.62);
  ctx.scale(c.width / 768, c.height / 544);
  ctx.rotate(-0.18 + rand() * 0.12);
  ctx.globalAlpha = 0.82;
  ctx.strokeStyle = '#a3261a';
  ctx.fillStyle = '#a3261a';
  ctx.lineWidth = 7;
  ctx.strokeRect(-150, -46, 300, 92);
  ctx.font = `800 46px ${families.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ON RECORD', 0, 3);
  // Ink skips: knock out a few specks so it reads as a real rubber stamp.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) ctx.fillRect(-150 + rand() * 300, -46 + rand() * 92, rand() * 5, rand() * 5);
  ctx.restore();
  t.needsUpdate = true;
}

/** Handwritten sticky note. */
export function stickyNoteTexture(lines: string[]) {
  const S = 512;
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = '#efd77a';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  ctx.fillRect(0, 0, S, 70);
  ctx.fillStyle = '#2b2520';
  ctx.font = `600 64px ${families.hand}`;
  lines.forEach((l, i) => ctx.fillText(l, 40, 160 + i * 84));
  return texture(c);
}
