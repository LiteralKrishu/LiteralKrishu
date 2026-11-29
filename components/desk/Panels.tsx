'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowDown, GitPullRequest, Stamp } from 'lucide-react';
import { achievements, credentials } from '@/app/data/portfolio';
import { securityContributions } from '@/app/data/contributions';
import CertificateScan from '@/components/ui/CertificateScan';
import { certificateImage } from '@/components/ui/certificateImage';
import { about, lab, splitWin, ST, work } from './content';
import { openSection, select, stampCredential } from './select';
import { desk, goTo, setDesk, useDesk } from './store';

type Panel = (i: number) => { ref: (el: HTMLElement | null) => void; onFocus: () => void };

/** Opens the section's full page as a paper sheet over its station. */
function FileButton({ route, children }: { route: string; children: ReactNode }) {
  return <button type="button" className="desk-button desk-hit" onClick={() => openSection(route)}>{children} →</button>;
}

function StationCard({ title, id, panel, children, footer }: {
  title: string;
  id: keyof typeof ST;
  panel: Panel;
  children: ReactNode;
  footer: ReactNode;
}) {
  const heading = `desk-${id}-title`;
  return (
    <section className="desk-panel" aria-labelledby={heading} {...panel(ST[id])}>
      <div className="desk-station-card desk-hit">
        <h2 id={heading}>{title}</h2>
        <div className="desk-card-scroll">{children}</div>
        <div className="desk-card-footer">{footer}</div>
      </div>
    </section>
  );
}

function BenchControls() {
  const measure = useDesk((d) => d.caliper);
  const zero = useDesk((d) => d.caliperZero);
  const on = useDesk((d) => d.caliperOn);
  const inches = useDesk((d) => d.inches);
  const plugged = useDesk((d) => d.plugged);
  return <details className="desk-bench-controls"><summary>Bench tools</summary>
    <label>Caliper <input type="range" min="0" max="60" step=".5" value={measure}
      onChange={(e) => setDesk({ caliper: Number(e.target.value) })} /></label>
    <output>{on ? ((measure - zero) / (inches ? 25.4 : 1)).toFixed(inches ? 2 : 1) + (inches ? ' in' : ' mm') : 'Off'}</output>
    <div><button type="button" aria-pressed={on} onClick={() => setDesk({ caliperOn: !on })}>Power</button>
      <button type="button" onClick={() => setDesk({ caliperZero: measure })}>Zero</button>
      <button type="button" onClick={() => setDesk({ inches: !inches })}>Change units</button></div>
    <button type="button" aria-pressed={plugged} onClick={() => setDesk({ plugged: !plugged })}>{plugged ? 'Unplug the lead' : 'Plug in the lead'}</button>
  </details>;
}

/** Text and controls beside the interactive objects at each station. */
export default function StationPanels({ panel, isHome }: { panel: Panel; isHome: boolean }) {
  const hovered = useDesk((d) => d.hovered);
  const onCredentialDesk = useDesk(d => d.station === ST.credentials && !d.caseOpen);
  const HomeHeading = isHome ? 'h1' : 'h2';
  return (
    <>
      <section className="desk-panel desk-panel-home" aria-labelledby="desk-home-title" {...panel(ST.top)}>
        <div className="desk-intro-card">
          <div className="desk-intro-label"><span>Portfolio</span><span aria-hidden="true" className="desk-imprint" /></div>
          <HomeHeading id="desk-home-title">Sousnigdho <span>Das</span></HomeHeading>
          <p className="desk-intro-bio">I work across software architecture, AI and machine learning, and product operations.</p>
          <button type="button" className="desk-intro-action desk-hit" onClick={() => goTo(ST.work)}>Browse projects <span aria-hidden="true">→</span></button>
        </div>
        <p className="desk-hint">Pick a photo to open a project, or drag it into the well.</p>
        <button type="button" className="desk-scroll-cue desk-hit" onClick={() => goTo(ST.work)} aria-label="Scroll down to selected work">
          <span>Scroll down</span><ArrowDown size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </section>

      <StationCard id="work" title="Selected work" panel={panel} footer={<FileButton route="/archive">All project files</FileButton>}>
        <details className="desk-work-index"><summary>Project index <span aria-hidden="true">⌄</span></summary>
        <ol className="desk-work-list">
          {work.map((w, i) => (
            <li key={w.slug}>
              <button
                type="button"
                className={hovered === w.slug ? 'is-hovered' : undefined}
                onPointerEnter={() => setDesk({ hovered: w.slug })}
                onPointerLeave={() => setDesk({ hovered: null })}
                onFocus={() => setDesk({ hovered: w.slug })}
                onBlur={() => setDesk({ hovered: null })}
                onClick={() => select(w.slug)}
              >
                <span className="desk-index">{String(i + 1).padStart(2, '0')}</span>
                <strong>{w.title}</strong>
                <span className="desk-line">{w.line}</span>
              </button>
            </li>
          ))}
        </ol>
        </details>
        <section className="desk-contributions-note" aria-labelledby="desk-contributions-title">
          <h3 id="desk-contributions-title"><GitPullRequest size={16} aria-hidden="true" /> Open source</h3>
          <p>Security-101 · {securityContributions.length} pull requests</p>
          <button type="button" className="desk-button" onClick={() => openSection('/contributions')}>Browse contributions →</button>
        </section>
      </StationCard>

      <StationCard id="wins" title="Wins" panel={panel} footer={<FileButton route="/achievements">Wins and milestones</FileButton>}>
        <p className="desk-sub">Team results from hackathons and project milestones. Pick an award to see the record.</p>
        <ol className="desk-wins">
          {achievements.map((a, i) => {
            const [head, event] = splitWin(a.title);
            return (
              <li key={a.title}>
                <button
                  type="button"
                  className={hovered === `win:${i}` ? 'is-hovered' : undefined}
                  onPointerEnter={() => setDesk({ hovered: `win:${i}` })}
                  onPointerLeave={() => setDesk({ hovered: null })}
                  onFocus={() => setDesk({ hovered: `win:${i}` })}
                  onBlur={() => setDesk({ hovered: null })}
                  onClick={() => openSection('/achievements')}
                >
                  <span className="desk-wins-date">{a.date}</span>
                  <strong>{head}</strong>
                  {event && <span className="desk-wins-event">{event}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </StationCard>

      <StationCard id="credentials" title="Credentials" panel={panel} footer={<FileButton route="/credentials">Browse certificates</FileButton>}>
        <p className="desk-sub">Hover for a quick look. Stamp a shelf print to open its full preview.</p>
        <ol className="desk-facts desk-credential-list">
          {credentials.map((c, i) => {
            const key = `cert:${i}`;
            const scan = onCredentialDesk && hovered === key && certificateImage(c.certificateUrl);
            const clear = () => { if (desk.hovered === key) setDesk({ hovered: null }); };
            return <li key={c.certificateUrl}>
              <a href={c.certificateUrl} target="_blank" rel="noreferrer" className={hovered === key ? 'is-hovered' : undefined}
                onPointerEnter={e => { if (e.pointerType !== 'touch') setDesk({ hovered: key }); }}
                onPointerLeave={clear} onFocus={() => setDesk({ hovered: key })} onBlur={clear}
                onKeyDown={e => { if (e.key === 'Escape') clear(); }}>
                <strong>{c.title}</strong><span>{[c.issuer, c.certificateRecordDate].filter(Boolean).join(' · ')}</span>
                {scan && <CertificateScan src={scan} title={`Certificate for ${c.title}`} className="desk-certificate-scan" />}
              </a>
              <button type="button" className="desk-credential-stamp" aria-haspopup="dialog"
                aria-label={`Stamp and preview ${c.title}`} title="Stamp and preview"
                onFocus={() => setDesk({ hovered: key })} onBlur={clear}
                onClick={() => stampCredential(i)}>
                <Stamp size={18} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </li>;
          })}
        </ol>
      </StationCard>

      <StationCard id="skills" title="Skills" panel={panel} footer={<FileButton route="/arsenal">Explore the toolkit</FileButton>}>
        <p className="desk-sub">My toolkit for building software and leading projects. Stir the tray to explore it.</p>
        <ul className="desk-facts">
          {about.toolkit.map((t) => <li key={t.name}><strong>{t.name}</strong><span>{t.items.join(' · ')}</span></li>)}
        </ul>
      </StationCard>

      <StationCard id="terminal" title="Terminal" panel={panel} footer={<FileButton route="/terminal">Open the terminal</FileButton>}>
        <p className="desk-sub">Start typing on your keyboard and it appears on the monitor. Press Enter to open the full terminal and browse projects, wins and links by command.</p>
      </StationCard>

      <StationCard id="lab" title="Lab" panel={panel} footer={
        <button type="button" className="desk-button" onClick={() => setDesk({ labReset: desk.labReset + 1 })}>Rebuild the tower</button>
      }>
        <p className="desk-sub">Small experiments in physics and shaders. Everything on the mat reacts to your cursor.</p>
        <ul className="desk-lab-list">
          {lab.map((x) => (
            <li key={x.id}>
              <p className="desk-kicker">{x.tag} · {x.year}</p>
              <h3><button type="button" aria-label={`Inspect ${x.title}`} aria-haspopup="dialog" onClick={() => setDesk({ inspect: x.id })}>{x.title} <span aria-hidden="true">↗</span></button></h3>
              <p>{x.note}</p>
            </li>
          ))}
        </ul>
        <BenchControls />
      </StationCard>

      <StationCard id="about" title="About" panel={panel} footer={<FileButton route="/identity">Full profile</FileButton>}>
        <div className="desk-about-body">
          <p>{about.description}</p>
          <p><a className="desk-mail" href={about.emailUrl}>{about.email}</a></p>
          <ul className="desk-links">
            {about.links.map((l) => <li key={l.href}><a href={l.href} target="_blank" rel="me noreferrer">{l.label} ↗</a></li>)}
          </ul>
          <ul className="desk-links">
            <li><Link href="/achievements" scroll={false}>{about.wins.length} wins →</Link></li>
            <li><Link href="/credentials" scroll={false}>{about.credentialCount} certificates →</Link></li>
          </ul>
        </div>
      </StationCard>
    </>
  );
}
