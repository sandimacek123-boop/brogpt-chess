// Fact file for the second 15 seconds. Every line is taken from the official
// Project Real site (projectreal.gg) as checked on 2026-11-17. Nothing here is
// a claim that was not published there.

import type {SceneId} from '../config';

export const BEAT_FRAMES = 90; // 1.5 s per beat at 60 fps
export const FACTS_FRAMES = 900; // 15 s
export const FACTS_COMPOSITION_ID = 'RealCrosshairFacts';

export type FactBeat = {
  kind?: 'card' | 'end';
  /** text-only end card (no REAL lockup): title, tag, url, small print */
  end?: [string, string, string, string];
  label: string;
  head: (e: number) => string[]; // e = eased count-up progress 0..1
  sub: string;
  src: string;
  scene: SceneId;
  bars?: Array<{label: string; value: number; shown: string}>;
};

export const FACT_BEATS: FactBeat[] = [
  {
    label: '01 · PUBLIC RELEASE',
    head: () => ['MAY 15, 2026'],
    sub: 'Real went public on this date. The first research started in 2024.',
    src: 'projectreal.gg/en/about',
    scene: 'D',
  },
  {
    label: '02 · COMMUNITY',
    head: (e) => [`${Math.round(327 * e)}K+`],
    sub: 'community members, as listed on the official About page.',
    src: 'projectreal.gg/en/about',
    scene: 'A',
  },
  {
    label: '03 · COMPATIBILITY',
    head: (e) => [`sUNC ${Math.round(100 * e)}%`],
    sub: 'Real column of the official comparison table.',
    src: 'projectreal.gg · comparison',
    scene: 'C',
    bars: [
      {label: 'sUNC', value: 1.0, shown: '100%'},
      {label: 'UNC', value: 0.99, shown: '99%'},
    ],
  },
  {
    label: '04 · FREE PLAN',
    head: () => ['$0'],
    sub: 'A new 24-hour key every 23 hours. Full access on one device.',
    src: 'projectreal.gg/en/pricing',
    scene: 'D',
  },
  {
    label: '05 · PLUS KEY',
    head: (e) => [`$${(2.99 * e).toFixed(2)}`],
    sub: '7 days, no ad-steps. Redeemed with a key, not a subscription.',
    src: 'projectreal.gg/en/pricing',
    scene: 'A',
  },
  {
    label: '06 · HOW IT WORKS',
    head: () => ['KEYS, NOT', 'SUBSCRIPTIONS'],
    sub: 'Plus and Pro keys come only from verified resellers.',
    src: 'projectreal.gg/en/pricing#redeem',
    scene: 'C',
  },
  {
    label: '07 · INJECTION',
    head: () => ['UNDER 5 SEC'],
    sub: 'Scripts that run with under 5 s injection speed, per the official homepage.',
    src: 'projectreal.gg',
    scene: 'D',
  },
  {
    label: '08 · WORKSPACE',
    head: () => ['EXECUTOR', '+ SCRIPTHUB'],
    sub: 'Cloud scripts, account tools and theme presets in one app.',
    src: 'projectreal.gg/en/about',
    scene: 'A',
  },
  {
    label: '09 · OFFICIAL DOMAINS',
    head: () => ['projectreal.gg'],
    sub: 'Also listed: projectreal.live · projectreal.net · realest.gg',
    src: 'projectreal.gg (footer)',
    scene: 'C',
  },
  {
    kind: 'end',
    label: '10 · JOIN',
    head: () => ['projectreal.gg'],
    sub: '',
    src: 'projectreal.gg · discord.gg/projectreal',
    scene: 'BRAND',
  },
];

// GPT-6.3 Astra launch recap. Unofficial fan edit: every line was checked on
// 2026-12-16 against openai.com/index/introducing-gpt-6-3-astra (the launch
// date comes from OpenAI's X post). No OpenAI logo or artwork is used.
export const ASTRA_COMPOSITION_ID = 'Astra63Launch';
const OAI = 'openai.com · introducing GPT-6.3 Astra';

export const ASTRA_BEATS: FactBeat[] = [
  {label: '01 · NEW MODEL', head: () => ['GPT-6.3', 'ASTRA'], sub: 'OpenAI\'s new flagship model. Rolling out since December 11, 2026.', src: 'x.com/OpenAI · 11 Dec 2026', scene: 'B'},
  {label: '02 · WHERE', head: () => ['CHATGPT', '+ CODEX'], sub: 'For all Plus, Pro, Business, Edu and Enterprise users.', src: OAI, scene: 'B'},
  {label: '03 · USAGE', head: (e) => [`${Math.round(3 * e)}X USAGE`], sub: 'Compared with GPT-6.2 Astra, for ChatGPT Plus, Pro and Business users.', src: OAI, scene: 'B'},
  {label: '04 · PERSISTENT MODE', head: () => ['WORKS FOR', 'HOURS'], sub: 'Sometimes for more than a day, on its own. In Codex and the Responses API.', src: OAI, scene: 'B'},
  {label: '05 · AUDIO + VIDEO', head: () => ['HEARS +', 'WATCHES'], sub: 'It processes sound directly as tokens and perceives motion in video.', src: OAI, scene: 'B'},
  {
    label: '06 · CODING',
    head: (e) => [`${(67.3 * e).toFixed(1)}%`],
    sub: 'Terminal-Bench 4.1, per OpenAI.',
    src: OAI,
    scene: 'B',
    bars: [
      {label: 'ASTRA', value: 0.673, shown: '67.3%'},
      {label: 'FABLE', value: 0.658, shown: '65.8%'},
      {label: 'NEON', value: 0.612, shown: '61.2%'},
    ],
  },
  {label: '07 · SPEED', head: (e) => [`+${Math.round(25 * e)}%`], sub: 'Faster serving in both standard and fast modes.', src: OAI, scene: 'B'},
  {label: '08 · API PRICE', head: () => ['$8 IN', '$40 OUT'], sub: 'Per million tokens. Unchanged from GPT-6.2 Astra.', src: OAI, scene: 'B'},
  {label: '09 · API MODEL ID', head: () => ['gpt-6.3-astra'], sub: 'Audio and video through the Responses API and the Agents API.', src: OAI, scene: 'B'},
  {
    kind: 'end',
    end: ['GPT-6.3 Astra', 'OUT NOW', 'openai.com', 'FAN-MADE RECAP · NOT AN OPENAI VIDEO · FACTS CHECKED 16 DEC 2026'],
    label: '10 · OUT NOW',
    head: () => ['GPT-6.3 Astra'],
    sub: '',
    src: 'openai.com',
    scene: 'B',
  },
];
