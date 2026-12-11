# Global leaderboards

One Pages Function (`functions/api/arcade/scores.js`) and one D1 table (`arcade_scores`) serve every web game. Each game has a board id (`mode`).

| Game | Board id | Metric | Server max |
| --- | --- | --- | --- |
| Packet Runner | `endless` | score (strict run checks) | perfect-run cap |
| Packet Runner, today's run | `packet-runner-daily` | score (daily run checks) | perfect-run cap at final level |
| Loop Wing (was Flappy Bird) | `flappy-bird` | score | 10,000 |
| Pixel Diner | `pixel-diner` | score | 10,000,000 |
| EchoKeys | `echokeys` | score | 10,000,000 |
| EchoKeys ScaleTrainer | `echokeys-scaletrainer` | score | 10,000,000 |
| Tap Escape Speedrun | `tap-escape-speedrun` | sectors cleared | 100,000 |
| ReelLoop | `reelloop` | heaviest catch, hundredths of a lb | 100,000 |

## Periods

`GET /api/arcade/scores?mode=<id>&period=all|week|day`

- `all` (default): top 10 runs ever, as before.
- `week`: since Monday 00:00 UTC; each alias once, with its best score. Response adds `since` and `resets` (ms).
- `day`: since 00:00 UTC, same shape. `packet-runner-daily` is always `day`.

No schema change: periods filter on `created_at`.

## Packet Runner: today's run

- Every packet's questions and answer order come from a seed of the UTC date and the packet's index, so everyone gets the same packets in the same order.
- The level steps up every 8 packets served (not every 8 correct), so a miss doesn't change which packets come next.
- Only the first completed daily run in a browser can be posted; replays are practice. The server takes one post per alias per day and rejects runs from a previous day. The client sends `q` (packets served) and `day`; checks: `q >= n + 3`, `l = 1 + floor((q - 1) / 8)`, score at most a perfect combo at the final level.
- `/play/packet-runner/?daily=1` opens with today's run first (linked from the home page board).

## How it fits together

- **Runtimes** load `/arcade/board.js` and call `OLBoard.offer({ game, score })` at the end of a run, next to their `OLAds.gameBreak` call. The sheet only opens when the score beats the best this browser was already offered for that game, and only if the API answers. Posting is optional. Packet Runner keeps its own built-in board UI.
- **Landing pages** (`/games/<slug>/`) show the top 10 from `lib/games.json` → `leaderboard` (`mode`, `label`, optional `format: "lb100"`, optional `daily` board id), via `components/Leaderboard.js`, with This week / All time tabs (plus Today's run when `daily` is set). Hidden if the API is unreachable.
- **Home page** shows Packet Runner's Today's run and This week (top 5 each) via `components/HomeBoard.js`.
- **In-game sheet** (`board.js`) has This week / All time tabs.
- **D1 binding** `DB`: production `openloopapps-arcade`, preview `openloopapps-arcade-preview` (Pages project settings). Schema: `migrations/0001_arcade_scores.sql`.

## Adding a game

1. Add the board id and `max` to `BOARDS` in `functions/api/arcade/scores.js`.
2. Add it to `BOARDS` in `public/arcade/board.js` (label, optional `fmt`).
3. Add `"leaderboard"` to the game in `lib/games.json`.
4. In the runtime: `<script src="/arcade/board.js" defer></script>` and an `OLBoard.offer` call at run end.

## Moderation

```bash
npx wrangler d1 execute openloopapps-arcade --remote --command "SELECT id, mode, alias, score, datetime(created_at/1000,'unixepoch') FROM arcade_scores ORDER BY created_at DESC LIMIT 50"
npx wrangler d1 execute openloopapps-arcade --remote --command "DELETE FROM arcade_scores WHERE id = <id>"
```

Scores are computed in the browser, so the checks deter casual cheating rather than prevent it.
