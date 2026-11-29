'use client';

import { useDesk } from './store';

/** The first frame is plain HTML and CSS, so it appears before the 3D scene is ready. */
export default function Preloader() {
  const loaded = useDesk((d) => d.loaded);
  const progress = useDesk((d) => d.progress);
  const assetsReady = useDesk((d) => d.assetsReady);
  const status = progress >= 1 ? 'Ready when you are' : assetsReady ? 'Finding the light' : 'Gathering the pieces';

  return (
    <div className="desk-preloader" aria-hidden={loaded}>
      <div className="desk-loader">
        <div className="desk-loader-copy">
          <p className="desk-loader-eyebrow">A workspace in the making</p>
          <p className="desk-loader-title">Setting<br />the scene<span>.</span></p>
          <p className="desk-loader-note">A little light. A few ideas.<br />A desk full of things to explore.</p>
        </div>

        <div className="desk-loader-still" aria-hidden="true">
          <div className="desk-loader-contact">
            <span>SELECTED MOMENTS / 001</span>
            <div>{Array.from({ length: 6 }, (_, i) => <i key={i}><b /></i>)}</div>
            <span>WORK · PLAY · EVERYTHING BETWEEN</span>
          </div>
          <div className="desk-loader-photo">
            <div className="desk-loader-picture">
              <svg viewBox="0 0 200 180" fill="none" focusable="false">
                <circle cx="142" cy="51" r="26" className="desk-loader-sun" />
                <path d="M-10 148 62 57l82 123H-10Z" className="desk-loader-mountain" />
                <path d="m71 180 84-91 63 70v21Z" className="desk-loader-hill" />
                <path d="m40 85 22-28 21 32-21-8Z" className="desk-loader-snow" />
                <path d="M0 152c45-24 83 33 125 4s67-13 75-9" className="desk-loader-contour" />
                <path d="M14 14h14m-14 0v14m172-14h-14m14 0v14M14 166h14m-14 0v-14m172 14h-14m14 0v-14" className="desk-loader-frame" />
              </svg>
              <i className="desk-loader-scan" />
            </div>
            <span>Ideas, in motion.</span><b>01</b>
          </div>
          <div className="desk-loader-tape">make yourself at home.</div>
          <div className="desk-loader-pencil" />
          <span className="desk-loader-registration">+ &nbsp; A LITTLE PERSPECTIVE</span>
        </div>

        <div className="desk-loader-footer">
          <div className="desk-loader-status" role="status">
            <span className="desk-loader-signal" aria-hidden="true"><i /><i /><i /></span>
            <span>{status}</span>
          </div>
          <span className="desk-loader-caption" aria-hidden="true">Please, take a moment.</span>
          <div className="desk-loader-progress" aria-hidden="true"><i style={{ transform: `scaleX(${progress})` }} /></div>
        </div>
      </div>
    </div>
  );
}
