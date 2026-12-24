export default function Credits() {
  const L = ({ to, children }: { to: string; children: string }) => <a className="link" href={to} target="_blank" rel="noreferrer">{children}</a>
  return (
    <article className="prose">
      <h1>Credits and licences</h1>
      <p>BroGPT Chess is its own thing: the café, the regulars, the pieces, the mugs, the icons and the sounds were all made for this site. It isn’t connected to any other chess site.</p>
      <h2>Built on other people’s open work</h2>
      <p><b>Stockfish 19</b> does the thinking for the regulars and the analysis. It runs in your browser, unmodified, as a separate program under the GNU GPL version 3: <L to="/engine/LICENSE.txt">licence</L>, <L to="https://github.com/nmrugg/stockfish.js/tree/v19.0.2">source of this browser build</L>, <L to="https://github.com/official-stockfish/Stockfish">Stockfish itself</L>.</p>
      <p><b>chess.js</b> by Jeff Hlywa knows the rules (<L to="https://github.com/jhlywa/chess.js">BSD 2-Clause</L>).</p>
      <p>The <b>puzzles</b> and <b>opening names</b> come from the <L to="https://database.lichess.org">Lichess open database</L> and <L to="https://github.com/lichess-org/chess-openings">chess-openings</L>, both released into the public domain (CC0). Thank you.</p>
      <p><b>React</b> and <b>qrcode-generator</b> are MIT licensed. The typefaces are <b>Caprasimo</b> and <b>Figtree</b>, under the SIL Open Font License.</p>
      <h2>Your data</h2>
      <p>There are no accounts. Your name, stats and games stay in your browser. A table with a friend, including its chat, is stored on the server so you can both come back to it, and is deleted 30 days after anyone last used it.</p>
    </article>
  )
}
