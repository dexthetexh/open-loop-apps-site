# Packet Runner

Endless arcade subnetting trainer. Single file runtime at `public/play/packet-runner/index.html`, fonts self-hosted in `fonts/` (SIL OFL).

- Questions: subnet mask, CIDR, wildcard mask, network ID, broadcast, usable hosts. New types unlock by level (1 level per 8 correct).
- IPv6 (from level 3, 20% of packets; 25% from level 5): L3 address type (global unicast, link-local, unique local, multicast, loopback, unspecified) and expanding a short address; L4 adds the shortest form (RFC 5952) and the /64 network prefix; L5 adds /48 and /56 prefixes and subnet counts (for example /48 to /64). Generated global addresses come from the RIR blocks (2400, 2600, 2800, 2a00, 2c00), never documentation prefixes. `node tools/test-packet-runner.mjs` checks every packet type against Node's own IPv6 parser.
- Timer: 12 s, drops 1 s per level in levels 1-2, 0.75 s in levels 3-4, 0.65 s from level 5; floor 4 s. Easier start: x1.15 in levels 1-2, x1.10 in level 3, x1.05 in level 4, unchanged from level 5 (13.8, 12.65, 11.28, 9.98, then 8.85 s). IPv6 packets get x1.25 on top.
- Scoring and levels are unchanged, so the server's run checks (`functions/api/arcade/scores.js`) still apply as they are.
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
