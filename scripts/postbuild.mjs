// Writes out/sitemap.xml from the catalog after `next build`.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SITE = "https://openloopapps.com";
const games = JSON.parse(readFileSync(new URL("../lib/games.json", import.meta.url), "utf8"));
const today = new Date().toISOString().slice(0, 10);

const urls = [
  ["/", "1.0"],
  ["/games/", "0.9"],
  ...games.map((g) => [`/games/${g.slug}/`, "0.8"]),
  ...games.filter((g) => g.platforms.web).map((g) => [`/play/${g.slug}/`, "0.6"]),
  ["/about/", "0.5"],
  ["/privacy/", "0.3"],
  ["/contact/", "0.3"],
];

const xml =
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(([p, pr]) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod><priority>${pr}</priority></url>`).join("\n") +
  `\n</urlset>\n`;

writeFileSync("out/sitemap.xml", xml);
console.log(`sitemap.xml: ${urls.length} urls`);

// Game names for the share button in the game runtimes (/arcade/share.js), so renames happen in one place.
// Keyed by slug and by leaderboard id, since a renamed game keeps its old board id (e.g. "flappy-bird").
const catalog = {};
for (const g of games) {
  const info = { slug: g.slug, title: g.title, ...(g.leaderboard ? { label: g.leaderboard.label } : {}) };
  if (g.leaderboard && !catalog[g.leaderboard.mode]) catalog[g.leaderboard.mode] = info;
  catalog[g.slug] = info;
}
mkdirSync("out/arcade", { recursive: true });
writeFileSync("out/arcade/catalog.json", JSON.stringify(catalog) + "\n");
console.log(`arcade/catalog.json: ${games.length} games`);

// Runtime ad config for the game pages (they are plain HTML, outside Next).
const env = process.env;
const adsConfig = {
  enabled: env.NEXT_PUBLIC_ADS_ENABLED === "true",
  client: env.NEXT_PUBLIC_ADSENSE_CLIENT || "",
  testMode: env.NEXT_PUBLIC_ADS_TEST_MODE === "true",
  games: {
    enabled: env.NEXT_PUBLIC_ADS_GAMES_ENABLED === "true",
    frequencyHint: env.NEXT_PUBLIC_ADS_GAMES_FREQUENCY || "60s",
  },
};
mkdirSync("out/ads", { recursive: true });
writeFileSync("out/ads/config.json", JSON.stringify(adsConfig, null, 2) + "\n");
console.log(`ads/config.json: ads ${adsConfig.enabled ? "on" : "off"}, in-game ${adsConfig.games.enabled ? "on" : "off"}`);
