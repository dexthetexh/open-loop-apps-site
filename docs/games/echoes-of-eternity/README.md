# Echoes of Eternity

Melancholy, solo, 2D isometric action RPG. Concept doc: "Echoes of Eternity: neverending RPG concept".
Runtime: `public/play/echoes-of-eternity/` (built). Source: `games-src/echoes-of-eternity/` (Phaser 3 + TypeScript + Vite).

## Build

```bash
cd games-src/echoes-of-eternity
npm install
npm run dev          # local play at the printed URL (cloud sync needs the site's /api, so it reports offline)
npm run build:site   # type-check, build, and replace public/play/echoes-of-eternity/
```

Asset paths are relative (`base: './'`), so the build runs from any folder.

## What is in this release (v0.5 MVP)

- **The Hollow Archive** (persistent sanctuary): map table (choose a destination), hearth (cook meals, spend skill points, choose and talk with companions), shelves (memories, Echoes, state of the Reach), sync stone (cloud save code). Shelf lanterns light as progress grows.
- **The Sundered Reach** (one expedition region, three biomes: Ashen Fields, Drowned Belfry, Ossuary Stair). Four rooms a run: waves, an Echo vignette in room two, path choices between rooms, a guardian at the end (Mourner, Bellkeeper, Last Warden).
- **Combat**: real-time light/heavy strikes, dodge with perfect-dodge slow, pulse, break meters, Focus Cut (draw a path through enemies), duo techniques with a companion, three stances. The command wheel (Tab / LB / Wheel button) slows time to 15% to pick stances and abilities.
- **Companions**: Maren and Ivo at the start, Sela later. Trust grows with runs and choices; arcs end, and some companions leave.
- **World consequences**: each biome heals (thriving) or falls (lost) with victories and deaths; thriving biomes yield more ingredients, lost biomes are harder.
- **Save**: automatic local save (`localStorage`, with a backup copy). Optional cloud sync by a 12-character code.
- Desktop (keyboard and mouse), touch, and gamepad. No ads inside the game.

## Cloud save API

`functions/api/echoes/save.js`, D1 binding `DB`, table from `migrations/0002_echoes_saves.sql`.

| Call | Body / query | Answer |
| --- | --- | --- |
| `POST /api/echoes/save` | `{save, progress, device}` | `{code, rev}` (10 new codes per hour per IP hash) |
| `GET /api/echoes/save?code=` | | `{rev, progress, device, updated_at, data}` or 404 |
| `PUT /api/echoes/save` | `{code, baseRev, save, progress, device, force}` | `{ok, rev, note}`, or 409 with `server` (the game asks which copy to keep) |

A push is accepted when it builds on the latest revision, or comes from the same device with at least as much progress. Every overwrite keeps the replaced copy in `backup`. Saves are capped at 64 KB. No account, email, or raw IP is stored.

### Apply the table

Preview database first, production only when publishing:

```bash
npx wrangler d1 execute openloopapps-arcade-preview --remote --file migrations/0002_echoes_saves.sql
npx wrangler d1 execute openloopapps-arcade --remote --file migrations/0002_echoes_saves.sql
```

## Next

Mobile wrappers (Capacitor) reuse the same build and sync API. Story chapters and the one-time unlock come later, per the concept doc.
