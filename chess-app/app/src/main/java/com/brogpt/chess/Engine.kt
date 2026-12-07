package com.brogpt.chess

import com.github.bhlangonijr.chesslib.Board
import com.github.bhlangonijr.chesslib.Piece
import com.github.bhlangonijr.chesslib.PieceType
import com.github.bhlangonijr.chesslib.Side
import com.github.bhlangonijr.chesslib.Square
import com.github.bhlangonijr.chesslib.move.Move
import com.github.bhlangonijr.chesslib.move.MoveList
import kotlin.math.abs
import kotlin.math.max
import kotlin.random.Random

const val START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
const val MATE = 100_000

val PieceType.cp: Int
    get() = when (this) {
        PieceType.PAWN -> 100; PieceType.KNIGHT -> 320; PieceType.BISHOP -> 330
        PieceType.ROOK -> 500; PieceType.QUEEN -> 900; else -> 0
    }

fun Board.copy(): Board = Board().also { it.loadFromFen(fen) } // independent board, safe to search on another thread

fun uci(m: Move): String =
    m.from.value().lowercase() + m.to.value().lowercase() +
        (m.promotion?.takeIf { it != Piece.NONE }?.fenSymbol?.lowercase() ?: "")

fun san(b: Board, m: Move): String = MoveList(b.fen).apply { add(m) }.toSanArray()[0]

private fun norm(s: String) = s.trim().trimEnd('+', '#', '!', '?')

/** A legal move written as UCI ("e2e4") or SAN ("Nf3"), or null if it isn't legal here. */
fun Board.find(move: String): Move? =
    legalMoves().firstOrNull { uci(it) == move || norm(san(this, it)) == norm(move) }

fun pieceName(p: Piece) =
    if (p == Piece.NONE) "empty" else "${p.pieceSide.name.lowercase()} ${p.pieceType.name.lowercase()}"

// Simplified-evaluation piece-square tables, written from White's side with a8 first.
private val PST = mapOf(
    PieceType.PAWN to intArrayOf(
        0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10,
        5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5,
        5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0),
    PieceType.KNIGHT to intArrayOf(
        -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40,
        -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
        -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30,
        -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50),
    PieceType.BISHOP to intArrayOf(
        -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10,
        -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
        -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10,
        -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20),
    PieceType.ROOK to intArrayOf(
        0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0),
    PieceType.QUEEN to intArrayOf(
        -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10,
        -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
        0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10,
        -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20),
)
private val KING_MID = intArrayOf(
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20)
private val KING_END = intArrayOf(
    -50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30,
    -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50)

/** Material + piece-square score, from the side to move's point of view. */
fun evaluate(b: Board): Int {
    val heavy = listOf(Piece.WHITE_KNIGHT, Piece.WHITE_BISHOP, Piece.WHITE_ROOK, Piece.WHITE_QUEEN,
        Piece.BLACK_KNIGHT, Piece.BLACK_BISHOP, Piece.BLACK_ROOK, Piece.BLACK_QUEEN)
        .sumOf { java.lang.Long.bitCount(b.getBitboard(it)) * it.pieceType.cp }
    val kingTable = if (heavy <= 1500) KING_END else KING_MID
    var s = 0
    for (i in 0 until 64) {
        val p = b.getPiece(Square.squareAt(i))
        if (p == Piece.NONE) continue
        val white = p.pieceSide == Side.WHITE
        val idx = if (white) (7 - i / 8) * 8 + i % 8 else i
        val v = p.pieceType.cp + (PST[p.pieceType] ?: kingTable)[idx]
        s += if (white) v else -v
    }
    return if (b.sideToMove == Side.WHITE) s else -s
}

data class Result(val move: Move?, val score: Int)

private class Search(val deadline: Long) {
    var nodes = 0
    var aborted = false

    fun order(b: Board, moves: List<Move>, first: Move? = null) = moves.sortedByDescending { m ->
        val victim = b.getPiece(m.to)
        when {
            m == first -> 1_000_000
            victim != Piece.NONE -> 10_000 + victim.pieceType.cp * 10 - b.getPiece(m.from).pieceType.cp
            m.promotion != null && m.promotion != Piece.NONE -> 9_000
            else -> 0
        }
    }

    private fun tick() {
        if ((++nodes and 1023) == 0 && System.currentTimeMillis() > deadline) aborted = true
    }

    fun negamax(b: Board, depth: Int, alpha0: Int, beta: Int, ply: Int): Int {
        tick()
        if (aborted) return 0
        if (depth <= 0) return quiesce(b, alpha0, beta)
        val moves = b.legalMoves()
        if (moves.isEmpty()) return if (b.isKingAttacked) -MATE + ply else 0
        var alpha = alpha0
        for (m in order(b, moves)) {
            b.doMove(m)
            val score = -negamax(b, depth - 1, -beta, -alpha, ply + 1)
            b.undoMove()
            if (aborted) return 0
            if (score >= beta) return score
            if (score > alpha) alpha = score
        }
        return alpha
    }

    // shortcut: no check evasions in quiescence, so it can misjudge positions where the side to move is in check
    private fun quiesce(b: Board, alpha0: Int, beta: Int): Int {
        tick()
        val stand = evaluate(b)
        if (aborted || stand >= beta) return stand
        var alpha = max(alpha0, stand)
        for (m in order(b, b.pseudoLegalCaptures())) {
            if (!b.isMoveLegal(m, false)) continue
            b.doMove(m)
            val score = -quiesce(b, -beta, -alpha)
            b.undoMove()
            if (score >= beta) return score
            if (score > alpha) alpha = score
        }
        return alpha
    }
}

/**
 * Iterative-deepening alpha-beta. Searches [board] in place (pass a [copy] when the UI owns it).
 * [noise] adds random centipawns per root move so the easy bots make human-ish mistakes.
 */
fun think(board: Board, maxDepth: Int, timeMs: Long, noise: Int = 0): Result {
    val moves = board.legalMoves()
    if (moves.isEmpty()) return Result(null, if (board.isKingAttacked) -MATE else 0)
    val s = Search(System.currentTimeMillis() + timeMs)
    var best = Result(moves[0], 0)
    for (depth in 1..maxDepth) {
        var alpha = -MATE - 1
        var bestMove: Move? = null
        for (m in s.order(board, moves, best.move)) {
            board.doMove(m)
            // noisy bots need exact scores for every root move, so they search with a full window
            var score = -s.negamax(board, depth - 1, -MATE - 1, if (noise > 0) MATE + 1 else -alpha, 1)
            board.undoMove()
            if (s.aborted) break
            if (noise > 0) score += Random.nextInt(-noise, noise + 1)
            if (score > alpha) { alpha = score; bestMove = m }
        }
        if (s.aborted) break // keep the last finished depth
        best = Result(bestMove, alpha)
        if (abs(alpha) > MATE - 1000) break
    }
    return best
}

/** What the coach says after you move: how much worse it was than the best move, and why. */
data class Review(val loss: Int, val text: String)

fun review(before: Board, move: Move): Review {
    val best = think(before.copy(), 3, 1500)
    val after = before.copy().apply { doMove(move) }
    val reply = think(after.copy(), 2, 1500)
    val moveScore = -reply.score
    val loss = if (moveScore >= 500) 0 else best.score - moveScore // still crushing? don't nag
    val yours = san(before, move)
    val r = reply.move ?: return Review(0, "")
    val replySan = san(after, r)
    val taken = after.getPiece(r.to)
    val why = when {
        moveScore < -MATE + 1000 -> "after $yours they can force checkmate (starting with $replySan) 💀"
        taken != Piece.NONE -> "after $yours they just play $replySan and grab your ${taken.pieceType.name.lowercase()} on ${r.to.value().lowercase()}"
        else -> "$yours is way worse than what you had. something better was there — scan checks & captures again"
    }
    return Review(loss, "⚠️ hold up — $why. take it back and actually think?")
}

/** After the bot moves: is it check, or which of your pieces did that move start hitting? */
fun threats(b: Board, m: Move): String {
    val bot = b.getPiece(m.to).pieceSide ?: return ""
    if (b.isKingAttacked) return "that's CHECK — deal with it."
    val hit = (0 until 64).map { Square.squareAt(it) }.filter { sq ->
        val p = b.getPiece(sq)
        p != Piece.NONE && p.pieceSide != bot && p.pieceType != PieceType.KING &&
            (b.squareAttackedBy(sq, bot) and m.to.bitboard) != 0L &&
            (b.squareAttackedBy(sq, bot.flip()) == 0L || b.getPiece(m.to).pieceType.cp < p.pieceType.cp)
    }
    if (hit.isEmpty()) return "no direct threat. your turn: checks? captures? threats?"
    return "it's hitting your " + hit.joinToString(" and ") {
        "${b.getPiece(it).pieceType.name.lowercase()} on ${it.value().lowercase()}"
    } + " 👀"
}

fun gameOver(b: Board, you: Side): String? = when {
    b.isMated -> if (b.sideToMove == you) "checkmate. bot got you this time 🥀" else "CHECKMATE. you cooked 🔥"
    b.isStaleMate -> "stalemate — draw 🤝"
    b.isDraw -> "draw 🤝 (repetition, 50 moves or not enough material)"
    else -> null
}
