package com.brogpt.chess

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import com.github.bhlangonijr.chesslib.Board
import com.github.bhlangonijr.chesslib.Piece
import com.github.bhlangonijr.chesslib.PieceType
import com.github.bhlangonijr.chesslib.Side
import com.github.bhlangonijr.chesslib.Square
import com.github.bhlangonijr.chesslib.move.Move
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** A chesslib board plus what the UI needs to redraw it. Bump [tick] after every mutation. */
class ChessState(fen: String = START_FEN) {
    var board: Board = Board().apply { loadFromFen(fen) }
        private set
    var tick by mutableIntStateOf(0)
        private set
    var selected by mutableStateOf<Square?>(null)
    var hints by mutableStateOf(emptySet<Square>())
    val sans = mutableStateListOf<String>()

    fun load(fen: String) {
        board = Board().apply { loadFromFen(fen) }
        sans.clear()
        changed()
    }

    fun play(m: Move) {
        sans += san(board, m)
        board.doMove(m)
        changed()
    }

    fun undo() {
        if (board.backup.isEmpty()) return
        board.undoMove()
        sans.removeLastOrNull()
        changed()
    }

    private fun changed() {
        selected = null
        hints = emptySet()
        tick++
    }
}

/** A line to find: lesson steps and puzzles. You play every other move, the app replies. */
class Drill(private val scope: CoroutineScope, private val onDone: (clean: Boolean) -> Unit = {}) {
    val chess = ChessState()
    private var moves = emptyList<String>()
    private var idx = 0
    private var job: Job? = null
    var you by mutableStateOf(Side.WHITE)
        private set
    var done by mutableStateOf(false)
        private set
    var busy by mutableStateOf(false)
        private set
    var feedback by mutableStateOf("")
        private set
    var clean = true
        private set

    fun load(fen: String, line: List<String>, opponentFirst: Boolean) {
        job?.cancel()
        chess.load(fen)
        moves = line; idx = 0; done = false; busy = false; clean = true
        you = if (opponentFirst) chess.board.sideToMove.flip() else chess.board.sideToMove
        feedback = "you're ${you.name.lowercase()} — find the best move"
        if (opponentFirst) reply()
    }

    private fun expected() = moves.getOrNull(idx)?.split('|')?.mapNotNull { chess.board.find(it) } ?: emptyList()

    fun userMove(m: Move) {
        if (done || busy) return
        val right = m in expected()
        chess.play(m)
        if (right || chess.board.isMated) return advance()
        clean = false
        feedback = "❌ nah, not that one. think again — checks, captures, threats"
        busy = true
        job = scope.launch { delay(700); chess.undo(); busy = false }
    }

    fun showMe() {
        if (done || busy) return
        clean = false
        expected().firstOrNull()?.let { chess.play(it); advance() }
    }

    fun hint() {
        clean = false
        chess.hints = expected().map { it.from }.toSet()
    }

    private fun advance() {
        idx++
        if (idx >= moves.size || chess.board.isMated) {
            done = true
            feedback = if (clean) "✅ solved first try, you're cooking" else "✅ got it"
            onDone(clean)
        } else {
            feedback = "✅ good — keep going"
            reply()
        }
    }

    private fun reply() {
        busy = true
        job = scope.launch {
            delay(500)
            chess.board.find(moves[idx])?.let { chess.play(it) }
            idx++
            busy = false
        }
    }
}

private val LIGHT = Color(0xFFEBD7B5)
private val DARK = Color(0xFFB07D5A)
private val LAST = Color(0x99E6D84E)
private val SELECTED = Color(0xCC7FC97F)
private val GLYPH = mapOf(
    PieceType.KING to "♚", PieceType.QUEEN to "♛", PieceType.ROOK to "♜",
    PieceType.BISHOP to "♝", PieceType.KNIGHT to "♞", PieceType.PAWN to "♟",
)

@Composable
fun ChessBoard(state: ChessState, flipped: Boolean, enabled: Boolean, onMove: (Move) -> Unit) {
    val tick = state.tick
    val b = state.board
    val legal = remember(tick, b) { b.legalMoves() }
    val sel = state.selected
    val targets = legal.filter { it.from == sel }.map { it.to }.toSet()
    val last = b.backup.lastOrNull()?.move
    val check = if (b.isKingAttacked) b.getKingSquare(b.sideToMove) else null

    fun tap(s: Square) {
        // shortcut: always promotes to a queen; add a picker if underpromotion content ever ships
        val move = legal.filter { it.from == sel && it.to == s }
            .let { ms -> ms.firstOrNull { it.promotion?.pieceType == PieceType.QUEEN } ?: ms.firstOrNull() }
        when {
            move != null -> onMove(move)
            legal.any { it.from == s } -> state.selected = s
            else -> state.selected = null
        }
    }

    BoxWithConstraints(Modifier.fillMaxWidth().aspectRatio(1f)) {
        val cell = maxWidth / 8
        val font = with(LocalDensity.current) { (cell * 0.78f).toSp() }
        val label = with(LocalDensity.current) { (cell * 0.2f).toSp() }
        Column {
            for (row in 0 until 8) Row {
                for (col in 0 until 8) {
                    val rank = if (flipped) row else 7 - row
                    val file = if (flipped) 7 - col else col
                    val s = Square.squareAt(rank * 8 + file)
                    val p = b.getPiece(s)
                    val light = (rank + file) % 2 == 1
                    val bg = if (light) LIGHT else DARK
                    Box(
                        Modifier.size(cell).background(bg)
                            .clickable(enabled = enabled) { tap(s) }
                            .semantics { contentDescription = "${s.value().lowercase()} ${pieceName(p)}" },
                        contentAlignment = Alignment.Center,
                    ) {
                        when {
                            s == sel -> Box(Modifier.fillMaxSize().background(SELECTED))
                            last != null && (s == last.from || s == last.to) -> Box(Modifier.fillMaxSize().background(LAST))
                        }
                        if (s == check) Box(Modifier.fillMaxSize().background(Color(0x99E53935), CircleShape))
                        if (s in state.hints) Box(Modifier.fillMaxSize().border(3.dp, Color(0xFF2E9BFF)))
                        if (col == 0) Coord("${rank + 1}", label, light, Alignment.TopStart)
                        if (row == 7) Coord("${'a' + file}", label, light, Alignment.BottomEnd)
                        if (p != Piece.NONE) Glyph(p, font)
                        if (s in targets) {
                            if (p == Piece.NONE) Box(Modifier.size(cell * 0.3f).background(Color(0x55000000), CircleShape))
                            else Box(Modifier.fillMaxSize().border(4.dp, Color(0x77000000), CircleShape))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Coord(text: String, size: TextUnit, light: Boolean, align: Alignment) {
    Box(Modifier.fillMaxSize().padding(2.dp), contentAlignment = align) {
        Text(text, fontSize = size, color = if (light) DARK else LIGHT, modifier = Modifier.clearAndSetSemantics {})
    }
}

private val GLYPH_STYLE = TextStyle(
    platformStyle = PlatformTextStyle(includeFontPadding = false),
    lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.Both),
)

@Composable
private fun Glyph(p: Piece, size: TextUnit) {
    val g = GLYPH.getValue(p.pieceType) + "︎" // force text style, never emoji
    val white = p.pieceSide == Side.WHITE
    val outline = with(LocalDensity.current) { 1.6.dp.toPx() }
    Box(Modifier.clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
        Text(g, fontSize = size, lineHeight = size, color = Color(0xFF151515), style = GLYPH_STYLE.copy(drawStyle = Stroke(outline * 2)))
        Text(g, fontSize = size, lineHeight = size, color = if (white) Color.White else Color(0xFF262421), style = GLYPH_STYLE)
    }
}
