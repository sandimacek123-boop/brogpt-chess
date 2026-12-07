package com.brogpt.chess

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Clicks through every tab like a user would, and saves screenshots to build/shots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w400dp-h880dp-xxhdpi")
class UiTest {
    @get:Rule
    val rule = createAndroidComposeRule<MainActivity>()

    private fun shot(name: String) {
        val dir = File("build/shots").apply { mkdirs() }
        rule.waitForIdle()
        // draw the window ourselves: captureToImage's forced redraw times out under Robolectric
        val v = rule.activity.window.decorView
        val bmp = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(bmp))
        File(dir, "$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun waitFor(text: String, ms: Long = 20_000) =
        rule.waitUntil(ms) { rule.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty() }

    private fun move(from: String, to: String) {
        rule.onNodeWithContentDescription(from, substring = true).performClick()
        rule.onNodeWithContentDescription(to, substring = true).performClick()
    }

    @Test
    fun clickThroughEveryTab() {
        shot("1-learn")
        rule.onNodeWithText("Think first: CCT", substring = true).performClick()
        repeat(2) { rule.onNodeWithText("next →").performClick() }
        move("d4 white pawn", "e5 black knight")
        waitFor("solved first try")
        shot("2-lesson")

        rule.onNodeWithText("Play").performClick()
        move("e2 white pawn", "e4 empty")
        waitFor("bot played")
        shot("3-play")

        rule.onNodeWithText("Openings").performClick()
        shot("4-openings")
        rule.onNodeWithText("Italian Game").performClick()
        move("e2 white pawn", "e4 empty")
        waitFor("black claims the center")
        shot("5-opening-line")

        rule.onNodeWithText("Puzzles").performClick()
        waitFor("find the best move")
        rule.mainClock.advanceTimeBy(1000)
        shot("6-puzzle")
    }
}
