'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GITHUB_URL, LINKEDIN_URL, projects, UNSTOP_URL } from '@/app/data/portfolio';
import Clock from '@/components/desk/Clock';
import IndexMenu from '@/components/desk/IndexMenu';
import { drawLeaves } from '@/components/desk/leaves';
import '@/components/desk/desk.css';
import './desk-page.css';

const DESK_ROUTES = ['/', '/archive', '/contributions', '/achievements', '/credentials', '/arsenal', '/identity', '/terminal'];

const PAGE_NAMES: Record<string, string> = {
  '/archive': 'Projects',
  '/identity': 'About',
  '/arsenal': 'Skills',
  '/achievements': 'Wins',
  '/credentials': 'Credentials',
  '/terminal': 'Terminal',
};

/** Inner pages: the desk's viewfinder HUD over sunlit concrete, with the page printed on paper. */
function DeskShell({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const leaves = useRef<HTMLDivElement>(null);
  const label = PAGE_NAMES[pathname] ?? (pathname.startsWith('/projects/') ? 'Project' : '');
  const current = (path: string) => (pathname === path || (path === '/archive' && pathname.startsWith('/projects/')) ? 'page' : undefined);

  useEffect(() => {
    if (leaves.current) leaves.current.style.backgroundImage = `url(${drawLeaves(512).toDataURL('image/jpeg', 0.8)})`;
  }, []);

  return (
    <div className="desk-page">
      <a className="desk-skip" href="#main-content">Skip to content</a>
      <div className="desk-page-bg" aria-hidden="true"><div ref={leaves} className="desk-page-leaves" /></div>

      <div className="desk-hud">
        <div className="desk-corners" aria-hidden="true"><i /><i /><i /><i /></div>
        <Link href="/" className="desk-name" aria-label="Sousnigdho Das, back to the desk">Sousnigdho<br />Das</Link>
        {label && <p className="desk-page-label" aria-hidden="true">{label}</p>}
        <nav className="desk-nav" aria-label="Main">
          <Link href="/archive" aria-current={current('/archive')}>Work</Link>
          <Link href="/#lab">Lab</Link>
          <Link href="/identity" aria-current={current('/identity')}>About</Link>
          <IndexMenu />
        </nav>
        <p className="desk-telemetry" aria-hidden="true"><span>ISO 100</span><span>f/8</span><span>1/125</span></p>
        <div className="desk-readout"><Clock /></div>
      </div>

      <main id="main-content" tabIndex={-1} className="desk-page-main">{children}</main>

      <footer className="desk-page-footer">
        <Link href="/" className="desk-page-footer-mark">Sousnigdho Das</Link>
        <p>Code, people, and ideas in motion.</p>
        <ul>
          <li><a href={GITHUB_URL} target="_blank" rel="me noreferrer">GitHub ↗</a></li>
          <li><a href={LINKEDIN_URL} target="_blank" rel="me noreferrer">LinkedIn ↗</a></li>
          <li><a href={UNSTOP_URL} target="_blank" rel="me noreferrer">Unstop ↗</a></li>
        </ul>
        <small>© 2026 Sousnigdho Das</small>
      </footer>
    </div>
  );
}

export default function HUDLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Every section and project is a station on the full-screen 3D desk, which has its own HUD
  // (app/(desk)/layout.tsx). This shell is left for anything else, such as the 404 page.
  const onDesk = DESK_ROUTES.includes(pathname) || projects.some((p) => pathname === `/projects/${p.slug}`);
  if (onDesk) return <>{children}</>;
  return <DeskShell pathname={pathname}>{children}</DeskShell>;
}
