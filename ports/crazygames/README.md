# Packet Runner on CrazyGames

A separate build of Packet Runner for CrazyGames. Nothing here is served by openloopapps.com: the site only publishes `public/`, and this branch is not meant to be merged into `main`.

- `packet-runner/` is the upload: zip its contents (index.html at the top of the zip) and upload that zip in the CrazyGames Developer Portal. 7 files, about 110 KB.
- `covers/` holds the three required cover images (made by `tools/crazygames/make_covers.py`).
- `tools/crazygames/test-packet-runner-cg.mjs` checks the build against a stand-in SDK.

Built from `main` at f6c3a40 (the live game). The unmerged branch `feature/packet-runner-ipv6-easier-start` is not included.

## What changed from the site version

| Site version | CrazyGames build | Why (CrazyGames rule) |
|---|---|---|
| Open Loop Apps ads (`/ads/games.js`) at game over | Removed. One CrazyGames midgame ad between runs, through their SDK | Only ads requested through the CrazyGames SDK are allowed |
| Global leaderboard on openloopapps.com (alias posted to our API) | Removed. Scores saved with the CrazyGames Data module (synced to the player's CrazyGames account), localStorage if that module is off | No external services needed; no personal data leaves CrazyGames, so no privacy notice is needed |
| "Share my score" link to openloopapps.com | Removed | No links to other platforms or to a playable web version |
| Absolute paths (`/icon.svg`, `/arcade/share.js`) | None left | Relative paths only |
| No SDK | SDK v3: `init`, `gameplayStart` when a run starts, `gameplayStop` at game over | Full Launch needs the SDK and the gameplay start event |
| In-game Sound on/off only | Also follows the CrazyGames `muteAudio` setting, which wins over the in-game toggle | Full Launch must respect `muteAudio` |
| Text selectable | `user-select: none` on body (alias box still typeable) | Mobile requirement |
| iOS audio could stay suspended after a call | Resumes the AudioContext on the next tap | iOS audio guidance |

Ad behaviour: the midgame ad is requested at game over only, and only after at least 60 seconds of play since page load or the last ad (CrazyGames also limits midgame ads to one per 3 minutes). While an ad is pending, the game-over buttons are disabled; audio mutes only when the ad actually starts. If no ad comes (`adError`, adblock, Basic Launch), the game carries on at once. Ads are switched off by CrazyGames during Basic Launch anyway.

Already fine: original game and art, English, PEGI 12 safe, no fullscreen button, no login, no Escape key use, one tap to start ("Insert coin"), works with mouse, touch and keys 1 to 4.

## Listing text (for the submission form)

**Title:** Packet Runner

**Description:**
Packet Runner is an endless arcade quiz for anyone learning IP networking. Every packet asks one subnetting question: a subnet mask, CIDR prefix, wildcard mask, network ID, broadcast address or usable host count. Tap the right answer before the fuse burns down.

Quick answers build your combo and multiply your score. A wrong answer costs one TTL and a ghost marks the miss. Lose all three and the run ends, but every 15-answer combo refills one TTL. New question types unlock as you level up, and the fuse gets shorter each level.

Great practice for the CCNA, Network+ or a networking class, and a fast brain workout if you just like numbers.

**Controls:**
- Mouse or touch: tap one of the four answers
- Keyboard: 1, 2, 3 or 4 to answer, Enter to start

**Suggested category and tags:** Puzzle; quiz, math, educational, brain, arcade (pick the closest ones from CrazyGames' list).

**Submission settings:** mobile supported; portrait and landscape both work (single centred column); Progress Save on (uses the Data module); not multiplayer; no in-game purchases.

## Still needed before upload

- A preview video, 15 to 20 seconds, no sound, landscape 1080p 16:9 and portrait 2:3, first frame = the static cover, no cursor, no black bars, no "Play now" text. Record a real run in a browser (OBS or similar) and trim with HandBrake.
- The SDK script host was blocked in the environment where this was built, so the real SDK has not been run. The stand-in tests pass; check the game in the Developer Portal's preview after upload.
