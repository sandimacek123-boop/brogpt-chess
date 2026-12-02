// Lesson path. A step is solved by playing one of `accept` (UCI) or, with goal 'mate', any checkmating move.
// Lessons with `theme` use the easiest bundled lichess puzzles of that theme instead of hand-made steps.
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const LESSONS = [
  {
    id: 'rook', icon: '♜', title: 'The Rook',
    intro: 'Rooks slide any number of squares in a straight line: up, down, left or right.',
    steps: [
      { fen: 'k7/8/8/3p4/8/8/8/3R2K1 w - - 0 1', text: 'Capture the pawn on d5 with your rook.', accept: ['d1d5'] },
      { fen: 'k7/8/8/8/R6n/8/8/6K1 w - - 0 1', text: 'Rooks go sideways too. Grab the knight on h4!', accept: ['a4h4'] },
    ],
  },
  {
    id: 'bishop', icon: '♝', title: 'The Bishop',
    intro: 'Bishops move diagonally as far as they like. A bishop stays on its square color forever.',
    steps: [
      { fen: 'k7/8/8/8/8/2p5/8/B5K1 w - - 0 1', text: 'Take the pawn on c3 with your bishop.', accept: ['a1c3'] },
      { fen: 'k7/7r/8/8/8/8/8/1B4K1 w - - 0 1', text: 'Long diagonal snipe: capture the rook on h7.', accept: ['b1h7'] },
    ],
  },
  {
    id: 'queen', icon: '♛', title: 'The Queen',
    intro: 'The queen = rook + bishop. Straight lines AND diagonals. Your strongest piece.',
    steps: [
      { fen: 'k7/3n4/8/8/8/8/8/3Q2K1 w - - 0 1', text: 'Straight up the file: take the knight on d7.', accept: ['d1d7'] },
      { fen: 'k7/8/8/7b/8/8/8/3Q2K1 w - - 0 1', text: 'Now diagonally: take the bishop on h5.', accept: ['d1h5'] },
    ],
  },
  {
    id: 'knight', icon: '♞', title: 'The Knight',
    intro: 'Knights jump in an L: two squares one way, then one square to the side. They hop over pieces!',
    steps: [
      { fen: 'k7/8/8/4p3/8/3N4/8/6K1 w - - 0 1', text: 'Jump onto the pawn on e5.', accept: ['d3e5'] },
      { fen: START, text: 'Knights can jump over the pawns. Play the knight from g1 to f3.', accept: ['g1f3'] },
    ],
  },
  {
    id: 'king', icon: '♚', title: 'The King',
    intro: 'The king moves one square in any direction and can never step into check. Lose him = lose the game.',
    steps: [
      { fen: 'k7/8/8/8/8/8/3p4/4K3 w - - 0 1', text: 'The pawn on d2 is attacking your king (check)! Kings capture too, take it.', accept: ['e1d2'] },
      { fen: 'k7/8/8/8/8/8/r7/4K3 w - - 0 1', text: 'The rook guards the whole 2nd rank. Move your king to a safe square.', accept: ['e1d1', 'e1f1'] },
    ],
  },
  {
    id: 'pawn', icon: '♟', title: 'The Pawn',
    intro: 'Pawns move forward one square (two on their first move) but capture diagonally.',
    steps: [
      { fen: START, text: 'Push your e-pawn two squares forward.', accept: ['e2e4'] },
      { fen: 'k7/8/8/3p4/4P3/8/8/6K1 w - - 0 1', text: 'Pawns capture diagonally. Take on d5.', accept: ['e4d5'] },
    ],
  },
  {
    id: 'promotion', icon: '👑', title: 'Promotion',
    intro: 'A pawn that reaches the last rank turns into a queen, rook, bishop or knight. Usually a queen!',
    steps: [
      { fen: 'k7/4P3/8/8/8/8/8/6K1 w - - 0 1', text: 'Push the pawn to e8 and make a queen.', accept: ['e7e8q'] },
    ],
  },
  {
    id: 'castling', icon: '🏰', title: 'Castling',
    intro: 'Castling tucks your king into safety and activates a rook in one move. Move the king two squares toward a rook.',
    steps: [
      { fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', text: 'Castle! Drag your king two squares left or right.', accept: ['e1g1', 'e1c1'] },
    ],
  },
  {
    id: 'enpassant', icon: '👻', title: 'En passant',
    intro: 'If an enemy pawn jumps two squares and lands right next to your pawn, you may capture it as if it moved one. Only on the very next move!',
    steps: [
      { fen: 'k7/8/8/3pP3/8/8/8/6K1 w - d6 0 1', text: 'Black just played d7-d5. Capture en passant: move your pawn to d6.', accept: ['e5d6'] },
    ],
  },
  {
    id: 'check', icon: '⚠️', title: 'Check',
    intro: 'Check = your king is attacked. You MUST deal with it: move the king, block, or capture the attacker.',
    steps: [
      { fen: '4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1', text: 'The rook checks your king. Block it with your bishop!', accept: ['d2e3'] },
    ],
  },
  {
    id: 'mate1', icon: '☠️', title: 'Checkmate',
    intro: 'Checkmate = check with no way out. That wins the game instantly.',
    steps: [
      { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', text: 'Back-rank mate: the black king is trapped by its own pawns. Deliver mate!', goal: 'mate' },
      { fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', text: 'Your king guards the escape squares. Mate with the queen.', goal: 'mate' },
    ],
  },
  {
    id: 'stalemate', icon: '🤝', title: 'Don\'t stalemate',
    intro: 'Stalemate = the side to move has no legal moves but is NOT in check. It\'s a draw, so don\'t throw away a win!',
    steps: [
      { fen: 'k7/2Q5/1K6/8/8/8/8/8 w - - 0 1', text: 'Lots of moves here are stalemate. Find a checkmate instead.', goal: 'mate' },
    ],
  },
  {
    id: 'opening', icon: '📖', title: 'Opening basics',
    intro: 'Three rules: grab the center, develop your pieces, castle early.',
    steps: [
      { fen: START, text: 'Grab the center with a pawn: e4 or d4.', accept: ['e2e4', 'd2d4'] },
      { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Develop a knight toward the center.', accept: ['g1f3', 'b1c3'] },
      { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', text: 'Pieces are out. Now get your king safe: castle.', accept: ['e1g1'] },
    ],
  },
  { id: 'hanging', icon: '🎁', title: 'Free pieces', intro: 'If a piece is not protected, take it! These puzzles have a free piece to grab.', theme: 'hangingPiece' },
  { id: 'fork', icon: '🍴', title: 'Forks', intro: 'A fork attacks two things at once. Knights are fork masters. Find the fork!', theme: 'fork' },
  { id: 'pin', icon: '📌', title: 'Pins', intro: 'A pinned piece can\'t move without exposing something bigger behind it.', theme: 'pin' },
  { id: 'skewer', icon: '🍢', title: 'Skewers', intro: 'A skewer is a reverse pin: attack the big piece, win the one behind it.', theme: 'skewer' },
  { id: 'mate2', icon: '🎯', title: 'Mate in 2', intro: 'Now think two moves ahead. Force checkmate in two.', theme: 'mateIn2' },
];
