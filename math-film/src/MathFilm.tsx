import React, {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Audio, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {drawFrame} from './film';
import {H, W, loadFonts} from './kit';

export const MathFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const [handle] = useState(() => delayRender('Loading Inter Display'));
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    loadFonts(staticFile).then(() => setReady(true), cancelRender);
  }, []);
  useLayoutEffect(() => {
    if (!ready || !ref.current) return;
    drawFrame(ref.current.getContext('2d')!, frame);
    continueRender(handle);
  }, [frame, ready, handle]);
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <canvas ref={ref} width={W} height={H} style={{width: '100%', height: '100%'}} />
      <Audio src={staticFile('audio/soundtrack.wav')} />
    </AbsoluteFill>
  );
};
