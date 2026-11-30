'use client';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowDown } from 'lucide-react';
import { setSound } from './audio';
import Clock from './Clock';
import IndexMenu from './IndexMenu';
import { ST, STATIONS } from './content';

const NAV = ['work', 'lab', 'about'] as const; // every other station is one click away in Index
import { desk, goTo, reducedMotion, setDesk, useDesk } from './store';
import { closeProject } from './select';

const STRIP = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ''];

function Digit({ value }: { value: number | null }) {
  const index = value ?? 10;
  return (
    <span className="odo-col">
      <span className="odo-strip" style={{ transform: `translateY(${(-index * 100) / STRIP.length}%)` }}>
        {STRIP.map((d, i) => <span key={i}>{d || ' '}</span>)}
      </span>
    </span>
  );
}

/** Rolling-digit percentage driven by the shared LoadingManager. */
function Odometer() {
  const progress = useDesk((d) => d.progress);
  const [value, setValue] = useState(0);
  const proxy = useRef({ v: 0 });
  useEffect(() => {
    const tween = gsap.to(proxy.current, {
      v: progress * 100,
      duration: reducedMotion() ? 0 : 0.3,
      ease: 'power2.out',
      onUpdate: () => setValue(Math.round(proxy.current.v)),
    });
    return () => { tween.kill(); };
  }, [progress]);
  return (
    <span className="odo" role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <Digit value={value === 100 ? 1 : null} />
      <Digit value={Math.floor(value / 10) % 10} />
      <Digit value={value % 10} />
      <span>%</span>
    </span>
  );
}

const SHUTTERS = ['1/125', '1/250', '1/500', '1/1000'];

/** Camera metadata that follows the scene: aperture/ISO per station, shutter from scroll speed. */
function Telemetry() {
  const iso = useRef<HTMLSpanElement>(null);
  const f = useRef<HTMLSpanElement>(null);
  const shutter = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const set = (el: HTMLSpanElement | null, text: string) => { if (el && el.textContent !== text) el.textContent = text; };
    const tick = () => {
      const i = Math.round(desk.s);
      set(iso.current, STATIONS[i]?.iso ?? 'ISO 100');
      set(f.current, STATIONS[i]?.f ?? 'f/8');
      set(shutter.current, SHUTTERS[Math.min(3, Math.floor(Math.abs(desk.velocity) / 12))]);
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);
  return (
    <p className="desk-telemetry" aria-hidden="true">
      <span ref={iso}>ISO 100</span><span ref={f}>f/8</span><span ref={shutter}>1/125</span>
    </p>
  );
}

export default function Hud() {
  const loaded = useDesk((d) => d.loaded);
  const station = useDesk((d) => d.station);
  const sound = useDesk((d) => d.sound);
  const selected = useDesk((d) => d.selected);
  const caseOpen = useDesk((d) => d.caseOpen);
  const next = station + 1; // the cue disappears on the last station

  const toggleSound = async () => setDesk({ sound: await setSound(!desk.sound) });

  return (
    <div className="desk-hud">
      <div className="desk-corners" aria-hidden="true"><i /><i /><i /><i /></div>
      <button
        type="button"
        className="desk-name"
        onClick={() => { if (desk.selected) { desk.returnTo = 0; closeProject(); } else goTo(0); }}
        aria-label="Sousnigdho Das, back to top"
      >
        Sousnigdho<br />Das
      </button>
      <button type="button" className={'desk-sound' + (sound ? ' is-on' : '')} onClick={toggleSound} aria-pressed={sound} aria-label="Sound">
        <i /><i /><i /><i /><i />
      </button>
      <nav className="desk-nav" aria-label="Sections">
        {selected && <button type="button" className="desk-close" onClick={closeProject}>Close <span aria-hidden="true">×</span></button>}
        {!selected && NAV.map((id) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={station === ST[id] ? 'true' : undefined}
            onClick={(e) => { e.preventDefault(); goTo(ST[id]); }}
          >
            {STATIONS[ST[id]].label}
          </a>
        ))}
        <IndexMenu />
      </nav>
      <Telemetry />
      {loaded && !selected && !caseOpen && next < STATIONS.length && (
        <button type="button" className="desk-scroll-cue" onClick={() => goTo(next)} aria-label={`Scroll down to ${STATIONS[next].label}`}>
          <span>Scroll down</span><ArrowDown size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      )}
      <div className="desk-readout">{loaded ? <Clock /> : <Odometer />}</div>
    </div>
  );
}
