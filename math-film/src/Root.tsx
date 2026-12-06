import React from 'react';
import {Composition} from 'remotion';
import {DURATION, FPS, H, W} from './kit';
import {MathFilm} from './MathFilm';

export const RemotionRoot: React.FC = () => (
  <Composition id="MathFilm" component={MathFilm} durationInFrames={DURATION} fps={FPS} width={W} height={H} />
);
