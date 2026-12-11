// Single source of truth for the catalog. Data lives in games.json so build
// scripts (sitemap) can read it without a bundler.
import GAMES from "./games.json";

export const ALL_GAMES = GAMES;
export const WEB_GAMES = GAMES.filter((g) => g.platforms.web);

/** The game the home page leads with: the one marked "featured", else the first web game. */
export const FEATURED_GAME = WEB_GAMES.find((g) => g.featured) || WEB_GAMES[0];

/** Networking games (category "network"), playable ones first. */
export const NETWORK_GAMES = GAMES.filter((g) => g.category === "network").sort(
  (a, b) => Number(Boolean(b.platforms.web)) - Number(Boolean(a.platforms.web))
);

export const NETREADY_STUDY_URL = "https://netready.tools/study/";

export function getGameBySlug(slug) {
  return GAMES.find((g) => g.slug === slug) || null;
}

export function playPath(slug) {
  return `/play/${slug}/`;
}

/** Neighbours within the same list, wrapping around. */
export function getPrevNext(slug, list = ALL_GAMES) {
  const idx = list.findIndex((g) => g.slug === slug);
  if (idx < 0 || list.length < 2) return { prev: null, next: null };
  const len = list.length;
  return { prev: list[(idx - 1 + len) % len], next: list[(idx + 1) % len] };
}
