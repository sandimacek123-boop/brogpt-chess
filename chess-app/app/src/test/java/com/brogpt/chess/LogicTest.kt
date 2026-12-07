package com.brogpt.chess

import com.github.bhlangonijr.chesslib.Board
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class LogicTest {
    private fun board(fen: String) = Board().apply { loadFromFen(fen) }

    @Test
    fun openingLinesAreLegal() {
        for (o in OPENINGS) {
            val b = Board()
            o.line.forEachIndexed { i, (m, _) ->
                val mv = b.find(m)
                assertNotNull("${o.name}: ply $i ($m) is illegal", mv)
                b.doMove(mv)
            }
        }
    }

    @Test
    fun lessonSolutionsAreLegalAndActuallyGood() {
        for (l in LESSONS) for (st in l.steps) {
            val fen = st.fen ?: continue
            val b = board(fen)
            val tokens = st.moves.split(' ').filter(String::isNotBlank)
            assertTrue("${l.title}: board step without a solution", tokens.isNotEmpty())
            tokens[0].split('|').forEach { assertNotNull("${l.title}: $it illegal", b.find(it)) }
            val first = b.find(tokens[0].split('|')[0])!!
            val best = think(b.copy(), 4, 10_000)
            val after = b.copy().apply { doMove(first) }
            val mine = if (after.isMated) MATE else -think(after, 3, 10_000).score
            assertTrue("${l.title}: ${tokens[0]} scores $mine but engine best ${best.move} scores ${best.score}", mine >= best.score - 100)
            tokens.forEach { t ->
                val mv = b.find(t.split('|')[0])
                assertNotNull("${l.title}: $t illegal in line", mv)
                b.doMove(mv)
            }
        }
    }

    @Test
    fun puzzlesAreLegal() {
        val rows = File("src/main/assets/puzzles.csv").readLines().filter(String::isNotBlank)
        assertTrue(rows.size > 300)
        var lastRating = 0
        for (row in rows) {
            val (rating, fen, moves) = row.split(',')
            assertTrue("puzzles must be sorted easiest first", rating.toInt() >= lastRating)
            lastRating = rating.toInt()
            val b = board(fen)
            for (m in moves.split(' ')) b.doMove(assertNotNullAndGet(b.find(m), "$fen: $m illegal"))
        }
    }

    private fun <T> assertNotNullAndGet(v: T?, msg: String): T { assertNotNull(msg, v); return v!! }

    @Test
    fun engineFindsMateAndFreeQueen() {
        assertEquals("a1a8", uci(think(board("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"), 3, 5000).move!!))
        assertEquals("f3h4", uci(think(board("rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"), 3, 5000).move!!))
    }

    @Test
    fun noisyBotStillPlaysLegalMoves() {
        val b = Board()
        repeat(20) {
            val m = think(b.copy(), 1, 1000, noise = 250).move ?: return
            assertTrue(m in b.legalMoves())
            b.doMove(m)
        }
    }

    @Test
    fun coachFlagsHangingQueenButNotAGoodMove() {
        val b = board("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2")
        val bad = review(b, b.find("Qg4")!!)
        assertTrue("loss ${bad.loss}", bad.loss >= 150)
        assertTrue(bad.text, "queen" in bad.text)
        assertTrue(review(b, b.find("exd5")!!).loss < 150)
    }

    @Test
    fun threatsNamesTheAttackedPiece() {
        // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 — black's knight now hits e4
        val b = board("r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3")
        val m = b.find("Nf6")!!
        b.doMove(m)
        assertTrue(threats(b, m), "pawn on e4" in threats(b, m))
    }

    @Test
    fun themesArePrettified() {
        assertEquals("mate in 2, back rank mate", prettyThemes("mateIn2 backRankMate middlegame short"))
    }
}
