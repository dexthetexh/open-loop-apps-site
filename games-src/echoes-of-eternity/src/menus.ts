/** Screens built on the DOM layer: title, Archive stations, pause, Echo vignettes, results. */
import type { GameScene, Offer, RunResult } from './scenes/GameScene';
import { ui, h, btn } from './ui';
import { audio } from './audio';
import {
  BIOMES, BIOME_IDS, COMPANIONS, CompanionId, ECHOES, Echo, INGREDIENTS, LORE, MODIFIERS, RECIPES, REGION_NAME, SKILLS, STATE_LABEL, modById, skillById,
} from './data';
import {
  SaveData, availableCompanions, canRankSkill, cleanCode, formatCode, freshSave, progressScore, regionState, saveLocal, skillRank,
  syncCreate, syncPull, syncPush, tierFor, wipeLocal, xpForLevel, echoesResolved, backupLocal,
} from './save';
import { isTouch } from './input';
import { CG } from './platform';

const tabs = (names: string[], render: (i: number) => HTMLElement, start = 0) => {
  const body = h('div', { class: 'tab-body' });
  const bar = h('div', { class: 'tabs', role: 'tablist' });
  const btns = names.map((n, i) => h('button', { class: 'tab small', role: 'tab', onclick: () => show(i) }, n));
  btns.forEach((b) => bar.appendChild(b));
  const show = (i: number) => { audio.sfx('ui'); btns.forEach((b, k) => b.classList.toggle('on', k === i)); body.innerHTML = ''; body.appendChild(render(i)); };
  show(start);
  return { el: h('div', {}, bar, body), show };
};

const closeRow = (close: () => void, label = 'Close') => h('div', { class: 'row' }, btn({ label, onClick: close }));

// ---------------------------------------------------------------- title
export function showTitle(g: GameScene) {
  const s = g.save;
  const has = s.rev > 0;
  let close = () => {};
  const begin = () => {
    audio.unlock();
    audio.setPlace('archive');
    close();
    g.mode = 'hub';
    const hint = () => ui.toast(isTouch() ? 'Walk to the Map Table and tap Use to choose where to go.' : 'Walk to the Map Table (WASD) and press E to choose where to go.', 6000);
    if (CG && (!has || !s.loreSeen.includes('waking'))) {
      // CrazyGames drops new players straight into play: the waking is told over the world, not in a scene.
      s.loreSeen.push('waking');
      saveLocal(s);
      ui.banner('The First Waking', 'You can\'t stay dead. Two strangers kept the fire going.', 3600);
      setTimeout(hint, 3800);
    } else if (!has || !s.loreSeen.includes('waking')) {
      s.loreSeen.push('waking');
      saveLocal(s);
      ui.scene('The First Waking', [
        'You wake on cold stone with dust in your mouth and no name in it.',
        'Shelves rise into the dark. Every one is empty. Somewhere above, a giant mechanism turns, like the building is holding its breath.',
        'A cracked plaque at your feet says BEARER. The sword beside it fits your hand like an old habit.',
        'Two figures wait by a cold hearth. "There you are," says the woman with the rope. "We thought the Archive forgot you too."',
        '"I forget things all the time," says the man with the lantern. "It\'s not so bad. Sorry, who are you?"',
      ], hint, 'Echoes of Eternity');
    } else {
      const away = Date.now() - s.lastPlayed;
      if (away > 1000 * 60 * 60 * 8) ui.toast('You\'re back. The Archive kept your place. Somebody kept the fire going.', 4000);
    }
  };
  const content = h('div', { class: 'title' },
    h('p', { class: 'kicker' }, 'A neverending story of memory and loss'),
    h('h1', { class: 'wordmark' }, 'Echoes ', h('span', {}, 'of'), ' Eternity'),
    h('p', { class: 'lede' }, 'You\'re the Bearer. You can\'t stay dead. Walk out into a fading world, lay the dead to rest, and decide what the living get to keep.'),
    has ? h('div', { class: 'stats' },
      h('div', {}, h('b', {}, String(s.level)), h('span', {}, 'Level')),
      h('div', {}, h('b', {}, String(s.expeditions)), h('span', {}, 'Guardians beaten')),
      h('div', {}, h('b', {}, `${echoesResolved(s)}`), h('span', {}, 'Echoes laid to rest')),
    ) : '',
    h('div', { class: 'stack' },
      btn({ label: has ? 'Continue' : 'Begin', primary: true, onClick: begin }),
      CG ? '' : btn({ label: 'I have a sync code', onClick: () => enterCode(g, () => { close(); showTitle(g); }) }),
      h('div', { class: 'row center' }, btn({ label: 'Settings', small: true, onClick: () => openSettings(g) }), btn({ label: 'How to play', small: true, onClick: () => openHelp() })),
    ),
    h('p', { class: 'fine' }, CG ? 'Your progress saves as you play. Best with headphones.' : 'Your progress saves in this browser. A sync code carries it to your other devices. Best with headphones.'),
  );
  if (CG && !has) { begin(); return; }
  close = ui.open(content, { className: 'title-panel' });
}

// ---------------------------------------------------------------- map table
export function openMapTable(g: GameScene) {
  const s = g.save;
  const offers = g.makeOffers();
  const meal = s.meal ? RECIPES.find((r) => r.id === s.meal) : null;
  let close = () => {};
  const card = (o: Offer) => {
    const b = BIOMES[o.biome];
    const st = regionState(s, o.biome);
    const mod = modById(o.mod);
    return h('button', { class: 'card dest', onclick: () => { audio.unlock(); audio.sfx('confirm'); close(); g.startExpedition(o); } },
      h('div', { class: 'dest-head' }, h('strong', {}, b.name), h('span', { class: `state ${st}` }, STATE_LABEL[st])),
      h('small', {}, b.blurb),
      h('div', { class: 'mod' }, h('b', {}, mod.name), ' ', mod.text),
      h('div', { class: 'meta' }, h('span', {}, `Danger ${'◆'.repeat(Math.min(6, o.danger))}`), o.echo ? h('span', { class: 'echo-tag' }, `Echo: ${o.echo.title}`) : h('span', { class: 'muted' }, 'No Echo waits here now')),
      h('div', { class: 'meta' }, h('span', { class: 'muted' }, `Guardian: ${guardianName(o.biome)}`)),
    );
  };
  const party = availableCompanions(s).filter((c) => s.party.includes(c));
  const content = h('div', {},
    h('p', { class: 'kicker' }, REGION_NAME),
    h('h2', {}, 'Where will you go?'),
    h('p', { class: 'lede' }, `Each expedition is four chambers and a guardian. Falling keeps your experience but loses what you carried. Expedition tier ${tierFor(s)}.`),
    h('div', { class: 'cards three' }, offers.map(card)),
    h('p', { class: 'fine' }, `Walking with you: ${party.length ? party.map((c) => COMPANIONS[c].name).join(' and ') : 'no one'}. ${meal ? `You ate ${meal.name}: ${meal.text}` : 'You have not eaten. The hearth can cook something first.'}`),
    closeRow(() => close(), 'Not yet'),
  );
  close = ui.open(content, { closable: true, wide: true });
}

const guardianName = (b: string) => (b === 'ashen' ? 'The Mourner' : b === 'belfry' ? 'The Bellkeeper' : 'The Last Warden');

// ---------------------------------------------------------------- hearth
export function openHearth(g: GameScene, start = 0) {
  const s = g.save;
  let close = () => {};
  const t = tabs(['Cook', 'Skills', 'Companions'], (i) => (i === 0 ? cookTab() : i === 1 ? skillsTab() : companionsTab()), start);
  function cookTab() {
    const have = (k: string) => s.ingredients[k] || 0;
    const pantry = Object.entries(s.ingredients).filter(([, v]) => v > 0);
    return h('div', {},
      h('p', { class: 'lede' }, s.meal ? `Ready to eat before you go: ${RECIPES.find((r) => r.id === s.meal)?.name}. Cooking again replaces it.` : 'One meal before each expedition. Its effect lasts until you come home.'),
      h('div', { class: 'pantry' }, pantry.length ? pantry.map(([k, v]) => h('span', { class: 'chip', title: INGREDIENTS[k]?.note }, `${INGREDIENTS[k]?.name || k} ×${v}`)) : h('span', { class: 'muted' }, 'The pantry is empty. Forage between chambers to gather ingredients.')),
      h('div', { class: 'entries' }, RECIPES.map((r) => {
        const can = Object.entries(r.needs).every(([k, n]) => have(k) >= n);
        const needs = Object.entries(r.needs).map(([k, n]) => `${INGREDIENTS[k].name} ×${n}`).join(', ');
        return h('div', { class: 'entry' + (can ? '' : ' dim') },
          h('div', {}, h('b', {}, r.name), h('br'), h('small', {}, r.text), h('br'), h('small', { class: 'muted' }, `Needs ${needs}`)),
          btn({ label: s.meal === r.id ? 'Ready' : 'Cook', small: true, primary: can, disabled: !can || s.meal === r.id, onClick: () => {
            for (const [k, n] of Object.entries(r.needs)) s.ingredients[k] -= n;
            s.meal = r.id; saveLocal(s); audio.sfx('memory'); ui.toast(`${r.name}. ${r.flavor}`, 3600); t.show(0);
          } }),
        );
      })),
    );
  }
  function skillsTab() {
    return h('div', {},
      h('p', { class: 'lede' }, `Level ${s.level}. ${s.xp} of ${xpForLevel(s.level)} experience to the next. `, h('b', {}, `${s.skillPoints} skill point${s.skillPoints === 1 ? '' : 's'}`), ' to spend. Each level gives one.'),
      h('div', { class: 'cards' }, SKILLS.map((k) => {
        const r = skillRank(s, k.id);
        return h('div', { class: 'card' + (r ? '' : ' locked') },
          h('div', { class: 'glyph' }, k.glyph),
          h('strong', {}, k.name, ' ', h('em', {}, `${r}/${k.max}`)),
          h('small', {}, k.describe(Math.max(1, r) + (r && r < k.max ? 1 : 0))),
          h('small', { class: 'muted' }, r >= k.max ? 'Mastered' : r ? `Next rank costs ${k.cost}` : `Costs ${k.cost}`),
          btn({ label: r >= k.max ? 'Mastered' : 'Learn', small: true, primary: canRankSkill(s, k.id), disabled: !canRankSkill(s, k.id), onClick: () => {
            s.skillPoints -= k.cost; s.skills[k.id] = r + 1; saveLocal(s); audio.sfx('levelup'); t.show(1);
          } }),
        );
      })),
    );
  }
  function companionsTab() {
    const ids = (Object.keys(COMPANIONS) as CompanionId[]).filter((c) => s.companions[c].joined);
    return h('div', {},
      h('p', { class: 'lede' }, 'Companions are souls the Archive kept. Their stories end, one way or another. Trust grows when they walk with you and when your choices honour them.'),
      h('div', { class: 'entries' }, ids.map((id) => {
        const c = COMPANIONS[id]; const st = s.companions[id];
        const gone = !!st.ended && !!c.endings[st.ended]?.leaves;
        const going = s.party.includes(id);
        const nextScene = c.scenes.find((sc, i) => i > st.sceneSeen && st.trust >= sc.minTrust);
        return h('div', { class: 'entry' + (gone ? ' dim' : '') },
          h('div', {}, h('b', { style: { color: '#' + c.tint.toString(16) } }, `${c.name}, ${c.title}`), h('br'),
            h('small', {}, gone ? `Gone. ${c.endings[st.ended!].title}.` : c.bio), h('br'),
            h('small', { class: 'muted' }, gone ? '' : `Trust ${st.trust}. In battle ${c.name} ${c.stanceStyle[s.stance]}.${st.ended ? ` Story: ${c.endings[st.ended].title}.` : ''}`)),
          gone ? '' : h('div', { class: 'stack' },
            nextScene ? btn({ label: 'Sit with them', small: true, primary: true, onClick: () => {
              st.sceneSeen = c.scenes.indexOf(nextScene); saveLocal(s);
              ui.scene(nextScene.title, nextScene.lines, () => t.show(2), `At the hearth with ${c.name}`);
            } }) : '',
            btn({ label: going ? 'Walking with you' : 'Stays home', small: true, onClick: () => {
              if (going) s.party = s.party.filter((x) => x !== id);
              else if (s.party.length < 2) s.party.push(id); else { ui.toast('Two companions at most.'); return; }
              saveLocal(s); g.buildHub(); t.show(2);
            } }),
          ),
        );
      })),
    );
  }
  const content = h('div', {}, h('p', { class: 'kicker' }, 'The Hearth'), h('h2', {}, 'Rest a while'), t.el, closeRow(() => close()));
  close = ui.open(content, { closable: true, wide: true });
}

// ---------------------------------------------------------------- shelves
export function openShelves(g: GameScene) {
  const s = g.save;
  let close = () => {};
  const t = tabs(['Memories', 'Echoes', 'The Reach'], (i) => (i === 0 ? loreTab() : i === 1 ? echoTab() : reachTab()));
  function loreTab() {
    return h('div', { class: 'entries' }, LORE.map((l) => {
      const seen = s.loreSeen.includes(l.id);
      if (!seen) return h('div', { class: 'entry locked' }, h('b', {}, 'An empty shelf'), h('small', {}, l.threshold !== undefined ? `Recover ${l.threshold} fragments in all (${s.fragmentsTotal} so far).` : 'Something out in the Reach still holds this memory.'));
      return h('details', { class: 'entry lore' }, h('summary', {}, l.title), h('p', { class: 'prose' }, l.body));
    }));
  }
  function echoTab() {
    const done = ECHOES.filter((e) => s.echoes[e.id] !== undefined);
    return h('div', {},
      h('p', { class: 'lede' }, `${done.length} of ${ECHOES.length} Echoes laid to rest. Each one changed something.`),
      h('div', { class: 'entries' }, done.length ? done.map((e) => h('details', { class: 'entry lore' }, h('summary', {}, `${e.title} · ${BIOMES[e.biome].name}`), h('p', { class: 'prose' }, e.text), h('p', { class: 'prose choice' }, `You chose: ${e.choices[s.echoes[e.id]].label}. ${e.choices[s.echoes[e.id]].result}`))) : h('p', { class: 'muted' }, 'None yet. Echoes wait in the second chamber of an expedition.')),
    );
  }
  function reachTab() {
    return h('div', { class: 'entries' }, BIOME_IDS.map((b) => {
      const st = regionState(s, b);
      const v = s.region[b];
      const lines = { thriving: 'Healing. More ingredients grow here, and the floor is warm with light.', struggling: 'Holding on. It could go either way.', lost: 'Fading. The dead here are angrier, and expeditions are harder.' };
      return h('div', { class: 'entry' }, h('div', {}, h('b', {}, BIOMES[b].name), h('br'), h('small', {}, lines[st]), h('br'), h('small', { class: 'muted' }, `Guardian laid to rest ${s.guardians[b] || 0} time${s.guardians[b] === 1 ? '' : 's'}.`)), h('span', { class: `meter m${v + 3}` }, h('i', { style: { width: `${((v + 3) / 6) * 100}%` } })));
    }));
  }
  const content = h('div', {}, h('p', { class: 'kicker' }, 'The Shelves'), h('h2', {}, 'What the Archive remembers'), t.el, closeRow(() => close()));
  close = ui.open(content, { closable: true, wide: true });
}

// ---------------------------------------------------------------- sync stone
export function openSyncStone(g: GameScene) {
  const s = g.save;
  let close = () => {};
  const status = h('p', { class: 'fine', 'aria-live': 'polite' }, '');
  const body = h('div', {});
  const render = () => {
    body.innerHTML = '';
    if (!s.sync.code) {
      body.append(
        h('p', { class: 'lede' }, 'Your progress is saved in this browser. To carry it to your phone or another computer, make a sync code and enter it there. Anyone with the code can load this save, so keep it to yourself.'),
        h('div', { class: 'stack' },
          btn({ label: 'Make a sync code', primary: true, onClick: async () => {
            status.textContent = 'Asking the Archive…';
            const r = await syncCreate(s);
            if (r.ok) { s.sync.code = r.code; s.sync.rev = r.rev; s.sync.at = Date.now(); saveLocal(s, false); status.textContent = ''; audio.sfx('memory'); render(); }
            else status.textContent = (r as any).error;
          } }),
          btn({ label: 'Use a code from another device', onClick: () => enterCode(g, () => { close(); }) }),
        ),
      );
    } else {
      body.append(
        h('p', { class: 'lede' }, 'Enter this code on your other device, under "I have a sync code" on the title screen or here at the Sync Stone.'),
        h('div', { class: 'code' }, formatCode(s.sync.code)),
        h('div', { class: 'row center' },
          btn({ label: 'Copy code', small: true, onClick: async () => { try { await navigator.clipboard.writeText(formatCode(s.sync.code!)); status.textContent = 'Copied.'; } catch { status.textContent = 'Select the code above to copy it.'; } } }),
          btn({ label: 'Sync now', small: true, primary: true, onClick: async () => { status.textContent = 'Syncing…'; const r = await g.trySync(true); status.textContent = r && (r as any).ok ? `Synced. Cloud copy is up to date.` : ''; } }),
          btn({ label: 'Use a different code', small: true, onClick: () => enterCode(g, () => close()) }),
        ),
        h('p', { class: 'fine' }, s.sync.at ? `Last synced ${new Date(s.sync.at).toLocaleString()}.` : 'Not synced yet.'),
      );
    }
  };
  render();
  const content = h('div', {}, h('p', { class: 'kicker' }, 'The Sync Stone'), h('h2', {}, 'Carry your story'), body, status, closeRow(() => close()));
  close = ui.open(content, { closable: true });
}

export function enterCode(g: GameScene, done: () => void) {
  let close = () => {};
  const inputEl = h('input', { class: 'code-input', placeholder: 'XXXX-XXXX-XXXX', maxlength: '16', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Sync code' }) as HTMLInputElement;
  const status = h('p', { class: 'fine', 'aria-live': 'polite' }, '');
  const go = async () => {
    const code = cleanCode(inputEl.value);
    if (code.length !== 12) { status.textContent = 'A sync code has 12 letters and numbers.'; return; }
    status.textContent = 'Looking for your save…';
    const r = await syncPull(code);
    if (!r.ok) { status.textContent = r.error; return; }
    const here = g.save; const there = r.data;
    const apply = () => {
      backupLocal(here);
      there.sync = { code, rev: r.rev, at: Date.now() };
      there.deviceId = here.deviceId;
      there.settings = here.rev > 0 ? here.settings : there.settings;
      g.replaceSave(there);
      close(); done();
      ui.toast(`Loaded: level ${there.level}, ${there.expeditions} expeditions.`);
    };
    if (here.rev > 0 && here.sync.code !== code && progressScore(here) > 0) {
      const confirmClose = ui.open(h('div', {},
        h('h2', {}, 'Replace the save on this device?'),
        h('p', { class: 'lede' }, `This device: level ${here.level}, ${here.expeditions} expeditions. The code's save: level ${there.level}, ${there.expeditions} expeditions. The save on this device is kept as a backup in this browser.`),
        h('div', { class: 'row' }, btn({ label: 'Keep this device', onClick: () => confirmClose() }), btn({ label: 'Load the code\'s save', primary: true, onClick: () => { confirmClose(); apply(); } })),
      ));
    } else apply();
  };
  inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const content = h('div', {}, h('h2', {}, 'Enter a sync code'), h('p', { class: 'lede' }, 'Use the code you made on your other device.'), inputEl, status, h('div', { class: 'row' }, btn({ label: 'Cancel', onClick: () => close() }), btn({ label: 'Load', primary: true, onClick: go })));
  close = ui.open(content, { closable: true });
  setTimeout(() => inputEl.focus(), 60);
}

export function syncConflict(g: GameScene, server: { rev: number; progress: number; device: string; updated_at: number; data: SaveData }) {
  const here = g.save; const there = server.data;
  let close = () => {};
  close = ui.open(h('div', {},
    h('h2', {}, 'Two saves disagree'),
    h('p', { class: 'lede' }, `Another device synced a save with more progress. Cloud: level ${there.level}, ${there.expeditions} expeditions, saved ${new Date(server.updated_at).toLocaleString()}. This device: level ${here.level}, ${here.expeditions} expeditions. Whichever you don't keep stays as a backup for 30 days.`),
    h('div', { class: 'row' },
      btn({ label: 'Keep this device', onClick: async () => { close(); const r = await syncPush(here, true); if (r.ok) { here.sync.rev = r.rev; here.sync.at = Date.now(); saveLocal(here, false); ui.toast('This device\'s save is now in the cloud.'); } } }),
      btn({ label: 'Load the cloud save', primary: true, onClick: () => { close(); backupLocal(here); there.sync = { code: here.sync.code, rev: server.rev, at: Date.now() }; there.deviceId = here.deviceId; g.replaceSave(there); ui.toast('Cloud save loaded.'); } }),
    ),
  ));
}

// ---------------------------------------------------------------- pause, settings, help
export function openPause(g: GameScene) {
  let close = () => {};
  const inRun = g.mode === 'room' && g.run;
  close = ui.open(h('div', {},
    h('h2', {}, 'Paused'),
    inRun ? h('p', { class: 'lede' }, `${BIOMES[g.run!.offer.biome].name}. ${modById(g.run!.offer.mod).name}: ${modById(g.run!.offer.mod).text}`) : '',
    h('div', { class: 'stack' },
      btn({ label: 'Resume', primary: true, onClick: () => close() }),
      btn({ label: 'How to play', onClick: () => openHelp() }),
      btn({ label: 'Settings', onClick: () => openSettings(g) }),
      inRun ? btn({ label: 'Abandon the expedition', danger: true, onClick: () => {
        const c2 = ui.open(h('div', {}, h('h2', {}, 'Abandon the expedition?'), h('p', { class: 'lede' }, 'You keep your experience but lose the fragments and ingredients you carry, as if you had fallen.'),
          h('div', { class: 'row' }, btn({ label: 'Keep going', onClick: () => c2() }), btn({ label: 'Abandon', danger: true, onClick: () => { c2(); close(); g.endRun('fall'); } }))));
      } }) : '',
      btn({ label: 'Title screen', onClick: () => { close(); g.quitToTitle(); } }),
    ),
  ), { closable: true });
}

export function openSettings(g: GameScene) {
  const s = g.save.settings;
  let close = () => {};
  const toggle = (key: keyof typeof s, label: string, note: string) => {
    const cb = h('input', { type: 'checkbox' }) as HTMLInputElement;
    cb.checked = !!s[key];
    cb.addEventListener('change', () => { (s as any)[key] = cb.checked; saveLocal(g.save, false); });
    return h('label', { class: 'toggle' }, cb, h('span', {}, h('b', {}, label), h('br'), h('small', {}, note)));
  };
  const slider = (key: 'volume' | 'music', label: string) => {
    const r = h('input', { type: 'range', min: '0', max: '1', step: '0.05', 'aria-label': label }) as HTMLInputElement;
    r.value = String(s[key]);
    r.addEventListener('input', () => { s[key] = Number(r.value); audio.setVolumes(s.volume, s.music); });
    r.addEventListener('change', () => { saveLocal(g.save, false); audio.unlock(); audio.sfx('confirm'); });
    return h('label', { class: 'slider' }, h('span', {}, label), r);
  };
  close = ui.open(h('div', {},
    h('h2', {}, 'Settings'),
    h('div', { class: 'settings' },
      slider('volume', 'Volume'), slider('music', 'Ambience'),
      toggle('assist', 'Assist mode', 'You take half damage, enemies have a little less health, and their attacks wind up more slowly.'),
      toggle('reducedFlash', 'Reduce flashes', 'Softer warnings and no screen flashes.'),
      toggle('shake', 'Screen shake', 'Shake the view on heavy hits.'),
      toggle('showDamage', 'Damage numbers', 'Show numbers when you strike.'),
    ),
    h('h3', {}, 'Your save'),
    h('p', { class: 'fine' }, `Level ${g.save.level}, ${g.save.expeditions} guardians beaten. ${CG ? 'Saved as you play.' : g.save.sync.code ? 'Synced with a code.' : 'Saved only in this browser.'}`),
    h('div', { class: 'row' },
      btn({ label: 'Start over', danger: true, small: true, onClick: () => {
        const c2 = ui.open(h('div', {}, h('h2', {}, 'Start over?'), h('p', { class: 'lede' }, CG ? 'This erases your saved progress. It can\'t be undone.' : 'This erases the save in this browser. A copy synced with a code stays in the cloud.'),
          h('div', { class: 'row' }, btn({ label: 'Keep my save', onClick: () => c2() }), btn({ label: 'Erase and start over', danger: true, onClick: () => { backupLocal(g.save); wipeLocal(); g.save = freshSave(); ui.closeAll(); g.quitToTitle(); } }))));
      } }),
      btn({ label: 'Done', primary: true, onClick: () => close() }),
    ),
  ), { closable: true });
}

export function openHelp() {
  let close = () => {};
  const row = (a: string, kb: string, pad: string, touch: string) => h('tr', {}, h('th', {}, a), h('td', {}, kb), h('td', {}, pad), h('td', {}, touch));
  close = ui.open(h('div', {},
    h('h2', {}, 'How to play'),
    h('p', { class: 'lede' }, 'From the Hollow Archive, choose an expedition at the Map Table. Clear four chambers, meet the Echo in the second, and lay the guardian to rest. Between chambers choose to mend, forage or search. Come home to cook, learn skills and sit with your companions.'),
    h('div', { class: 'table-wrap' }, h('table', { class: 'help' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Keyboard and mouse'), h('th', {}, 'Gamepad'), h('th', {}, 'Touch'))),
      h('tbody', {},
        row('Move', 'WASD or arrows', 'Left stick', 'Left thumb'),
        row('Strike', 'Space, J or left click', 'A', 'Strike'),
        row('Heavy strike', 'E, K or right click', 'X', 'Heavy'),
        row('Dodge', 'Shift or L', 'B', 'Dodge'),
        row('Echo Pulse', 'Q', 'Y', 'Pulse'),
        row('Focus Cut', 'F, then draw with the mouse', 'RB', 'Focus, then drag'),
        row('Command wheel', 'Tab or C', 'Hold LB', 'Wheel'),
        row('Stances', '1, 2, 3', 'D-pad', 'Wheel'),
        row('Duo tech', 'V', 'RT', 'Wheel'),
        row('Use (Archive)', 'E or click', 'A', 'Use'),
        row('Pause', CG ? 'P' : 'Esc or P', 'Start', 'Pause button'),
      ))),
    h('h3', {}, 'Break and Focus'),
    h('p', { class: 'fine' }, 'Every strike fills an enemy\'s break meter (the blue line). A broken enemy is stunned and takes 50% more damage. Breaking enemies, landing hits and dodging at the last moment fill your Focus. At half Focus, Focus Cut slows time and lets you draw a line through your enemies.'),
    h('h3', {}, 'Stances'),
    h('p', { class: 'fine' }, 'Vanguard: companions press the attack. Bulwark: they draw enemies off you and you take less damage. Tending: they hang back and heal you.'),
    closeRow(() => close()),
  ), { closable: true, wide: true });
}

// ---------------------------------------------------------------- in the run
export function pathChoice(g: GameScene, pick: (c: 'mend' | 'forage' | 'search' | 'home') => void) {
  const run = g.run!;
  const next = run.room + 1;
  const guardianNext = next === 4;
  let close = () => {};
  const p = g.player;
  const keys: Record<string, 'mend' | 'forage' | 'search'> = { Digit1: 'mend', Digit2: 'forage', Digit3: 'search', Numpad1: 'mend', Numpad2: 'forage', Numpad3: 'search' };
  const onKey = (e: KeyboardEvent) => { const c = keys[e.code]; if (c) { e.preventDefault(); choose(c); } };
  const choose = (c: 'mend' | 'forage' | 'search' | 'home') => { document.removeEventListener('keydown', onKey); close(); pick(c); };
  document.addEventListener('keydown', onKey);
  const b = BIOMES[run.offer.biome];
  close = ui.open(h('div', {},
    h('p', { class: 'kicker' }, `${b.name} · ${guardianNext ? 'Before the guardian' : `Chamber ${next + 1} of 4 ahead`}`),
    h('h2', {}, guardianNext ? `${guardianName(run.offer.biome)} waits beyond` : 'A quiet moment'),
    h('p', { class: 'lede' }, `Health ${Math.ceil(p.hp)} of ${g.ps.maxHp}. Carrying ${run.fragments} fragments${Object.keys(run.ingredients).length ? ' and some ingredients' : ''}.`),
    h('div', { class: 'cards three' },
      h('button', { class: 'card', onclick: () => choose('mend') }, h('div', { class: 'glyph heal' }, '1'), h('strong', {}, 'Mend'), h('small', {}, 'Restore 40% of your health. Companions recover fully.')),
      h('button', { class: 'card', onclick: () => choose('forage') }, h('div', { class: 'glyph' }, '2'), h('strong', {}, 'Forage'), h('small', {}, `Gather two to four ingredients: ${b.ingredients.map((k) => INGREDIENTS[k].name).join(', ')}.`)),
      h('button', { class: 'card', onclick: () => choose('search') }, h('div', { class: 'glyph' }, '3'), h('strong', {}, 'Search'), h('small', {}, 'Look through the ruins for three to five fragments.')),
    ),
    h('div', { class: 'row' }, btn({ label: 'Go home with what you carry', small: true, onClick: () => choose('home') })),
  ), { wide: true });
}

export function echoVignette(g: GameScene, echo: Echo, done: () => void) {
  audio.sfx('memory');
  let close = () => {};
  const body = h('div', {});
  const choices = h('div', { class: 'stack' });
  echo.choices.forEach((c, i) => choices.appendChild(btn({ label: c.label, primary: i === 0, onClick: () => {
    g.applyEcho(echo, i);
    audio.sfx('memory');
    body.innerHTML = '';
    const eff = c.effect;
    const notes: string[] = [];
    if (eff.region) notes.push(eff.region > 0 ? `The ${BIOMES[echo.biome].name} heals a little.` : `The ${BIOMES[echo.biome].name} fades a little.`);
    if (eff.trust) for (const [k, v] of Object.entries(eff.trust)) if (g.save.companions[k as CompanionId].joined && !g.save.companions[k as CompanionId].ended) notes.push(`${COMPANIONS[k as CompanionId].name} will remember this${v! > 1 ? ' for a long time' : ''}.`);
    if (eff.ending) notes.push(`${COMPANIONS[eff.ending.companion].name}'s story has reached its end.`);
    if (eff.fragments) notes.push(`+${eff.fragments} fragments.`);
    if (eff.xp) notes.push(`+${eff.xp} experience.`);
    body.append(h('p', { class: 'prose' }, c.result), notes.length ? h('p', { class: 'fine' }, notes.join(' ')) : '', h('div', { class: 'row' }, btn({ label: 'Return to the present', primary: true, onClick: () => { close(); done(); } })));
  } })));
  body.append(h('p', { class: 'prose' }, echo.text), h('p', { class: 'question' }, echo.question), choices);
  close = ui.open(h('div', {}, h('p', { class: 'kicker' }, `An Echo · ${BIOMES[echo.biome].name}`), h('h2', {}, echo.title), body), { className: 'echo' });
}

export function showSummary(g: GameScene, r: RunResult, done: () => void) {
  const s = g.save;
  let close = () => {};
  const title = r.outcome === 'victory' ? 'The guardian rests' : r.outcome === 'retreat' ? 'You come home early' : 'You fall';
  const lede = r.outcome === 'victory' ? `The air in the ${BIOMES[r.biome].name} sits a little lighter. So do you.` : r.outcome === 'retreat' ? 'You walk home with what you found. Discretion, valour, and so on.' : 'Cold stone, familiar ceiling. The Archive remembered you again. What you carried is gone. What you learned stays.';
  const ing = Object.entries(r.ingredients);
  close = ui.open(h('div', {},
    h('h2', {}, title),
    h('p', { class: 'lede' }, lede),
    h('div', { class: 'stats' },
      h('div', {}, h('b', {}, `+${r.xp}`), h('span', {}, 'Experience')),
      h('div', {}, h('b', {}, `${r.fragments}`), h('span', {}, 'Fragments kept')),
      h('div', {}, h('b', {}, `${s.level}`), h('span', {}, r.levels ? `Level, up ${r.levels}` : 'Level')),
    ),
    ing.length ? h('p', { class: 'fine' }, 'Ingredients: ' + ing.map(([k, v]) => `${INGREDIENTS[k].name} ×${v}`).join(', ')) : '',
    r.regionDelta ? h('p', { class: 'fine' }, r.regionDelta > 0 ? `The ${BIOMES[r.biome].name} is healing.` : `The ${BIOMES[r.biome].name} faded a little while you were gone.`) : '',
    r.levels ? h('p', { class: 'fine' }, `You have ${s.skillPoints} skill point${s.skillPoints === 1 ? '' : 's'} to spend at the hearth.`) : '',
    r.lore.length ? h('p', { class: 'fine' }, `New on the shelves: ${r.lore.join(', ')}.`) : '',
    r.trust.length ? h('p', { class: 'fine' }, `${r.trust.map((c) => COMPANIONS[c].name).join(' and ')} trust you a little more.`) : '',
    h('div', { class: 'row' }, btn({ label: 'Return to the Archive', primary: true, onClick: () => { close(); done(); } })),
  ));
}

export { MODIFIERS, skillById };
