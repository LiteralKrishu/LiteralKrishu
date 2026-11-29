import { WELL } from './world';

// Fit the cast around the docked print. Its world position stays fixed as the camera reframes.
export function projectLayout(width: number, height: number) {
  const compact = width < 680 && height > width;
  const wellPixels = compact ? Math.min(width * 0.36, height * 0.23) : Math.min(width * 0.14, height * 0.25);
  const unit = WELL.w / Math.max(1, wellPixels);
  const w = width * unit,
    h = height * unit;
  const wellX = w * (compact ? 0.41 : 0.43) - WELL.w / 2;
  const wellZ = h * (compact ? 0.45 : 0.42) - WELL.d / 2;
  const x = WELL.x - wellX,
    z = WELL.z - wellZ;
  const left = x - w * (compact ? 0.4 : 0.43);
  const right = 2 * x - left;
  const top = z - h * 0.36;
  // Short phones still leave room to read the title, description and links beside the print.
  const bottom = compact
    ? z + h * 0.45 - Math.max(WELL.d, 167 * unit) - Math.max(57, width * 0.15) * unit
    : z + h * 0.07;
  const slideWidth = compact ? right - left : Math.min((bottom - top) * 1.6, (right - left) * 0.58);
  const slideHeight = slideWidth / 1.6;
  return {
    compact,
    unit,
    x,
    z,
    w,
    h,
    cast: { w: w * 1.09 + 0.16, d: h * 1.09 + 0.16, innerW: w * 0.924, innerD: h * 0.92 },
    well: { ...WELL, x: wellX, z: wellZ },
    left,
    right,
    top,
    bottom,
    slideWidth,
    slideHeight,
    step: compact ? slideHeight + w * 0.046 : slideWidth + w * 0.023,
  };
}
