// A single timing curve keeps the camera, prints, and paper UI in step.
export const paperCurve = 'cubic-bezier(0.625, 0.05, 0, 1)';
export const timing = {
  snap: 0.22,
  lift: 0.4,
  fly: 0.7,
  enter: 0.72,
  text: 1.05,
  expand: 1.35,
  wipe: 1.76,
  scan: 0.52,
  stagger: 0.07,
};

// Invert the horizontal component once. Frame loops read the lookup table.
const samples = Float32Array.from({ length: 257 }, (_, i) => {
  let lo = 0,
    hi = 1;
  for (let j = 0; j < 16; j++) {
    const t = (lo + hi) / 2;
    if (1.875 * (1 - t) ** 2 * t + t ** 3 < i / 256) lo = t;
    else hi = t;
  }
  const t = (lo + hi) / 2;
  return 0.15 * (1 - t) ** 2 * t + 3 * (1 - t) * t ** 2 + t ** 3;
});
export function paperEase(progress: number) {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;
  const at = progress * 256,
    i = Math.floor(at);
  return samples[i] + (samples[i + 1] - samples[i]) * (at - i);
}
