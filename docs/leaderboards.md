# Global leaderboards

One Pages Function (`functions/api/arcade/scores.js`) and one D1 table (`arcade_scores`) serve every web game. Each game has a board id (`mode`).

| Game | Board id | Metric | Server max |
| --- | --- | --- | --- |
| Packet Runner | `endless` | score (strict run checks) | perfect-run cap |
| Loop Wing (was Flappy Bird) | `flappy-bird` | score | 10,000 |
| Pixel Diner | `pixel-diner` | score | 10,000,000 |
| EchoKeys | `echokeys` | score | 10,000,000 |
| EchoKeys ScaleTrainer | `echokeys-scaletrainer` | score | 10,000,000 |
| Tap Escape Speedrun | `tap-escape-speedrun` | sectors cleared | 100,000 |
| ReelLoop | `reelloop` | heaviest catch, hundredths of a lb | 100,000 |

## How it fits together

- **Runtimes** load `/arcade/board.js` and call `OLBoard.offer({ game, score })` at the end of a run, next to their `OLAds.gameBreak` call. The sheet only opens when the score beats the best this browser was already offered for that game, and only if the API answers. Posting is optional. Packet Runner keeps its own built-in board UI.
- **Landing pages** (`/games/<slug>/`) show the top 10 from `lib/games.json` → `leaderboard` (`mode`, `label`, optional `format: "lb100"`), via `components/Leaderboard.js`. Hidden if the API is unreachable.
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
