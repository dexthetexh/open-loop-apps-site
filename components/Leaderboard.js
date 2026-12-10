import { useEffect, useState } from "react";

const fmt = (v, format) =>
  format === "lb100" ? `${(v / 100).toFixed(2)} lb` : Number(v).toLocaleString("en-US");

// Global top 10 for a game, read from the Pages Function. Renders nothing if the API is unreachable.
export default function Leaderboard({ board }) {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    if (!board) return undefined;
    let live = true;
    fetch(`/api/arcade/scores?mode=${encodeURIComponent(board.mode)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j && Array.isArray(j.scores)) setRows(j.scores); })
      .catch(() => {});
    return () => { live = false; };
  }, [board]);

  if (!board || !rows) return null;
  return (
    <section className="panel board" aria-label="Leaderboard">
      <h2 className="h2">Leaderboard</h2>
      <p className="muted">Top 10 · {board.label}. Beat your best in the game to post an alias.</p>
      {rows.length ? (
        <ol className="boardList">
          {rows.map((r, i) => (
            <li key={`${r.a}-${r.d}`}>
              <span>{i + 1}.</span>
              <span>{r.a}</span>
              <b>{fmt(r.s, board.format)}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p>No scores yet. Be the first.</p>
      )}
    </section>
  );
}
