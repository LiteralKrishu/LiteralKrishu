'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { achievements, credentials, EMAIL_URL, GITHUB_URL, LINKEDIN_URL, projects } from '@/app/data/portfolio';
import { securityContributions } from '@/app/data/contributions';
import { openSection } from './select';

const pages = [
  { href: '/', label: 'The desk', note: 'Photos, lab and contact' },
  { href: '/archive', label: 'Projects', note: `${projects.length} case studies` },
  { href: '/contributions', label: 'Open source', note: `${securityContributions.length} Security-101 pull requests` },
  { href: '/identity', label: 'About', note: 'Background, roles and education' },
  { href: '/arsenal', label: 'Skills', note: 'Toolkit and the tech playground' },
  { href: '/achievements', label: 'Wins', note: `${achievements.length} results and milestones` },
  { href: '/credentials', label: 'Credentials', note: `${credentials.length} certificates and records` },
  { href: '/terminal', label: 'Terminal', note: 'Browse everything by typing' },
];

/** "Index" toggle and full-screen list of every page on the site. */
export default function IndexMenu() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>('a')?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); button.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <>
      <button ref={button} type="button" className="desk-index-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? 'Close' : 'Index'}
      </button>
      <div id={id} ref={panel} className="desk-menu" hidden={!open} data-lenis-prevent>
        <p className="desk-index-kicker">Index</p>
        <ol>
          {pages.map((p, i) => (
            <li key={p.href}>
              <Link href={p.href} scroll={false} aria-current={pathname === p.href ? 'page' : undefined} onClick={e => {
                setOpen(false);
                if (p.href === '/contributions') { e.preventDefault(); openSection(p.href); }
              }}>
                <span>{String(i + 1).padStart(2, '0')}</span>
                <strong>{p.label}</strong>
                <em>{p.note}</em>
              </Link>
            </li>
          ))}
        </ol>
        <p className="desk-index-contact">
          <a href={EMAIL_URL}>Email</a>
          <a href={LINKEDIN_URL} target="_blank" rel="me noreferrer">LinkedIn ↗</a>
          <a href={GITHUB_URL} target="_blank" rel="me noreferrer">GitHub ↗</a>
        </p>
      </div>
    </>
  );
}
