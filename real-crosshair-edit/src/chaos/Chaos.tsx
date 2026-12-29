import React, {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Audio, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {CHAOS_SCORE, CHAOS_SIZE} from './cues';
import {createChaos} from './shots';

type ChaosInstance = Awaited<ReturnType<typeof createChaos>>;

export const Chaos: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [edit, setEdit] = useState<ChaosInstance | null>(null);
  const [handle] = useState(() => delayRender('Building the chaos edit', {timeoutInMilliseconds: 110000}));
  useLayoutEffect(() => {
    createChaos(canvas.current!, staticFile).then(setEdit, cancelRender);
  }, []);
  useLayoutEffect(() => {
    if (!edit) return;
    edit.draw(frame, fps);
    continueRender(handle);
  }, [edit, frame, fps, handle]);
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <canvas ref={canvas} width={CHAOS_SIZE} height={CHAOS_SIZE} style={{width: '100%', height: '100%'}} />
      <Audio src={staticFile(CHAOS_SCORE)} />
    </AbsoluteFill>
  );
};
