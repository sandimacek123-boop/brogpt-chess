import React from 'react';
import {Composition} from 'remotion';
import {COMPOSITION_ID, DEFAULT_PROPS, DURATION_FRAMES, FPS, HEIGHT, WIDTH} from './config';
import {CrosshairEdit, type CrosshairEditProps} from './CrosshairEdit';
import {FACTS_COMPOSITION_ID} from './facts/content';
import {FACTS_FRAMES} from './facts/content';
import {GeminiNeon, NEON_FRAMES, NEON_ID} from './neon/GeminiNeon';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* the first 15 s edit (unchanged) */}
      <Composition
        id={COMPOSITION_ID}
        component={CrosshairEdit}
        durationInFrames={DURATION_FRAMES}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        defaultProps={DEFAULT_PROPS}
      />
      {/* the fact-file section: 15 s, joined after the first edit for a 30 s piece */}
      <Composition
        id={FACTS_COMPOSITION_ID}
        component={CrosshairEdit}
        durationInFrames={FACTS_FRAMES}
        fps={FPS}
        width={WIDTH}
        height={HEIGHT}
        defaultProps={{...DEFAULT_PROPS, variant: 'facts'} as CrosshairEditProps}
      />
      {/* Gemini 4 Neon: 30 s silent motion-graphics explainer */}
      <Composition id={NEON_ID} component={GeminiNeon} durationInFrames={NEON_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} />
    </>
  );
};
