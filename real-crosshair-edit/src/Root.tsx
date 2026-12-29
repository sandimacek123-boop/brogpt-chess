import React from 'react';
import {Composition} from 'remotion';
import {COMPOSITION_ID, DEFAULT_PROPS, DURATION_FRAMES, FPS, HEIGHT, WIDTH} from './config';
import {CrosshairEdit, type CrosshairEditProps} from './CrosshairEdit';
import {FACTS_COMPOSITION_ID} from './facts/content';
import {FACTS_FRAMES} from './facts/content';
import {Chaos} from './chaos/Chaos';
import {CHAOS_FRAMES, CHAOS_ID, CHAOS_SIZE} from './chaos/cues';
import {FILM_FRAMES, FILM_HEIGHT, FILM_ID, FILM_WIDTH} from './film/cues';
import {Film} from './film/Film';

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
      {/* the 30 s brand film for projectreal.gg (16:9, with its own score) */}
      <Composition id={FILM_ID} component={Film} durationInFrames={FILM_FRAMES} fps={FPS} width={FILM_WIDTH} height={FILM_HEIGHT} />
      {/* the 19 s square chaos edit, cut to a supplied song */}
      <Composition id={CHAOS_ID} component={Chaos} durationInFrames={CHAOS_FRAMES} fps={FPS} width={CHAOS_SIZE} height={CHAOS_SIZE} />
    </>
  );
};
