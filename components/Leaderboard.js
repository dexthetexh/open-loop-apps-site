import { useEffect, useState } from "react";

const fmt = (v, format) =>
  format === "lb100" ? `${(v / 100).toFixed(2)} lb` : Number(v).toLocaleString("en-US");

export const PERIODS = { day: "Today's run", week: "This week", all: "All time" };

export function boardQuery(board, period) {
  if (period === "day") return `/api/arcade/scores?mode=${encodeURIComponent(board.daily)}`;
  return `/api/arcade/scores?mode=${encodeURIComponent(board.mode)}&period=${period}`;
}

export function resetsIn(ts) {
  const ms = Math.max(0, ts - Date.now());
  const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4), d = Math.floor(h / 24);
  return d ? `${d}d ${h % 24}h` : h ? `${h}h ${m}m` : `${m}m`;
}

// Reads one board period from the Pages Function. null while loading or if the API is unreachable.
export function useBoard(board, period) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!board || (period === "day" && !board.daily)) return undefined;
    let live = true;
    setData(null);
    fetch(boardQuery(board, period), { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j && Array.isArray(j.scores)) setData(j); })
      .catch(() => {});
    return () => { live = false; };
  }, [board, period]);
  return data;
}

export function BoardList({ rows, format, limit = 10 }) {
  if (!rows.length) return <p>No scores yet. Be the first.</p>;
  return (
    <ol className="boardList">
      {rows.slice(0, limit).map((r, i) => (
        <li key={`${r.a}-${r.d}`}>
          <span>{i + 1}.</span>
          <span>{r.a}</span>
          <b>{fmt(r.s, format)}</b>
        </li>
      ))}
    </ol>
  );
}

// Global top 10 for a game, with This week / All time tabs (and Today's run where the game has one).
// Renders nothing until the API answers once, and nothing at all if it is unreachable.
export default function Leaderboard({ board }) {
  const periods = board && board.daily ? ["day", "week", "all"] : ["week", "all"];
  const [period, setPeriod] = useState("week");
  const [seen, setSeen] = useState(false);
  const data = useBoard(board, period);
  useEffect(() => { if (data) setSeen(true); }, [data]);

  if (!board || !seen) return null;
  return (
    <section className="panel board" aria-label="Leaderboard">
      <div className="boardHead">
        <h2 className="h2">Leaderboard</h2>
        <div className="boardTabs" role="tablist" aria-label="Leaderboard period">
          {periods.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={p === period} onClick={() => setPeriod(p)}>
              {PERIODS[p]}
            </button>
          ))}
        </div>
      </div>
      <p className="muted">
        Top 10 · {period === "day" ? "same packets for everyone today, first run counts" : board.label}
        {data && data.resets ? ` · resets in ${resetsIn(data.resets)}` : ""}. Beat your best in the game to post an alias.
      </p>
      {data ? <BoardList rows={data.scores} format={board.format} /> : <p className="muted">Loading…</p>}
    </section>
  );
}
