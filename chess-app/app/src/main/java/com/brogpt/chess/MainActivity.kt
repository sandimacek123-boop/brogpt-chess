package com.brogpt.chess

import android.content.Context
import android.content.SharedPreferences
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.github.bhlangonijr.chesslib.Side
import com.github.bhlangonijr.chesslib.move.Move
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Color(0xFF8BD17C), onPrimary = Color(0xFF0E2A0A), secondaryContainer = Color(0xFF2F4A2B))) {
                App()
            }
        }
    }
}

private val TABS = listOf("📚" to "Learn", "⚔️" to "Play", "📖" to "Openings", "🧩" to "Puzzles")

@Composable
fun App() {
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences("progress", Context.MODE_PRIVATE) }
    // hoisted here so switching tabs doesn't wipe your game
    val learn = remember { LearnState(scope, prefs) }
    val play = remember { PlayState(scope) }
    val openings = remember { OpeningState(scope) }
    val puzzles = remember { PuzzleState(ctx, scope, prefs) }
    var tab by rememberSaveable { mutableIntStateOf(0) }
    Scaffold(bottomBar = {
        NavigationBar {
            TABS.forEachIndexed { i, (icon, name) ->
                NavigationBarItem(selected = tab == i, onClick = { tab = i }, icon = { Text(icon, fontSize = 20.sp) }, label = { Text(name) })
            }
        }
    }) { pad ->
        Box(Modifier.padding(pad).fillMaxSize()) {
            when (tab) {
                0 -> LearnScreen(learn)
                1 -> PlayScreen(play)
                2 -> OpeningsScreen(openings)
                else -> PuzzlesScreen(puzzles)
            }
        }
    }
}

@Composable
private fun Page(content: @Composable ColumnScope.() -> Unit) = Column(
    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
    content = content,
)

@Composable
private fun Title(text: String) = Text(text, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)

@Composable
private fun Note(text: String) {
    if (text.isNotEmpty()) Card(Modifier.fillMaxWidth()) { Text(text, Modifier.padding(12.dp)) }
}

@Composable
private fun Item(title: String, sub: String, onClick: () -> Unit) {
    Card(Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Column(Modifier.padding(14.dp)) {
            Text(title, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
            Text(sub, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun BackRow(label: String, title: String, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    Row(verticalAlignment = Alignment.CenterVertically) {
        TextButton(onClick = onBack) { Text("← $label") }
        Text(title, fontWeight = FontWeight.Bold, fontSize = 18.sp)
    }
}

// ---------- Play ----------

enum class Level(val label: String, val depth: Int, val noise: Int, val ms: Long) {
    NOOB("Noob", 1, 250, 400), CASUAL("Casual", 2, 80, 800), CLUB("Club", 3, 0, 1500), BEAST("Beast", 6, 0, 3000)
}

private const val CCT = "your move. before you tap: checks? captures? threats? 🧠"

class PlayState(private val scope: CoroutineScope) {
    val chess = ChessState()
    var level by mutableStateOf(Level.CASUAL)
    var coach by mutableStateOf(true)
    var you by mutableStateOf(Side.WHITE)
        private set
    var busy by mutableStateOf(false)
        private set
    var message by mutableStateOf(CCT)
        private set
    var warning by mutableStateOf<String?>(null)
        private set
    private var job: Job? = null

    fun over() = gameOver(chess.board, you)

    fun newGame(side: Side) {
        job?.cancel(); busy = false; warning = null
        you = side
        chess.load(START_FEN)
        message = CCT
        if (side == Side.BLACK) botMove()
    }

    fun userMove(m: Move) {
        val before = chess.board.copy()
        chess.play(m)
        if (over() != null) return
        if (!coach) return botMove()
        busy = true
        message = "coach is checking your move…"
        job = scope.launch {
            val r = withContext(Dispatchers.Default) { review(before, m) }
            busy = false
            if (r.loss >= 150) { warning = r.text; message = "" } else botMove()
        }
    }

    fun takeBack() {
        warning = null
        chess.undo()
        message = "ok — what were they threatening? find something better 🧠"
    }

    fun playAnyway() {
        warning = null
        botMove()
    }

    /** Back to your previous turn (takes back the bot's reply and your move). */
    fun undo() {
        job?.cancel(); busy = false; warning = null
        do chess.undo() while (chess.board.sideToMove != you && chess.board.backup.isNotEmpty())
        message = CCT
        if (chess.board.sideToMove != you) botMove()
    }

    fun hint() {
        val b = chess.board.copy()
        busy = true
        job = scope.launch {
            val r = withContext(Dispatchers.Default) { think(b, 4, 1500) }
            busy = false
            r.move?.let { chess.hints = setOf(it.from, it.to) }
        }
    }

    private fun botMove() {
        val b = chess.board.copy()
        busy = true
        message = "bot is thinking…"
        job = scope.launch {
            val started = System.currentTimeMillis()
            val r = withContext(Dispatchers.Default) { think(b, level.depth, level.ms, level.noise) }
            delay(350 - (System.currentTimeMillis() - started)) // instant replies feel janky
            busy = false
            val m = r.move ?: return@launch
            val s = san(chess.board, m)
            chess.play(m)
            message = over() ?: if (coach) "bot played $s — ${threats(chess.board, m)}" else "bot played $s. your move."
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PlayScreen(s: PlayState) = Page {
    s.chess.tick // redraw when the board changes
    val over = s.over()
    val yourTurn = s.chess.board.sideToMove == s.you
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Level.entries.forEach { FilterChip(selected = s.level == it, onClick = { s.level = it }, label = { Text(it.label) }) }
    }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Switch(checked = s.coach, onCheckedChange = { s.coach = it })
        Text("  think coach: stops you before you blunder", fontSize = 14.sp)
    }
    ChessBoard(s.chess, flipped = s.you == Side.BLACK, enabled = !s.busy && s.warning == null && over == null && yourTurn, onMove = s::userMove)
    s.warning?.let { w ->
        Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF4A2A1A))) {
            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(w)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = s::takeBack) { Text("take back") }
                    OutlinedButton(onClick = s::playAnyway) { Text("play it anyway") }
                }
            }
        }
    } ?: Note(over ?: s.message)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = s::undo, enabled = s.chess.sans.isNotEmpty()) { Text("undo") }
        OutlinedButton(onClick = s::hint, enabled = !s.busy && yourTurn && over == null && s.warning == null) { Text("hint") }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(onClick = { s.newGame(Side.WHITE) }) { Text("new game as white") }
        Button(onClick = { s.newGame(Side.BLACK) }) { Text("as black") }
    }
    if (s.chess.sans.isNotEmpty()) Text(
        s.chess.sans.chunked(2).mapIndexed { i, p -> "${i + 1}. ${p.joinToString(" ")}" }.joinToString("   "),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

// ---------- Learn ----------

class LearnState(scope: CoroutineScope, private val prefs: SharedPreferences) {
    var lesson by mutableStateOf<Lesson?>(null)
        private set
    var step by mutableIntStateOf(0)
        private set
    var done by mutableStateOf(prefs.getStringSet("lessons", null).orEmpty())
        private set
    val drill = Drill(scope)

    fun open(l: Lesson?) {
        lesson = l
        if (l != null) go(0)
    }

    fun go(i: Int) {
        val st = lesson?.steps?.getOrNull(i) ?: return
        step = i
        st.fen?.let { drill.load(it, st.moves.split(' ').filter(String::isNotBlank), opponentFirst = false) }
    }

    fun finish() {
        val l = lesson ?: return
        done = done + l.title
        prefs.edit().putStringSet("lessons", done).apply()
        lesson = null
    }
}

@Composable
fun LearnScreen(s: LearnState) = Page {
    val l = s.lesson
    if (l == null) {
        Title("learn ♟️")
        Text("short lessons with real positions. you solve, not just read.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        LESSONS.forEach { Item("${it.emoji}  ${it.title}" + if (it.title in s.done) "  ✅" else "", it.blurb) { s.open(it) } }
        return@Page
    }
    val st = l.steps[s.step]
    val d = s.drill
    BackRow("lessons", l.title) { s.open(null) }
    LinearProgressIndicator(progress = { (s.step + 1f) / l.steps.size }, modifier = Modifier.fillMaxWidth())
    Text(st.text, fontSize = 16.sp)
    if (st.fen != null) {
        d.chess.tick
        ChessBoard(d.chess, flipped = d.you == Side.BLACK, enabled = !d.busy && !d.done && d.chess.board.sideToMove == d.you, onMove = d::userMove)
        Note(d.feedback)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = d::hint, enabled = !d.done) { Text("hint") }
            OutlinedButton(onClick = d::showMe, enabled = !d.done && !d.busy) { Text("show me") }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = { s.go(s.step - 1) }, enabled = s.step > 0) { Text("back") }
        val last = s.step == l.steps.lastIndex
        Button(onClick = { if (last) s.finish() else s.go(s.step + 1) }, enabled = st.fen == null || d.done) {
            Text(if (last) "finish ✅" else "next →")
        }
    }
}

// ---------- Openings ----------

private fun sideOf(ply: Int) = if (ply % 2 == 0) Side.WHITE else Side.BLACK

class OpeningState(private val scope: CoroutineScope) {
    var opening by mutableStateOf<Opening?>(null)
        private set
    var log by mutableStateOf(listOf<String>())
        private set
    var finished by mutableStateOf(false)
        private set
    val chess = ChessState()
    private var ply = 0
    private var job: Job? = null

    fun open(o: Opening?) {
        job?.cancel()
        opening = o ?: return
        chess.load(START_FEN)
        ply = 0; finished = false
        log = listOf(o.intro)
        botTurn()
    }

    private fun say(s: String) { log = (log + s).takeLast(3) }

    private fun botTurn() {
        val o = opening ?: return
        job = scope.launch {
            while (ply < o.line.size && sideOf(ply) != o.side) {
                delay(600)
                val (m, note) = o.line[ply]
                chess.board.find(m)?.let(chess::play)
                say("${chess.sans.last()} — $note")
                ply++
            }
            if (ply >= o.line.size) {
                finished = true
                say("line complete ✅ restart and drill it until it's automatic")
            }
        }
    }

    fun userMove(m: Move) {
        val (want, note) = opening?.line?.getOrNull(ply) ?: return
        if (chess.board.find(want) != m) {
            say("❌ ${san(chess.board, m)} isn't the book move. what does this opening want here? (hint shows it)")
            chess.selected = null
            return
        }
        chess.play(m)
        say("✅ ${chess.sans.last()} — $note")
        ply++
        botTurn()
    }

    fun hint() {
        val m = opening?.line?.getOrNull(ply)?.let { chess.board.find(it.first) } ?: return
        chess.hints = setOf(m.from, m.to)
    }
}

@Composable
fun OpeningsScreen(s: OpeningState) = Page {
    val o = s.opening
    if (o == null) {
        Title("openings 📖")
        Text("you play your side, the app plays the other. every move comes with the WHY.", color = MaterialTheme.colorScheme.onSurfaceVariant)
        listOf(Side.WHITE, Side.BLACK).forEach { side ->
            Text("as ${side.name.lowercase()}", fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 6.dp))
            OPENINGS.filter { it.side == side }.forEach { Item(it.name, it.intro) { s.open(it) } }
        }
        return@Page
    }
    s.chess.tick
    BackRow("openings", o.name) { s.open(null) }
    ChessBoard(s.chess, flipped = o.side == Side.BLACK, enabled = !s.finished && s.chess.board.sideToMove == o.side, onMove = s::userMove)
    s.log.forEachIndexed { i, line ->
        Text(line, color = if (i == s.log.lastIndex) Color.Unspecified else MaterialTheme.colorScheme.onSurfaceVariant, fontSize = if (i == s.log.lastIndex) 16.sp else 14.sp)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = s::hint, enabled = !s.finished) { Text("hint") }
        Button(onClick = { s.open(o) }) { Text("restart") }
    }
}

// ---------- Puzzles ----------

data class Puzzle(val rating: Int, val fen: String, val moves: List<String>, val themes: String)

private val META_THEMES = setOf("short", "long", "veryLong", "oneMove", "master", "masterVsMaster", "superGM",
    "middlegame", "endgame", "opening", "advantage", "crushing", "equality")

fun prettyThemes(t: String) = t.split(' ').filter { it.isNotBlank() && it !in META_THEMES }
    .joinToString(", ") { it.replace(Regex("([a-z])([A-Z0-9])"), "$1 $2").lowercase() }

class PuzzleState(ctx: Context, scope: CoroutineScope, private val prefs: SharedPreferences) {
    // lichess puzzle db (CC0), easiest first: rating,fen,uci moves (first one is the opponent's),themes
    val all = ctx.assets.open("puzzles.csv").bufferedReader().readLines().filter(String::isNotBlank).map {
        val f = it.split(',')
        Puzzle(f[0].toInt(), f[1], f[2].split(' '), f[3])
    }
    var index by mutableIntStateOf(prefs.getInt("puzzle", 0).coerceIn(0, all.lastIndex))
        private set
    var solved by mutableIntStateOf(prefs.getInt("solved", 0))
        private set
    var showTheme by mutableStateOf(false)
        private set
    private var loaded = false
    val drill = Drill(scope) { clean ->
        if (clean) { solved++; prefs.edit().putInt("solved", solved).apply() }
    }
    val current get() = all[index]

    fun ensureLoaded() { if (!loaded) load() }

    private fun load() {
        loaded = true
        showTheme = false
        drill.load(current.fen, current.moves, opponentFirst = true)
    }

    fun next() {
        index = (index + 1) % all.size
        prefs.edit().putInt("puzzle", index).apply()
        load()
    }

    /** First tap names the pattern (free), second tap shows which piece moves. */
    fun hint() { if (!showTheme) showTheme = true else drill.hint() }
}

@Composable
fun PuzzlesScreen(s: PuzzleState) = Page {
    LaunchedEffect(Unit) { s.ensureLoaded() }
    val d = s.drill
    d.chess.tick
    Title("puzzles 🧩")
    Text("#${s.index + 1} of ${s.all.size} · rating ${s.current.rating} · solved first try: ${s.solved}", color = MaterialTheme.colorScheme.onSurfaceVariant)
    ChessBoard(d.chess, flipped = d.you == Side.BLACK, enabled = !d.busy && !d.done && d.chess.board.sideToMove == d.you, onMove = d::userMove)
    Note(d.feedback)
    if (s.showTheme || d.done) Text("pattern: ${prettyThemes(s.current.themes).ifEmpty { "just calculate 😤" }}")
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = s::hint, enabled = !d.done) { Text("hint") }
        OutlinedButton(onClick = d::showMe, enabled = !d.done && !d.busy) { Text("solution") }
        Button(onClick = s::next) { Text(if (d.done) "next →" else "skip") }
    }
}
