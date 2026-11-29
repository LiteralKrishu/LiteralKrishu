'use client';

import Image from 'next/image';

export default function CertificateScan({ src, title, className }: { src: string; title: string; className: string }) {
  return (
    <Image key={src} src={src} width={960} height={660} unoptimized loading="eager"
      alt={title} className={className}
      onLoad={e => { e.currentTarget.dataset.ready = ''; }}
    />
  );
}
