import { Chess } from 'chess.js'
import { engine, type Line } from './engine.ts'
import { pick } from './lib.ts'
import { continuations, loadOpenings } from './openings.ts'

type Mood = 'hello' | 'take' | 'check' | 'ouch' | 'hehe' | 'idle' | 'win' | 'lose' | 'draw' | 'takeback'

export interface Bot {
  id: string
  name: string
  rating: number
  blurb: string
  style: string
  /** How they pick moves. Below 1320 the engine can't play badly enough, so they choose from its top moves with some wobble. */
  brain: { depth: number; wobble: number; slip: number; love?: 'takes' | 'checks' } | { elo: number } | { movetime: number }
  book: number
  lines: Record<Mood, string[]>
}

export const BOTS: Bot[] = [
  {
    id: 'zrno', name: 'Zrno', rating: 400, style: 'Chaos', blurb: 'A coffee bean. Learned the rules this morning.', book: 0,
    brain: { depth: 1, wobble: 260, slip: 0.42 },
    lines: {
      hello: ['hi!! which one is the horse', 'i am a bean. be nice'], take: ['ooh i got one', 'finders keepers'], check: ['is that check? i think thats check'],
      ouch: ['i wasnt using that anyway', 'ow'], hehe: ['did you mean to do that?', 'free snack!'], idle: ['do the little ones go backwards', 'i can hear the grinder. hurry up'],
      win: ['I WON?? tell everyone'], lose: ['again again again'], draw: ['so we both win?'], takeback: ['wait we can do that??'],
    },
  },
  {
    id: 'burek', name: 'Burek', rating: 650, style: 'Greedy', blurb: 'Fresh from the oven. Eats anything left on the board.', book: 2,
    brain: { depth: 2, wobble: 150, slip: 0.24, love: 'takes' },
    lines: {
      hello: ['Sit. Eat. Lose.', 'I am best served warm, like revenge.'], take: ['Nom.', 'Crunchy.', 'Needs yoghurt.'], check: ['Careful, hot!'],
      ouch: ['Hey, that was my filling!', 'You bit me.'], hehe: ['You left that out on the counter.', 'Self-service, I like it.'], idle: ['I am getting cold here.', 'Meat or cheese? Answer carefully.'],
      win: ['And now, a nap.'], lose: ['Crumbs. I am crumbs.'], draw: ['We split it in half. Fair.'], takeback: ['Fine, but you pay for the napkin.'],
    },
  },
  {
    id: 'marta', name: 'Teta Marta', rating: 900, style: 'Gossip', blurb: 'Everyone’s aunt. Knows your whole family and your weak squares.', book: 4,
    brain: { depth: 3, wobble: 90, slip: 0.13 },
    lines: {
      hello: ['Look how tall you got! Sit, sit.', 'Your mother says you play well. We will see.'], take: ['I will just tidy that away.', 'You weren’t using it, dear.'], check: ['Check, dear. Put a jacket on that king.'],
      ouch: ['Oh! And I made you cookies.', 'Rude. Just like your uncle.'], hehe: ['Oh honey, no.', 'I’m telling your mother about that move.'], idle: ['So, any news? Anyone special?', 'Did you eat today?'],
      win: ['Good game! Take some soup home.'], lose: ['Clever thing. You get that from my side.'], draw: ['Nobody lost, lovely. Coffee?'], takeback: ['This once. I saw nothing.'],
    },
  },
  {
    id: 'dren', name: 'Dren', rating: 1150, style: 'Attacker', blurb: 'Skips class to play here. Every move is an attack.', book: 6,
    brain: { depth: 5, wobble: 55, slip: 0.06, love: 'checks' },
    lines: {
      hello: ['got ten minutes before maths. easy', 'you’re warm-up'], take: ['yoink', 'mine now'], check: ['check. run.', 'knock knock'],
      ouch: ['ok that was lowkey clean', 'whatever, i’m cooking'], hehe: ['bro. BRO.', 'thanks for the donation'], idle: ['the bell’s gonna ring', 'are you buffering'],
      win: ['gg go next'], lose: ['lag. it was lag.'], draw: ['mid result for both of us'], takeback: ['taking it back?? ok grandpa'],
    },
  },
  {
    id: 'nona', name: 'Nona', rating: 1400, style: 'Patient', blurb: 'Knits between moves. Has never once been in a hurry.', book: 8, brain: { elo: 1400 },
    lines: {
      hello: ['Take your time. I have all evening and a lot of wool.', 'Ah, company. Mind the yarn.'], take: ['One less thing to dust.', 'Snip.'], check: ['Check, little one.'],
      ouch: ['I dropped a stitch there.', 'Well spotted.'], hehe: ['Mm. You’ll want that one back.', 'Patience, patience.'], idle: ['This will be a scarf. Or a very long sock.', 'Good moves are like soup. Slow.'],
      win: ['There we are. Same time tomorrow?'], lose: ['Oh, well done. I’ll finish your scarf.'], draw: ['A nice even seam.'], takeback: ['Unpick it and try again.'],
    },
  },
  {
    id: 'kvas', name: 'Profesor Kvas', rating: 1750, style: 'By the book', blurb: 'Taught openings for forty years. Will name yours, unprompted.', book: 16, brain: { elo: 1750 },
    lines: {
      hello: ['Pens down. Begin.', 'I hope you did the reading.'], take: ['As covered in chapter four.', 'Elementary.'], check: ['Check. Show your working.'],
      ouch: ['Hm. That wasn’t on the syllabus.', 'Interesting. Wrong, I hope, but interesting.'], hehe: ['See me after class.', 'I am underlining that in red.'], idle: ['The clock is also grading you.', 'A knight on the rim is dim. Write that down.'],
      win: ['A pass. For me.'], lose: ['Full marks. I shall be insufferable about having taught you.'], draw: ['Adequate, on both sides.'], takeback: ['Corrections in pencil only.'],
    },
  },
  {
    id: 'night', name: 'Night Shift', rating: 2150, style: 'Quiet killer', blurb: 'The barista after midnight. Half asleep, still beats most people.', book: 12, brain: { elo: 2150 },
    lines: {
      hello: ['*yawn* …kitchen’s closed. board’s open.', 'one game. then i mop.'], take: ['cleaned that up.', 'mm.'], check: ['check. *sip*'],
      ouch: ['ok. i’m awake now.', 'huh.'], hehe: ['even my left paw saw that.', 'spill on table two.'], idle: ['the fridge hums in e flat.', 'three hours till sunrise.'],
      win: ['lights off on your way out.'], lose: ['…need more coffee.'], draw: ['fine. we both go home.'], takeback: ['didn’t see anything. eyes were closed.'],
    },
  },
  {
    id: 'landlord', name: 'The Landlord', rating: 2700, style: 'No mercy', blurb: 'Owns the building. Collects on the first of the month, and on move 30.', book: 10, brain: { movetime: 900 },
    lines: {
      hello: ['Rent is due.', 'You’re in my chair.'], take: ['Repossessed.', 'I’ll be keeping the deposit.'], check: ['Eviction notice.'],
      ouch: ['That’s going on your bill.', 'Bold. Expensive, but bold.'], hehe: ['Damage to the property. Noted.', 'Did you read the contract?'], idle: ['I charge by the minute.', 'I can wait. I own the clock.'],
      win: ['Keys on the table, please.'], lose: ['…This month is free. Tell no one.'], draw: ['We’ll renegotiate.'], takeback: ['There is a fee for that.'],
    },
  },
]
export const botById = (id: string) => BOTS.find((b) => b.id === id) ?? BOTS[0]

const score = (l: Line, sign: number) => (l.mate !== null ? (l.mate > 0 ? 10_000 - l.mate : -10_000 - l.mate) : l.cp ?? 0) * sign

export async function botMove(bot: Bot, fen: string, sans: string[], standardStart: boolean): Promise<string> {
  const chess = new Chess(fen)
  const legal = chess.moves({ verbose: true })
  if (legal.length === 1) return legal[0].lan

  if (standardStart && sans.length < bot.book) {
    const next = continuations(await loadOpenings().catch(() => []), sans).slice(0, 5)
    let roll = Math.random() * next.reduce((n, c) => n + c.count, 0)
    const san = next.find((c) => (roll -= c.count) <= 0)?.san
    const m = legal.find((x) => x.san === san)
    if (m) return m.lan
  }

  const { brain } = bot
  if (!('wobble' in brain)) {
    const limits = 'elo' in brain ? { elo: brain.elo, movetime: 350 } : { movetime: brain.movetime }
    const { best } = await engine.go(fen, limits).done
    return best || pick(legal).lan
  }

  if (Math.random() < brain.slip) return pick(legal).lan
  const sign = chess.turn() === 'w' ? 1 : -1
  const { lines, best } = await engine.go(fen, { depth: brain.depth, lines: 12 }).done
  const options = lines.filter(Boolean).flatMap((l) => {
    const m = legal.find((x) => x.lan === l.pv[0])
    if (!m) return []
    const loved = brain.love === 'takes' ? !!m.captured : brain.love === 'checks' ? m.san.includes('+') : false
    return [{ m, value: score(l, sign) + (loved ? 70 : 0) - Math.log(1 / Math.random()) * brain.wobble }]
  })
  options.sort((a, b) => b.value - a.value)
  return options[0]?.m.lan ?? (best || pick(legal).lan)
}

export const eloAfter = (mine: number, theirs: number, points: number, k = 32) => Math.max(100, Math.round(mine + k * (points - 1 / (1 + 10 ** ((theirs - mine) / 400)))))
