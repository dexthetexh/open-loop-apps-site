# Packet Runner

Endless arcade subnetting trainer. Single file runtime at `public/play/packet-runner/index.html`, fonts self-hosted in `fonts/` (SIL OFL).

- Questions: subnet mask, CIDR, wildcard mask, network ID, broadcast, usable hosts. New types unlock by level (1 level per 8 correct).
- Timer: 12 s, drops 1 s per level in levels 1-2, 0.75 s in levels 3-4, 0.65 s from level 5; floor 4 s.
- Timeout drops the combo only. Wrong answer costs 1 TTL and shows a ghost on the chosen answer. 15-combo refills 1 TTL (max 3).
- Scores: local storage only on this site. A global board is opt-in: set `<html data-api="/api/arcade/scores">` and provide that endpoint (needs a Pages Function + D1, and a privacy page update).
- Ads: `OLAds.gameBreak("game_over")` at game over.

## Global leaderboard (enabled)

All web games share this endpoint; see `docs/leaderboards.md`.

- Endpoint: `functions/api/arcade/scores.js` (Pages Function), `GET ?mode=endless` top 10, `POST` a score.
- D1 binding `DB`: production `openloopapps-arcade`, preview `openloopapps-arcade-preview` (set on the Pages project).
- Schema: `migrations/0001_arcade_scores.sql` (already applied to both databases).
- Server checks: alias format and blocklist, level matches correct count, score at or below a perfect run, at least 250 ms per correct answer, 5 posts per minute per daily IP hash. Client-scored, so this deters rather than prevents cheating.
- Remove an entry: `npx wrangler d1 execute openloopapps-arcade --remote --command "DELETE FROM arcade_scores WHERE id = <id>"`
