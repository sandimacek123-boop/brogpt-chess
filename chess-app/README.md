# BroGPT Chess ♞

An Android app (Android 8.0+, built for Android 11) that teaches chess as a game. It works fully offline.

- **Login / register**: accounts live on the phone, and passwords are PBKDF2-hashed.
- **Learn**: 18 lessons with XP and a daily streak. They go from how each piece moves through castling, en passant and checkmate, up to forks, pins, skewers and mate in 2.
- **Play**: 6 Stockfish bots (~400 → 3000+), or pass & play with a friend. You get hints and takebacks, and a **coach** that warns you right after an inaccuracy, mistake or blunder.
- **Free analyzer**: Stockfish 19 checks every move of your games, or of any PGN you paste from chess.com or lichess. You get accuracy %, ?!/?/?? marks, an eval graph and best-move arrows.
- **Puzzles**: 600 lichess puzzles (ratings 500–2500) with your own puzzle rating.

## Install on your phone
1. Get `app-debug.apk` (build it as shown below, or use the one you were sent).
2. Open it on the phone and allow "Install unknown apps" for your browser or file manager when Android asks.

## Build
You need JDK 17+ and the Android SDK (Android Studio installs both).
```
./gradlew assembleDebug        # → app/build/outputs/apk/debug/app-debug.apk
```

## How it's built
A tiny native shell (`app/src/main/java/.../MainActivity.java`) shows a WebView. That WebView serves `app/src/main/assets/www/` from `https://appassets.androidplatform.net`. The whole app is plain HTML/CSS/JS modules in that folder, so there is no bundler.

| File | What |
| --- | --- |
| `app.js` | router, login/register, home, games list, profile |
| `auth.js` | accounts, XP, levels, streak (localStorage) |
| `play.js` | bots, pass & play, coach |
| `review.js` + `analysis.js` | game analyzer |
| `train.js` + `lessons.js` | lessons + puzzles |
| `engine.js` | Stockfish (WASM, web worker) UCI queue |
| `board.js` | chessground board ↔ chess.js rules |

## Tests
```
node --test tests/logic.test.mjs   # lessons, all 600 puzzles, move judging, accounts
node tests/e2e.mjs [shotsDir]      # Playwright phone-size UI run (needs playwright + chromium)
```

## Credits & license
- [Stockfish](https://stockfishchess.org) via [stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0)
- [chessground](https://github.com/lichess-org/chessground) board and cburnett pieces (GPL-3.0)
- [chess.js](https://github.com/jhlywa/chess.js) (BSD-2)
- Puzzles from the [lichess puzzle database](https://database.lichess.org/#puzzles) (CC0). Rebuild them with `pip install zstandard && python3 tools/make_puzzles.py`

Because of Stockfish and chessground, this app is GPL-3.0.
