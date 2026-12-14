// Where the game is running. The normal build (openloopapps.com) uses localStorage and the
// sync-code service. The CrazyGames build (vite --mode crazygames) uses the CrazyGames SDK v3:
// progress goes through its Data module, audio respects its mute setting, gameplay start/stop
// events are reported, and there is no sync code or call to any other site.
import { isTouch, setTouchOverride } from './input';

export const CG: boolean = import.meta.env.VITE_TARGET === 'crazygames';

let sdk: any = null;
let envName = CG ? 'none' : 'web';
let playing = false;
let muted = false;
const muteListeners: ((m: boolean) => void)[] = [];

const safe = (f: () => void) => { try { f(); } catch { /* the SDK must never stop the game */ } };

/** Call once before the game is created. Safe to call in any build. */
export async function initPlatform() {
  if (!CG) return;
  await connect();
  document.body.classList.toggle('touch', isTouch());
}

async function connect() {
  const S = (window as any).CrazyGames?.SDK;
  if (!S) return;
  try { await S.init(); } catch { return; }
  envName = String(S.environment);
  if (S.environment !== 'crazygames' && S.environment !== 'local') return;
  sdk = S;
  safe(() => sdk.game.loadingStart());
  safe(() => { muted = !!sdk.game.settings?.muteAudio; });
  safe(() => sdk.game.addSettingsChangeListener((st: any) => {
    muted = !!st?.muteAudio;
    for (const f of muteListeners) f(muted);
  }));
  // Mobile controls follow the platform's device info, not touch detection.
  safe(() => {
    const type = sdk.user?.systemInfo?.device?.type;
    if (type) setTouchOverride(type === 'mobile' || type === 'tablet');
  });
  // Move a save made before the SDK existed (local testing) into the Data module once.
  safe(() => {
    for (const k of ['echoes-of-eternity.save.v1', 'echoes-of-eternity.backup.v1']) {
      const old = localStorage.getItem(k);
      if (old && sdk.data.getItem(k) === null) sdk.data.setItem(k, old);
    }
  });
}

export const platform = {
  /** Assets are in and the title or the world is on screen. */
  loaded() { if (sdk) safe(() => sdk.game.loadingStop()); },
  /** True while the player is in control; false for menus, scenes and pause. */
  setPlaying(on: boolean) {
    if (!sdk || on === playing) return;
    playing = on;
    safe(() => (on ? sdk.game.gameplayStart() : sdk.game.gameplayStop()));
  },
  /** A real achievement, such as laying a guardian to rest. */
  happy() { if (sdk) safe(() => sdk.game.happytime()); },
  get muted() { return muted; },
  /** For the debug overlay: where the SDK says it is, and whether gameplay is reported as running. */
  get debug() { return `sdk ${envName}${sdk ? (playing ? ' playing' : ' stopped') : ''}${sdk && muted ? ' muted' : ''}`; },
  onMute(f: (m: boolean) => void) { muteListeners.push(f); },
};

/** Storage with the localStorage API: the CrazyGames Data module when present, otherwise localStorage. */
export const store = {
  getItem(k: string): string | null {
    if (sdk) { try { return sdk.data.getItem(k); } catch { /* fall through */ } }
    return localStorage.getItem(k);
  },
  setItem(k: string, v: string) {
    if (sdk) { try { sdk.data.setItem(k, v); return; } catch { /* fall through */ } }
    localStorage.setItem(k, v);
  },
  removeItem(k: string) {
    if (sdk) { try { sdk.data.removeItem(k); return; } catch { /* fall through */ } }
    localStorage.removeItem(k);
  },
};
