'use client';
import { Component, useEffect, useRef, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Lenis from 'lenis';
import gsap from 'gsap';
import { paperEase, timing } from './motion';
import InspectView from './InspectView';
import Cursor from './Cursor';
import Hud from './Hud';
import Preloader from './Preloader';
import { sfx } from './audio';
import { nextWork, projectSlides, STATIONS, stationForRoute, workBySlug, type WorkItem } from './content';
import {
  bindLenis, desk, goTo, reducedMotion, setDesk, setStationTops, startLoading, stationFromScroll, useDesk,
} from './store';
import { bindNavigate, closeProject } from './select';
import StationPanels from './Panels';
import './desk.css';

const Scene = dynamic(() => {
  // Fetch the physics runtime in parallel with the scene, rather than one request later.
  void import('@dimforge/rapier3d-compat').catch(() => undefined);
  return import('./scene/Scene');
}, { ssr: false });

const SLIDE_VH = 45; // scroll length per projected slide on a project page

class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { setDesk({ loaded: true, caseOpen: true }); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** Project page overlay: one-liner, chips and links over the projected slides, plus the readable case file. */
function ProjectView({ item, children }: { item: WorkItem; children: ReactNode }) {
  const caseOpen = useDesk((d) => d.caseOpen);
  const next = nextWork(item.slug);
  const primaryUrl = item.liveUrl || item.repositoryUrl;
  return (
    <>
      <section className="desk-pv" aria-label={`${item.title} overview`}>
        <h1 className="desk-pv-title">{item.title}</h1>
        <div className="desk-pv-info desk-hit">
          <p className="desk-pv-line">{item.line}</p>
          <ul className="desk-chips">
            <li className="is-strong">{item.category}</li>
            <li>{item.year}</li>
            {item.languages.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <div className="desk-pv-actions">
            {primaryUrl && <a href={primaryUrl} target="_blank" rel="noreferrer">{item.liveUrl ? 'Live site' : 'Code'} ↗</a>}
            {item.liveUrl && item.repositoryUrl && <a href={item.repositoryUrl} target="_blank" rel="noreferrer">Code ↗</a>}
            <button type="button" aria-haspopup="dialog" onClick={() => setDesk({ inspect: 'gallery', slide: 0 })}>Slides</button>
            <button type="button" aria-expanded={caseOpen} aria-controls="desk-casefile" onClick={() => setDesk({ caseOpen: !desk.caseOpen })}>
              Case file
            </button>
            <Link href={next.href} scroll={false} aria-label={`Next project, ${next.title}`}>Next →</Link>
          </div>
        </div>
      </section>
      <aside id="desk-casefile" className={'desk-casefile' + (caseOpen ? ' is-open' : '')} aria-label="Case file" data-lenis-prevent>
        <button type="button" className="desk-casefile-close" onClick={() => setDesk({ caseOpen: false })}>Close case file</button>
        {children}
      </aside>
    </>
  );
}

/** A section's full page, printed on paper and laid over its station. */
function SectionSheet({ children }: { children: ReactNode }) {
  const caseOpen = useDesk((d) => d.caseOpen);
  return (
    <aside id="desk-casefile" className={'desk-casefile desk-casefile-wide' + (caseOpen ? ' is-open' : '')} aria-label="Full page" data-lenis-prevent>
      <button type="button" className="desk-casefile-close" onClick={() => setDesk({ caseOpen: false })}>Back to the desk</button>
      <div className="desk-page desk-sheet"><div className="desk-page-main">{children}</div></div>
    </aside>
  );
}

export default function DeskExperience({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const loaded = useDesk((d) => d.loaded);
  const progress = useDesk((d) => d.progress);
  const project = workBySlug(pathname.startsWith('/projects/') ? pathname.slice('/projects/'.length) : null) ?? null;
  const sections = useRef<(HTMLDivElement | null)[]>([]);
  const panels = useRef<(HTMLElement | null)[]>([]);
  const lenisRef = useRef<Lenis | null>(null);
  const syncRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    startLoading();
    const fallback = setTimeout(() => { if (!desk.loaded) setDesk({ loaded: true }); }, 15000);
    return () => clearTimeout(fallback);
  }, []);

  // Scene readiness owns completion; the decorative counter must never hold up entry.
  useEffect(() => {
    if (progress >= 1) setDesk({ loaded: true });
  }, [progress]);

  useEffect(() => {
    bindNavigate((href) => router.push(href, { scroll: false }));
    return () => bindNavigate(null);
  }, [router]);

  // Lenis smooth scroll, driven by the GSAP ticker. On the home page scroll moves the camera between
  // stations; on a project page it runs the projected slides. Mode is read from `desk`, never from React state.
  useEffect(() => {
    history.scrollRestoration = 'manual';
    const reduce = reducedMotion();
    const lenis = new Lenis({ lerp: reduce ? 1 : 0.08, smoothWheel: !reduce, allowNestedScroll: true });
    lenisRef.current = lenis;
    bindLenis(lenis);
    lenis.stop();
    const measure = () => setStationTops(sections.current.map((el) => el?.offsetTop ?? 0));
    let arrived = false;
    const onScroll = () => {
      desk.velocity = lenis.velocity;
      if (desk.selected) {
        desk.s = 0;
        desk.strip = lenis.limit > 0 ? lenis.scroll / lenis.limit : 0;
      } else {
        desk.s = stationFromScroll(lenis.scroll);
        // A section's sheet belongs to its station: once the camera has arrived, scrolling away puts it down.
        const away = Math.abs(desk.s - desk.routeStation);
        if (desk.routeStation >= 0 && away < 0.3) arrived = true;
        if (arrived && desk.caseOpen && desk.routeStation >= 0 && away > 0.6) setDesk({ caseOpen: false });
      }
      const nearest = Math.round(desk.s);
      if (nearest !== desk.station) setDesk({ station: nearest });
    };
    syncRef.current = () => { arrived = false; lenis.resize(); measure(); onScroll(); };
    const tick = (time: number) => {
      lenis.raf(time * 1000);
      if (!lenis.isScrolling) desk.velocity *= 0.9;
      panels.current.forEach((el, i) => {
        if (!el) return;
        const o = Math.max(0, 1 - Math.abs(desk.s - i) * 2.2);
        const opacity = o.toFixed(3);
        if (el.style.opacity !== String(Number(opacity))) el.style.opacity = opacity;
        el.toggleAttribute('data-active', o > 0.6);
        if (el.inert !== (o <= 0.6)) el.inert = o <= 0.6;
      });
    };
    measure();
    onScroll();
    lenis.on('scroll', onScroll);
    window.addEventListener('resize', measure);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener('resize', measure);
      lenis.destroy();
      bindLenis(null);
      history.scrollRestoration = 'auto';
    };
  }, []);

  // The URL decides what the desk shows: a project (slides), a section (its station, with its page as a
  // paper sheet), or home. Swap the scroll track, then land in the right place.
  const slug = project?.slug ?? null;
  const prevPath = useRef(pathname);
  useEffect(() => {
    const station = slug ? -1 : stationForRoute(pathname);
    const wasProject = !!desk.selected;
    const fromSection = stationForRoute(prevPath.current) >= 0;
    prevPath.current = pathname;
    const opened = slug && slug !== desk.selected;
    const small = matchMedia('(max-width: 760px)').matches;
    setDesk({
      selected: slug,
      inspect: null,
      slide: 0,
      hovered: null,
      cursor: '',
      routeStation: station,
      caseOpen: slug ? desk.caseOpen : station >= 0 ? desk.openSheet || small || pathname === '/contributions' : false,
    });
    desk.openSheet = false;
    if (opened) {
      desk.scanAt = performance.now();
      sfx.thunk();

    }
    const soundTimer = opened ? window.setTimeout(sfx.scan, timing.enter * 1000) : undefined;
    const frame = requestAnimationFrame(() => {
      const lenis = lenisRef.current;
      syncRef.current();
      const top = (i: number) => sections.current[i]?.offsetTop ?? 0;
      if (slug) lenis?.scrollTo(0, { immediate: true });
      else if (!desk.loaded) {
        const hash = STATIONS.findIndex((s) => `#${s.id}` === window.location.hash);
        lenis?.scrollTo(top(Math.max(0, station >= 0 ? station : hash)), { immediate: true });
      }
      else if (station >= 0) { if (wasProject) lenis?.scrollTo(top(station), { immediate: true }); else goTo(station); }
      else if (wasProject) lenis?.scrollTo(top(desk.returnTo), { immediate: true });
      else if (fromSection) goTo(0);
      syncRef.current();
    });
    return () => { window.clearTimeout(soundTimer); cancelAnimationFrame(frame); };
  }, [slug, pathname]);

  // Preloader done: unlock scrolling, honour a #section deep link, dolly the camera in.
  useEffect(() => {
    if (!loaded) return;
    const lenis = lenisRef.current;
    lenis?.start();
    const hash = STATIONS.findIndex((s) => `#${s.id}` === window.location.hash);
    const index = desk.routeStation >= 0 ? desk.routeStation : hash;
    if (!desk.selected && index > 0) lenis?.scrollTo(sections.current[index]?.offsetTop ?? 0, { immediate: true });
    else window.scrollTo(0, 0);
    const dolly = gsap.to(desk, { intro: 1, duration: reducedMotion() ? 0 : 1.2064, ease: paperEase });
    return () => { dolly.kill(); };
  }, [loaded]);

  useEffect(() => () => setDesk({ hovered: null, cursor: '' }), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || desk.inspect) return;
      if (desk.caseOpen) setDesk({ caseOpen: false });
      else if (desk.selected) closeProject();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const panel = (i: number) => ({
    ref: (el: HTMLElement | null) => { panels.current[i] = el; },
    onFocus: () => { if (desk.station !== i) goTo(i); }, // keyboard focus brings the camera along
  });

  return (
    <div className={`desk-root${loaded ? ' is-loaded' : ''}${project ? ' is-project' : ''}`}>
      <div className="desk-canvas">
        <WebGLBoundary><Scene /></WebGLBoundary>
      </div>

      <div className="desk-track" aria-hidden="true">
        {project
          ? <div style={{ height: `${100 + projectSlides(project).length * SLIDE_VH}vh` }} />
          : STATIONS.map((s, i) => (
            <div key={s.id} id={s.id} ref={(el) => { sections.current[i] = el; }} style={{ height: `${s.vh}vh` }} />
          ))}
      </div>

      <main className="desk-panels" id="main-content">
        {project ? <ProjectView item={project}>{children}</ProjectView> : (
          <>
            <StationPanels panel={panel} isHome={pathname === '/'} />
            {stationForRoute(pathname) >= 0 ? <SectionSheet>{children}</SectionSheet> : children}
          </>
        )}
      </main>

      <InspectView item={project} />
      <Preloader />
      <Hud />
      <Cursor />
    </div>
  );
}
