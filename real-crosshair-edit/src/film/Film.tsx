import React, {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, Audio, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {FILM_HEIGHT, FILM_SCORE, FILM_WIDTH} from './cues';
import {createFilm} from './shots';

type FilmInstance = Awaited<ReturnType<typeof createFilm>>;

export const Film: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [film, setFilm] = useState<FilmInstance | null>(null);
  const [handle] = useState(() => delayRender('Building the film', {timeoutInMilliseconds: 110000}));
  useLayoutEffect(() => {
    createFilm(canvas.current!, staticFile).then(setFilm, cancelRender);
  }, []);
  useLayoutEffect(() => {
    if (!film) return;
    film.draw(frame, fps);
    continueRender(handle);
  }, [film, frame, fps, handle]);
  return (
    <AbsoluteFill style={{backgroundColor: '#000'}}>
      <canvas ref={canvas} width={FILM_WIDTH} height={FILM_HEIGHT} style={{width: '100%', height: '100%'}} />
      <Audio src={staticFile(FILM_SCORE)} />
    </AbsoluteFill>
  );
};
