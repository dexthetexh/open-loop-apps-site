# Score sharing and share images

## Share my score

- `public/arcade/share.js` exposes `OLShare.share({ game, score, label })`. It opens the device's share menu (Web Share API) and falls back to copying the text and link. The link is the game's landing page, `/games/<slug>/`, so the preview card shows that game's share image.
- Game names come from `/arcade/catalog.json`, which `scripts/postbuild.mjs` writes from `lib/games.json`, keyed by slug and by leaderboard id (a renamed game keeps its old board id, and shares still link to its new page). Renaming a game in `lib/games.json` renames it in shared text too; nothing in the runtimes needs editing.
- Six games get the button inside the new-best sheet from `public/arcade/board.js` (which loads `share.js` itself). If the leaderboard API doesn't answer, a new best still opens the sheet with sharing only.
- Packet Runner keeps its own UI: a **Share my score** button appears on the game-over screen after a new best on that device (`olshare_best_packet-runner` in localStorage).
- The game iframe (`components/GameEmbed.js`) allows `web-share` and `clipboard-write`.
- Nothing is sent anywhere unless the player picks a share target.

## Share images

- One 1200x630 PNG per game in `public/og/<slug>.png`, used as `og:image` / `twitter:image` on `/games/<slug>/`. Other pages keep `public/og.png`.
- After adding or renaming a game, or changing its tagline, genre or accent, run `python3 tools/make_og_images.py` and commit the PNGs. It needs Pillow and DejaVu Sans (the font in `og.png`).
