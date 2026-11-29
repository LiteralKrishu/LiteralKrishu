// Dappled leaf shadows on a white canvas: the 3D sun's light cookie, and the backdrop of inner pages.
// Kept free of three.js so plain pages can use it without loading the 3D bundle.

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function drawLeaves(size = 512, seed = 5) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = rng(seed);
  const k = size / 512;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  for (let b = 0; b < 7; b++) {
    let x = rand() * size, y = rand() * size, a = rand() * Math.PI * 2;
    for (let i = 0; i < 26; i++) {
      a += (rand() - 0.5) * 0.6;
      x += Math.cos(a) * 16 * k;
      y += Math.sin(a) * 16 * k;
      for (const side of [-1, 1]) {
        const la = a + side * (0.7 + rand() * 0.5);
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(la) * 16 * k, y + Math.sin(la) * 16 * k, (18 + rand() * 12) * k, (7 + rand() * 5) * k, la, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Soften by downsampling and scaling back up (works where ctx.filter does not).
  const small = document.createElement('canvas');
  small.width = small.height = 96;
  small.getContext('2d')!.drawImage(c, 0, 0, 96, 96);
  ctx.clearRect(0, 0, size, size);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, size, size);
  return c;
}
