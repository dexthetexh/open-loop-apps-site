import Link from "next/link";
import { getGameBySlug, playPath } from "../lib/games";
import { BoardList, resetsIn, useBoard } from "./Leaderboard";

// Home page: Packet Runner's daily run and weekly board, top 5 each. Hidden if the API is unreachable.
export default function HomeBoard({ slug = "packet-runner" }) {
  const game = getGameBySlug(slug);
  const board = game && game.leaderboard;
  const day = useBoard(board, "day");
  const week = useBoard(board, "week");
  if (!board || (!day && !week)) return null;

  return (
    <section className="homeBoard" aria-labelledby="home-board">
      <div className="boardHead">
        <h2 id="home-board" className="h2">{game.title} leaderboard</h2>
        <div className="heroActions">
          <a className="btn btnPrimary" href={`${playPath(slug)}?daily=1`}>Play today&apos;s run</a>
          <Link className="btn btnGhost" href={`/games/${slug}`}>Full leaderboard</Link>
        </div>
      </div>
      <div className="homeBoardCols">
        {day ? (
          <div className="panel">
            <h3>Today&apos;s run</h3>
            <p className="muted">Same packets for everyone · new run in {resetsIn(day.resets)}</p>
            <BoardList rows={day.scores} limit={5} />
          </div>
        ) : null}
        {week ? (
          <div className="panel">
            <h3>This week</h3>
            <p className="muted">Endless runs · resets in {resetsIn(week.resets)}</p>
            <BoardList rows={week.scores} limit={5} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
