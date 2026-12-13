// Usage: npm i --no-save jsdom && node tools/crazygames/test-packet-runner-cg.mjs ports/crazygames/packet-runner/index.html
// Checks the CrazyGames build against a stand-in SDK (no SDK, crazygames, muted, Data module off, disabled).
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
const html = fs.readFileSync(process.argv[2], 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

function mockSDK(env, opts = {}) {
  const log = []; const store = {}; let listener = null;
  const S = {
    environment: null,
    async init() { log.push('init'); if (opts.initThrows) throw new Error('x'); S.environment = env; },
    game: {
      settings: { muteAudio: !!opts.mute },
      gameplayStart() { if (env === 'disabled') throw new Error('disabled'); log.push('start'); },
      gameplayStop() { if (env === 'disabled') throw new Error('disabled'); log.push('stop'); },
      addSettingsChangeListener(f) { listener = f; },
    },
    ad: { requestAd(type, cb) { log.push('ad:' + type); S._cb = cb; } },
    data: {
      getItem(k) { if (opts.noData) throw new Error('dataModuleDisabled'); return k in store ? store[k] : null; },
      setItem(k, v) { if (opts.noData) throw new Error('dataModuleDisabled'); log.push('data:set'); store[k] = v; },
    },
  };
  return { S, log, store, fire: n => listener && listener(n) };
}

async function load(mock) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.com/',
    beforeParse(w) {
      if (mock) w.CrazyGames = { SDK: mock.S };
      w.__audio = 0;
      w.AudioContext = class { constructor() { w.__audio++; this.currentTime = 0; this.state = 'running'; this.destination = {}; }
        createOscillator() { return { type: '', frequency: {}, connect: x => x, start() {}, stop() {} }; }
        createGain() { const g = { gain: { exponentialRampToValueAtTime() {} }, connect: x => x }; return g; } };
      w.__now = Date.now(); w.Date.now = () => w.__now;
    } });
  await sleep(50);
  return dom;
}
const $ = (d, s) => d.window.document.querySelector(s);
async function dieRun(d) {
  // answer until game over; returns number of answers
  for (let i = 0; i < 80 && $(d, '#over').hidden; i++) {
    const b = [...d.window.document.querySelectorAll('.ans')].find(x => !x.disabled);
    if (!b) { await sleep(100); continue; }
    b.click(); await sleep(1500);
  }
}

// 1. no SDK at all (own site / offline)
{
  const d = await load(null);
  ok(!$(d, '#start').hidden, 'no SDK: start screen shows');
  ok(!html.match(/(src|href)="\/(?!\/)/), 'no absolute local paths');
  $(d, '#go').click(); await sleep(50);
  ok(!$(d, '#play').hidden && d.window.document.querySelectorAll('.ans').length === 4, 'no SDK: run starts with 4 answers');
  await dieRun(d);
  ok(!$(d, '#over').hidden, 'no SDK: run ends');
  ok(!$(d, '#again').disabled && !$(d, '#al').disabled, 'no SDK: game over buttons enabled');
  $(d, '#al').value = 'TEST'; $(d, '#f').dispatchEvent(new d.window.Event('submit', { cancelable: true })); await sleep(50);
  const saved = JSON.parse(d.window.localStorage.getItem('packetrunner_scores_v1') || '[]');
  ok(saved.length === 1 && saved[0].a === 'TEST', 'no SDK: score saved to localStorage');
  ok($(d, '#b2').textContent.includes('TEST'), 'no SDK: board shows saved score');
  $(d, '#again').click(); await sleep(50);
  ok(!$(d, '#play').hidden, 'no SDK: play again works');
  d.window.close();
}
// 2. CrazyGames environment
{
  const m = mockSDK('crazygames');
  const d = await load(m);
  ok(m.log[0] === 'init', 'CG: init called');
  $(d, '#go').click(); await sleep(50);
  ok(m.log.includes('start'), 'CG: gameplayStart on run start');
  ok(d.window.__audio === 1, 'CG: sound plays when not muted');
  m.fire({ muteAudio: true }); await sleep(10);
  ok($(d, '#mute').textContent === 'Sound off', 'CG: muteAudio setting change shows Sound off');
  d.window.__now += 30000; // 30 s of play
  await dieRun(d);
  ok(m.log.includes('stop'), 'CG: gameplayStop at game over');
  ok(!m.log.some(x => x.startsWith('ad:')), 'CG: no ad after under 60 s of play');
  $(d, '#al').value = 'CGUSER'; $(d, '#f').dispatchEvent(new d.window.Event('submit', { cancelable: true })); await sleep(50);
  ok(m.log.includes('data:set') && m.store['packetrunner_scores_v1'].includes('CGUSER'), 'CG: score saved through Data module');
  ok(!d.window.localStorage.getItem('packetrunner_scores_v1'), 'CG: nothing written to localStorage when Data module works');
  $(d, '#again').click(); await sleep(50);
  d.window.__now += 45000;
  await dieRun(d);
  ok(m.log.filter(x => x === 'ad:midgame').length === 1, 'CG: midgame ad requested after 75 s total play');
  ok($(d, '#again').disabled && $(d, '#al').disabled, 'CG: game over buttons locked while ad pending');
  $(d, '#again').click(); await sleep(20);
  ok(!$(d, '#over').hidden, 'CG: Play again does nothing while ad pending');
  m.S._cb.adStarted(); m.S._cb.adFinished(); await sleep(20);
  ok(!$(d, '#again').disabled, 'CG: buttons unlock after adFinished');
  $(d, '#again').click(); await sleep(50);
  ok(!$(d, '#play').hidden, 'CG: next run starts after ad');
  d.window.close();
}
// 3. CG muted from the start, ad error path, Data module off
{
  const m = mockSDK('crazygames', { mute: true, noData: true });
  const d = await load(m);
  ok($(d, '#mute').textContent === 'Sound off', 'CG muted: label Sound off at load');
  $(d, '#go').click(); await sleep(50);
  ok(d.window.__audio === 0, 'CG muted: no audio context created');
  d.window.__now += 70000;
  await dieRun(d);
  ok(m.log.includes('ad:midgame'), 'CG: ad requested');
  m.S._cb.adError('adCooldown'); await sleep(20);
  ok(!$(d, '#again').disabled, 'CG: buttons unlock after adError');
  $(d, '#al').value = 'LOCAL'; $(d, '#f').dispatchEvent(new d.window.Event('submit', { cancelable: true })); await sleep(50);
  ok((d.window.localStorage.getItem('packetrunner_scores_v1') || '').includes('LOCAL'), 'Data module off: falls back to localStorage');
  d.window.close();
}
// 4. disabled environment (any other domain): SDK methods throw
{
  const m = mockSDK('disabled');
  const d = await load(m);
  $(d, '#go').click(); await sleep(50);
  ok(!$(d, '#play').hidden, 'disabled env: game still runs');
  ok(!m.log.includes('start'), 'disabled env: no SDK calls after init');
  d.window.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
