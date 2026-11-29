'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { credentials } from '@/app/data/portfolio';
import CertificateScan from '@/components/ui/CertificateScan';
import { certificateImage } from '@/components/ui/certificateImage';
import { lab, nextWork, projectSlides, type Slide, type WorkItem } from './content';
import { select } from './select';
import { desk, lockDeskScroll, reducedMotion, setDesk, useDesk } from './store';

import { projectionMedia, takeSlideOrigin } from './projectionMedia';

function SlidePage({
  slide,
  item,
  active,
  original,
}: {
  slide: Slide;
  item: WorkItem;
  active: boolean;
  original?: HTMLCanvasElement;
}) {
  const surface = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = surface.current;
    if (!canvas || !original) return;
    canvas.width = original.width;
    canvas.height = original.height;
    canvas.getContext('2d')?.drawImage(original, 0, 0);
  }, [original]);
  return (
    <article className={'desk-slide-page kind-' + slide.kind} data-original={!!original} aria-hidden={!active}>
      {original && <canvas ref={surface} aria-hidden="true" />}
      <div className={original ? 'desk-sr' : 'desk-slide-fallback'}>
        <p className="desk-kicker">{slide.kicker}</p>
        <h3>{slide.kind === 'cover' ? item.title : slide.heading}</h3>
        {slide.kind === 'cover' && <p>{item.line}</p>}
        {slide.kind === 'image' && <p>{slide.alt}</p>}
        {slide.kind === 'text' && <p>{slide.body}</p>}
        {slide.kind === 'list' && (
          <>
            <ul>
              {slide.items.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            {slide.note && <p>{slide.note}</p>}
          </>
        )}
      </div>
      {slide.kind === 'next' && (
        <button
          type="button"
          tabIndex={active ? 0 : -1}
          onClick={() => {
            setDesk({ inspect: null });
            select(nextWork(item.slug).slug);
          }}
        >
          Open project →
        </button>
      )}
    </article>
  );
}

export default function InspectView({ item }: { item: WorkItem | null }) {
  const inspect = useDesk((d) => d.inspect);
  const index = useDesk((d) => d.slide);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  const lastWheel = useRef(0);
  const start = useRef<number | null>(null);
  const [closing, setClosing] = useState(false);
  const originals = useSyncExternalStore(
    projectionMedia.subscribe,
    () => (item ? projectionMedia.get(item.slug) : undefined),
    () => undefined
  );
  const gallery = inspect === 'gallery' && item;
  const slides = gallery ? projectSlides(gallery) : [];
  const experiment = lab.find((x) => x.id === inspect);
  const certificate = inspect?.startsWith('cert:') ? credentials[Number(inspect.slice(5))] : undefined;
  const scan = certificate && certificateImage(certificate.certificateUrl);
  const focusPrint = (i: number) => setDesk({ slide: Math.max(0, Math.min(slides.length - 1, i)) });
  const dismiss = () => {
    if (closing) return;
    setClosing(true);
    closeTimer.current = setTimeout(() => {
      dialog.current?.close();
      setDesk({ inspect: null });
    }, reducedMotion() ? 0 : 360);
  };
  useEffect(() => {
    const el = dialog.current;
    if (!inspect || !el) return;
    setClosing(false);
    el.showModal();
    lockDeskScroll(true);
    const source = takeSlideOrigin();
    const track = el.querySelector<HTMLElement>('.desk-gallery-window');
    const active = el.querySelector<HTMLElement>('[data-current="true"] .desk-slide-page');
    if (source && track && active && !reducedMotion()) {
      const ratio = Math.min(1, source.width / active.offsetWidth);
      track.animate(
        [
          {
            transform: `translate(${source.x - innerWidth / 2}px, ${source.y - innerHeight / 2}px) scale(${ratio})`,
            opacity: 0.65,
          },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 720, easing: 'cubic-bezier(.625,.05,0,1)' }
      );
    }
    // A wheel gesture over the dialog belongs to the viewer, including at either end.
    const prevent = (e: WheelEvent) => {
      const target = e.target as HTMLElement;
      const page = target.closest('.desk-slide-page');
      if (page && page.scrollHeight > page.clientHeight + 1 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) return;
      e.preventDefault();
      if (desk.inspect !== 'gallery' || !item) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 7 || performance.now() - lastWheel.current < 420) return;
      lastWheel.current = performance.now();
      setDesk({
        slide: Math.min(projectSlides(item).length - 1, Math.max(0, desk.slide + Math.sign(delta))),
      });
    };
    el.addEventListener('wheel', prevent, { passive: false });
    return () => {
      el.removeEventListener('wheel', prevent);
      clearTimeout(closeTimer.current);
      el.close();
      lockDeskScroll(false);
    };
  }, [inspect, item]);
  if (!inspect) return null;

  return (
    <dialog
      ref={dialog}
      className={'desk-inspect ' + (certificate ? 'is-certificate' : gallery ? 'is-gallery' : 'is-lab') + (closing ? ' is-closing' : '')}
      aria-labelledby="desk-inspect-title"
      data-lenis-prevent
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onKeyDown={(e) => {
        if (!gallery || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        focusPrint(index + (e.key === 'ArrowRight' ? 1 : -1));
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      {!certificate && <button type="button" autoFocus className="desk-inspect-close" onClick={dismiss}>
        Close <span aria-hidden="true">×</span>
      </button>}
      {certificate && (
        <article className="desk-certificate-view">
          <header>
            <h2 id="desk-inspect-title">{certificate.title}</h2>
            <button type="button" autoFocus className="desk-certificate-close" onClick={dismiss}
              aria-label="Close certificate preview"><span aria-hidden="true">×</span></button>
          </header>
          {scan && <CertificateScan src={scan} title={`Certificate for ${certificate.title}`} className="desk-certificate-original" />}
          <footer>
            <span>On record</span>
            <a href={certificate.certificateUrl} target="_blank" rel="noreferrer">Open original ↗</a>
          </footer>
        </article>
      )}
      {gallery && (
        <>
          <h2 id="desk-inspect-title" className="desk-sr">
            {gallery.title} slides
          </h2>
          <div
            className="desk-gallery-window"
            onPointerDown={(e) => {
              start.current = e.clientX;
            }}
            onPointerCancel={() => {
              start.current = null;
            }}
            onPointerUp={(e) => {
              if (start.current !== null && Math.abs(e.clientX - start.current) > 38)
                focusPrint(index + Math.sign(start.current - e.clientX));
              start.current = null;
            }}
          >
            <div className="desk-gallery-track" style={{ '--slide': index } as CSSProperties}>
              {slides.map((slide, i) => (
                <div
                  key={i}
                  className="desk-gallery-slot"
                  data-current={i === index}
                  onClick={() => {
                    if (i !== index) focusPrint(i);
                  }}
                >
                  <SlidePage
                    item={gallery}
                    slide={slide}
                    active={i === index}
                    original={Math.abs(index - i) < 2 ? originals?.[i] : undefined}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="desk-gallery-controls">
            <button
              type="button"
              aria-label="Previous slide"
              disabled={index === 0}
              onClick={() => focusPrint(index - 1)}
            >
              ←
            </button>
            <span role="status">
              {index + 1} / {slides.length}
            </span>
            <button
              type="button"
              aria-label="Next slide"
              disabled={index === slides.length - 1}
              onClick={() => focusPrint(index + 1)}
            >
              →
            </button>
          </div>
        </>
      )}
      {experiment && (
        <article className="desk-experiment-note">
          <p className="desk-kicker">
            {experiment.tag} · {experiment.year}
          </p>
          <h2 id="desk-inspect-title">{experiment.title}</h2>
          <p>{experiment.note}</p>
        </article>
      )}
    </dialog>
  );
}
