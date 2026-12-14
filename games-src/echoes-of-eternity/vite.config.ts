import { defineConfig, type Plugin } from 'vite';

// `vite build --mode crazygames` makes the CrazyGames package: SDK v3 in the head, no web-app
// manifest or home-screen tags, and text selection off so long presses don't open menus.
const crazyGamesHtml = (): Plugin => ({
  name: 'crazygames-html',
  transformIndexHtml(html) {
    return html
      .replace(/<link rel="manifest"[^>]*>\n?/, '')
      .replace(/<meta name="apple-mobile-web-app[^>]*>\n?/g, '')
      .replace(/<meta name="mobile-web-app-capable"[^>]*>\n?/, '')
      .replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '')
      .replace(/<script>if \(matchMedia\('\(pointer: coarse\)'\)[^<]*<\/script>\n?/, '')
      .replace('<title>', '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n<title>')
      .replace('</style>', '  body { -webkit-user-select: none; -moz-user-select: none; -ms-user-select: none; user-select: none; -webkit-touch-callout: none; }\n</style>');
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'crazygames' ? [crazyGamesHtml()] : [],
  build: {
    outDir: mode === 'crazygames' ? 'dist-crazygames' : 'dist',
    assetsDir: 'assets', chunkSizeWarningLimit: 2000, target: 'es2020',
  },
}));
