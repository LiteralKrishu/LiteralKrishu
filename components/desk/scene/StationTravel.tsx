'use client';
import { useEffect } from 'react';
import { addAfterEffect, useThree } from '@react-three/fiber';
import { ST } from '../content';
import { paperCurve, timing } from '../motion';
import { bindTravel, desk, reducedMotion, setDesk } from '../store';

/** Keep the outgoing frame while the camera moves to the far side of the desk. */
export default function StationTravel() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    let cancelCapture: (() => void) | undefined;
    let fallbackTimer: number | undefined;
    let sheet: HTMLCanvasElement | undefined;
    const clean = () => {
      window.clearTimeout(fallbackTimer);
      cancelCapture?.();
      cancelCapture = undefined;
      sheet?.remove();
      sheet = undefined;
    };
    bindTravel((to, scroll) => {
      clean();
      if (desk.inspect) setDesk({ inspect: null });
      if (
        !desk.loaded ||
        reducedMotion() ||
        desk.station === to ||
        (desk.station !== ST.lab && to !== ST.lab)
      ) {
        scroll(false);
        return;
      }
      // A suspended renderer must not hold a navigation until its next frame.
      fallbackTimer = window.setTimeout(() => {
        clean();
        scroll(true);
      }, 180);
      cancelCapture = addAfterEffect(() => {
        window.clearTimeout(fallbackTimer);
        cancelCapture?.();
        cancelCapture = undefined;
        const source = gl.domElement;
        const layer = document.createElement('canvas');
        sheet = layer;
        layer.width = source.width;
        layer.height = source.height;
        layer.className = 'desk-travel-frame';
        layer.setAttribute('aria-hidden', 'true');
        layer.getContext('2d')?.drawImage(source, 0, 0);
        document.body.append(layer);
        scroll(true);
        const animation = layer.animate(
          [
            { maskPosition: '0% 0%', transform: 'scale(1) rotate(0)' },
            { maskPosition: '100% 100%', transform: 'scale(1.1) translate(-3%, -2%) rotate(-4deg)' },
          ],
          { duration: timing.wipe * 1000, easing: paperCurve, fill: 'forwards' }
        );
        animation.onfinish = () => {
          layer.remove();
          if (sheet === layer) sheet = undefined;
        };
      });
    });
    return () => {
      bindTravel(null);
      clean();
    };
  }, [gl]);
  return null;
}
