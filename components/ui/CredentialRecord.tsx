'use client';

import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import { certificateImage } from './certificateImage';

export default function CredentialRecord({ url, title, children, actions }: {
  url: string; title: string; children: ReactNode; actions: ReactNode;
}) {
  const primary = certificateImage(url);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const src = hover ?? focus;
  function scanAt(target: EventTarget | null) {
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[data-certificate]') : null;
    return (link && certificateImage(link.href)) || primary;
  }
  return (
    <article className="record-card credential-record" data-inspecting={src ? '' : undefined}
      onPointerOver={e => { if (e.pointerType !== 'touch') setHover(scanAt(e.target)); }}
      onPointerLeave={() => setHover(null)}
      onFocus={e => { setHover(null); setFocus(scanAt(e.target)); }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(null); }}
      onKeyDown={e => { if (e.key === 'Escape' && (hover || focus)) { setHover(null); setFocus(null); e.stopPropagation(); } }}
    >
      {primary && (
        <a href={url} data-certificate target="_blank" rel="noreferrer" className="credential-mount">
          <Image src={src ?? primary} width={960} height={660} unoptimized loading="lazy"
            alt={`Certificate for ${title}`} className="credential-record-scan" />
        </a>
      )}
      <div className="credential-body">{children}</div>
      {actions}
    </article>
  );
}
