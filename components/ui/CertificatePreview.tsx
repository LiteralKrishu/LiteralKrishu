import fs from 'node:fs';
import path from 'node:path';
import Image from 'next/image';
import { certificateImage } from './certificateImage';

// Files come from scripts/credential-previews.sh, named after the Drive file ID or Unstop certificate ID.
function previewSrc(url: string) {
  const src = certificateImage(url);
  return src && fs.existsSync(path.join(process.cwd(), 'public', src)) ? src : null;
}

/** Covers the enclosing card with the certificate while its `group/cert` link is hovered or focused. */
export default function CertificatePreview({ url }: { url: string }) {
  const src = previewSrc(url);
  if (!src) return null;
  return (
    <Image
      src={src}
      alt=""
      width={960}
      height={660}
      sizes="(min-width: 1024px) 45vw, 90vw"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full bg-surface object-contain p-4 opacity-0 transition-opacity duration-200 group-hover/cert:opacity-100 group-focus-visible/cert:opacity-100"
    />
  );
}
