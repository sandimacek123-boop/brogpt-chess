# BroGPT Chess

A chess café that's open all night. Every game is a table: grab one, send a friend the link, and they're playing you the second they open it. Everyone after that stands around the table and watches. Players and spectators share one chat.

Made with Claude Code x Codex. Everything you see and hear (the café, the regulars, three piece sets, mugs, icons, sounds) was made for this site.

## Run it

```bash
npm install
npm run build
npx wrangler dev     # http://localhost:8787
npm test
```

`npm run dev` starts the site with hot reload, but tables with friends need `wrangler dev`.

## Put it online (Cloudflare, free)

1. Cloudflare dashboard → **Workers & Pages** → **Create application** → **GitHub** → pick `brogpt-chess`.
2. Name `brogpt-chess`, build command `npm run build`, deploy command `npx wrangler deploy`.
3. Pick the branch to publish, then **Save and Deploy**. Every push after that updates the site.

## How it works

| Folder | What's in it |
|---|---|
| `shared/` | Rules, clocks and table logic, used by the browser, the server and the tests |
| `worker/` | The Cloudflare Worker, one Durable Object per table, one for the café floor |
| `src/` | The site: board, pages, bots, analysis |
| `public/data/` | 2,000 puzzles and 3,865 named openings, built once by `scripts/build-data.mjs` |

There are no accounts. Your name, stats and games live in your browser (Profile → Backup saves a copy). The server checks every move and runs the clocks. A table is deleted 30 days after anyone last used it.

## Features

All 127 were seen working in a real browser before being ticked.

**Only here (11)**
- [x] Spectators stand around the board as mugs
- [x] Crowd call: spectators secretly guess the next move
- [x] Crowd score, with a crown for the best guesser
- [x] The lamp heats up as clocks run low
- [x] The receipt: your game printed as a café bill, saved as an image
- [x] Rewind to the move that lost it and play on from there
- [x] House rule cards you can stack
- [x] No Queens
- [x] Pawn Storm
- [x] Blindfold
- [x] Odds

**Board (22)**
- [x] Drag to move
- [x] Tap to move
- [x] Typed moves
- [x] Legal-move dots
- [x] Last-move highlight
- [x] Check highlight
- [x] Premoves
- [x] Promotion picker
- [x] Auto-queen
- [x] Move confirm
- [x] Arrows
- [x] Square marks
- [x] Flip
- [x] Coordinates
- [x] Move animation
- [x] Move sounds
- [x] Captured pieces
- [x] Material count
- [x] Clickable move list
- [x] Arrow-key browsing
- [x] Jump to start or end
- [x] Full-screen focus mode

**Tables with friends (34)**
- [x] Create a link
- [x] Copy it
- [x] Phone share sheet
- [x] QR code
- [x] Link preview card
- [x] Friend is seated automatically
- [x] Watch-only link
- [x] Colour choice
- [x] Time presets
- [x] Custom time
- [x] Increment
- [x] Untimed games
- [x] Clocks run by the server
- [x] Low-time warning
- [x] Draw offers
- [x] Takeback requests
- [x] Resign with confirm
- [x] Call the game off
- [x] Give 15 seconds
- [x] Rematch with colours swapped
- [x] Series score
- [x] Reconnects by itself
- [x] Connection status
- [x] "Stepped away" notice
- [x] Claim the win
- [x] "Your move" in the tab title
- [x] Private or public
- [x] Open seats list
- [x] Live café floor
- [x] Spectator count
- [x] Spectator list
- [x] King of the Hill
- [x] Three-check
- [x] Custom starting position

**Shared chat (10)**
- [x] One chat per table
- [x] Player and Spectator badges
- [x] Quick phrases
- [x] Emoji reactions
- [x] Typing indicator
- [x] Game events in chat
- [x] Mute a person
- [x] Hide spectator messages
- [x] Players can pause spectator chat
- [x] Unread badge

**The regulars (8)**
- [x] Eight bots from 400 to 2700
- [x] Trash talk
- [x] Clocks
- [x] Hints
- [x] Takebacks
- [x] Pick your side
- [x] Play from any position
- [x] Resume an unfinished game

**Analysis (14)**
- [x] Eval bar
- [x] Top three lines
- [x] Best-move arrow
- [x] Depth control
- [x] Full game review
- [x] Accuracy score
- [x] Move ratings
- [x] Eval graph
- [x] Key moments
- [x] Try your own lines
- [x] Load a PGN
- [x] Load a FEN
- [x] Board editor
- [x] Share a position by link

**Puzzles (10)**
- [x] Rated puzzles
- [x] Puzzle rating
- [x] Theme filter
- [x] Daily Special
- [x] Rush Hour
- [x] Three Spills
- [x] Streaks
- [x] Hints
- [x] Show the solution
- [x] Retry missed ones

**Back room (6)**
- [x] Piece lessons
- [x] Endgame drills against the engine
- [x] Opening explorer
- [x] Opening trainer
- [x] Name that square
- [x] The knight's errand

**Profile and settings (12)**
- [x] Nickname and mug maker
- [x] Win and loss stats
- [x] Rating against the bots
- [x] History with filters
- [x] Replay and PGN export
- [x] Badges
- [x] Daily streak
- [x] Backup and restore
- [x] Dark, light or device theme
- [x] Board colours, including your own
- [x] Three piece sets
- [x] Sound and animation controls

## Known limits

- Spectators can type hints in the shared chat. Players can hide or pause it.
- Reviews grade moves as normal chess, so in King of the Hill and Three-check only the winning move knows about the house rule.
- Stats don't follow you to another device unless you move the backup file.

## Credits

Stockfish 19 (GPL-3.0) runs in the visitor's browser, unmodified. chess.js (BSD 2-Clause), React and qrcode-generator (MIT), Caprasimo and Figtree (SIL OFL). Puzzles and opening names come from Lichess's public domain (CC0) data. Links and licences are on the site's Credits page.
