// Share the projected originals with the large viewer without importing the renderer into the HTML shell.
const pages = new Map<string, HTMLCanvasElement[]>();
const listeners = new Set<() => void>();
export const projectionMedia = {
  get: (slug: string) => pages.get(slug),
  set(slug: string, images?: HTMLCanvasElement[]) {
    if (images) pages.set(slug, images);
    else pages.delete(slug);
    listeners.forEach((fn) => fn());
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};

export type SlideOrigin = { x: number; y: number; width: number };
let origin: SlideOrigin | undefined;
export function markSlideOrigin(rect?: SlideOrigin) {
  origin = rect;
}
export function takeSlideOrigin() {
  const rect = origin;
  origin = undefined;
  return rect;
}
