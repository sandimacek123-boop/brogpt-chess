# BroGPT Chess ♟️

Android app for learning chess and getting better at thinking before you move.

- **Learn**: 5 short lessons (CCT thinking habit, opening principles, mates, tactics, endgames). You solve real positions, you don't just read.
- **Play**: a bot with 4 levels (Noob → Beast). **Think coach** checks every move you make. If you blunder, it says why ("they just take your queen on g4") and offers a take-back. After each bot move it tells you what that move attacks.
- **Openings**: 8 lines (Italian, Ruy Lopez, Queen's Gambit, London / Sicilian Najdorf, Caro-Kann, French, King's Indian). You play your side, and every move explains *why*.
- **Puzzles**: 347 real puzzles from the [lichess puzzle database](https://database.lichess.org/#puzzles) (CC0), easiest first. Hint 1 names the pattern, hint 2 shows the piece.

## Install
Copy `app-debug.apk` to your phone, open it, and allow "install unknown apps" when Android asks.

## Build
Needs JDK 17+ and the Android SDK (platform 35). Run `./gradlew assembleDebug`. The APK ends up in `app/build/outputs/apk/debug/`.
`./gradlew testDebugUnitTest` checks every opening line, lesson answer and puzzle with the engine, and clicks through the UI with Robolectric (screenshots go to `app/build/shots/`).

Chess rules come from [chesslib](https://github.com/bhlangonijr/chesslib). The engine is a small alpha-beta search in `Engine.kt`.
`app/debug.keystore` is a throwaway debug key (password `android`). It's committed so every build can update the installed app without wiping your progress.
