import Phaser from 'phaser';
import { Actor, AnimBank, AttackSpec, Companion, Enemy } from '../actors';
import { audio } from '../audio';
import {
  BARKS, BarkEvent, BIOMES, BiomeId, COMPANIONS, CompanionId, ECHOES, Echo, ENEMIES, EnemyKind, LORE, ModifierId, MODIFIERS, PLAYER, RECIPES, Recipe,
  ROOM_SIZE, ROOMS_PER_EXPEDITION, STANCES, StanceId, THREAT, modById, BIOME_IDS, INGREDIENTS,
} from '../data';
import { input } from '../input';
import { angleDiff, angleTo, clamp, dist, distToSegment, isoX, isoY, rng, TILE } from '../iso';
import {
  SaveData, addXp, availableCompanions, freshSave, loadLocal, nextEcho, regionState, saveLocal, skillRank, tierFor, lanternsLit, syncPush, normalize,
} from '../save';
import { ui } from '../ui';
import * as menus from '../menus';
import { CG, platform } from '../platform';

export interface Offer { biome: BiomeId; mod: ModifierId; echo: Echo | null; danger: number; tier: number }
export interface RunResult { outcome: 'victory' | 'retreat' | 'fall'; xp: number; levels: number; fragments: number; ingredients: Record<string, number>; biome: BiomeId; regionDelta: number; lore: string[]; trust: CompanionId[] }

interface Run {
  offer: Offer; room: number; xp: number; fragments: number; ingredients: Record<string, number>;
  meal: Recipe | null; echoDone: boolean; waves: EnemyKind[][]; wave: number; cleared: boolean; doorOpen: boolean; kills: number;
  tollT: number; endT: number; ended: boolean; pending: number; echoSpot: { x: number; y: number } | null; guardian: Enemy | null;
}
interface Fx { kind: 'arc' | 'ring' | 'line' | 'spark' | 'cut' | 'heal'; x: number; y: number; t: number; life: number; color: number; r?: number; a?: number; arc?: number; pts?: number[][]; x2?: number; y2?: number }
interface Proj { x: number; y: number; vx: number; vy: number; r: number; dmg: number; life: number; owner: 'enemy' | 'player' }
interface Mark { x: number; y: number; r: number; t: number; at: number; dmg: number; hit?: boolean }
interface Patch { x: number; y: number; vx: number; vy: number; r: number; tick: number }
interface Pickup { x: number; y: number; kind: 'light'; t: number }
interface Prop { id: 'map' | 'hearth' | 'shelves' | 'stone'; x: number; y: number; label: string }

const SQ2 = Math.SQRT2;

const DEBUG = /[?&]debug\b/.test(location.search);
// Test-only switches. They work only on preview copies (pages.dev or localhost), never on the live site.
const CHEATS = DEBUG && (/^[^.]+\.[^.]+\.pages\.dev$/.test(location.hostname) || location.hostname === 'localhost');
const cheat = (k: string) => CHEATS && new RegExp(`[?&]${k}\\b`).test(location.search);
// Preview-only switch for store images: no HUD, toasts or debug text, and a closer camera.
const PHOTO = cheat('photo');
if (PHOTO) document.body.classList.add('photo');

export class GameScene extends Phaser.Scene {
  bank!: AnimBank;
  save!: SaveData;
  mode: 'title' | 'hub' | 'room' = 'title';
  player!: Actor;
  companions: Companion[] = [];
  enemies: Enemy[] = [];
  projs: Proj[] = [];
  marks: Mark[] = [];
  patches: Patch[] = [];
  pickups: Pickup[] = [];
  fx: Fx[] = [];
  props: Prop[] = [];
  pillars: { x: number; y: number; r: number }[] = [];
  world: Phaser.GameObjects.GameObject[] = [];
  gGround!: Phaser.GameObjects.Graphics;
  gFx!: Phaser.GameObjects.Graphics;
  gBlade!: Phaser.GameObjects.Graphics;
  gDust!: Phaser.GameObjects.Graphics;
  dust: { x: number; y: number; vx: number; vy: number; a: number; s: number }[] = [];
  W = ROOM_SIZE; H = ROOM_SIZE;
  door = { x: ROOM_SIZE / 2, y: 0 };
  run: Run | null = null;
  timeScale = 1;
  slowT = 0; slowTo = 1;
  paused = false;
  hitStopT = 0;
  // Player combat state
  ps = { maxHp: 100, dmgMul: 1, focusMul: 1, dodgeCd: 650, pulseCd: 6000, companionHeal: 1, breakMul: 1, ward: 0, xpMul: 1, fragMul: 1, speedMul: 1 };
  ward = 0;
  focus = 0; duo = 0;
  pulseCd = 0; dodgeCd = 0; graceT = 0; iframeT = 0;
  combo = 0; comboT = 0; buffered: string | null = null; bufferT = 0;
  atkHitDone = false; dodgeDir = { x: 0, y: 0 };
  regenT = 0;
  wheelOpen = false; wheelPad = false;
  aiming = false; aimT = 0; aimPath: number[][] = []; aimDrawing = false;
  pointerWorld: { x: number; y: number } | null = null;
  mouseAimT = 0;
  nearProp: Prop | null = null;
  texts: Phaser.GameObjects.Text[] = [];
  barkText: Phaser.GameObjects.Text | null = null;
  barkWho: Companion | null = null;
  barkCd = 0;
  hurtBarked = false;
  hintsShown = new Set<string>();
  baseZoom = 1;

  constructor() { super('game'); }

  preload() {
    const anim = ['bearer', 'husk', 'warden', 'seeker', 'bellkeeper-0', 'bellkeeper-1'];
    for (const a of anim) this.load.atlas(a, `art/anim/${a}.webp`, `art/anim/${a}.json`);
    for (const t of ['ashen-stacks', 'drowned-belfry', 'lantern-ossuary', 'hollow-archive', 'bronze-hours', 'glasswind-steps'])
      for (const v of ['clean', 'wear-a', 'wear-b']) this.load.image(`${t}-${v}`, `art/tiles/${t}-${v}.webp`);
    this.load.image('pillar', 'art/pillar.webp');
    this.load.json('hands', 'art/anim/bearer.hands.json');
    const bar = document.getElementById('load-fill');
    this.load.on('progress', (p: number) => { if (bar) bar.style.width = `${Math.round(p * 100)}%`; });
  }

  create() {
    document.getElementById('loading')?.remove();
    platform.loaded();
    this.bank = new AnimBank(this);
    this.gGround = this.add.graphics().setDepth(-450);
    this.gDust = this.add.graphics().setDepth(90000);
    this.gFx = this.add.graphics().setDepth(80000).setBlendMode(Phaser.BlendModes.ADD);
    this.gBlade = this.add.graphics().setDepth(1);
    this.save = loadLocal() || freshSave();
    audio.setVolumes(this.save.settings.volume, this.save.settings.music);
    this.scale.on('resize', () => this.fitCamera());
    this.fitCamera();
    this.setupPointer();
    ui.onAnyOpen = (open) => { if (open) this.closeWheel(); };
    this.buildHub();
    this.mode = 'title';
    ui.hudVisible(false);
    ui.setTouchMode('off');
    menus.showTitle(this);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'room' && !ui.isOpen) this.openPause(); });
  }

  // ---------------------------------------------------------------- camera and pointer
  fitCamera() {
    const w = this.scale.width, h = this.scale.height;
    // Portrait phones: show less of the room so the hero and enemies stay readable (camera follows the player).
    this.baseZoom = h > w ? clamp(Math.min(w / 620, h / 900), 0.7, 1.7) : clamp(Math.min(w / 1100, h / 640), 0.48, 1.7);
    if (PHOTO) this.baseZoom *= 1.35; // preview-only: tighter framing for store images
    this.cameras.main.setZoom(this.baseZoom);
  }

  screenToWorld(px: number, py: number) {
    const p = this.cameras.main.getWorldPoint(px, py);
    // invert iso: sx = x - y, sy = (x + y) / 2
    return { x: p.y + p.x / 2, y: p.y - p.x / 2 };
  }

  setupPointer() {
    this.input.mouse?.disableContextMenu();
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch && input.device !== 'pad') { input.device = 'mouse'; this.mouseAimT = 4000; }
      this.pointerWorld = this.screenToWorld(p.x, p.y);
      if (this.aiming && this.aimDrawing) this.extendAim(this.pointerWorld.x, this.pointerWorld.y);
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      audio.unlock();
      this.pointerWorld = this.screenToWorld(p.x, p.y);
      if (this.aiming) {
        this.aimDrawing = true;
        this.aimPath = [[this.player.x, this.player.y]];
        this.extendAim(this.pointerWorld.x, this.pointerWorld.y);
        return;
      }
      if (p.wasTouch) return; // touch uses on-screen buttons
      input.device = 'mouse'; this.mouseAimT = 4000;
      if (this.mode === 'hub') { if (p.leftButtonDown()) input.press('interact'); return; }
      if (p.rightButtonDown()) input.press('heavy'); else input.press('light');
    });
    this.input.on('pointerup', () => {
      if (this.aiming && this.aimDrawing) { this.aimDrawing = false; this.executeCut(); }
    });
  }

  // ---------------------------------------------------------------- world building
  clearWorld() {
    this.world.forEach((o) => o.destroy());
    this.world = [];
    this.player?.destroy();
    this.companions.forEach((c) => c.destroy()); this.companions = [];
    this.enemies.forEach((e) => e.destroy()); this.enemies = [];
    this.projs = []; this.marks = []; this.patches = []; this.pickups = []; this.fx = []; this.pillars = []; this.props = [];
    this.texts.forEach((t) => t.destroy()); this.texts = [];
    this.barkText?.destroy(); this.barkText = null; this.barkWho = null; this.hurtBarked = false; this.barkCd = 0;
    this.gGround.clear(); this.gFx.clear(); this.gBlade.clear();
  }

  addTiles(tileSet: string, w: number, h: number, tint: number) {
    const nx = Math.round(w / TILE), ny = Math.round(h / TILE);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const cx = (i + 0.5) * TILE, cy = (j + 0.5) * TILE;
      const hsh = ((i * 73856093) ^ (j * 19349663)) >>> 0;
      const v = hsh % 7 === 0 ? 'wear-b' : hsh % 3 === 0 ? 'wear-a' : 'clean';
      const img = this.add.image(isoX(cx, cy), isoY(cx, cy), `${tileSet}-${v}`).setDepth(-1000).setTint(tint);
      this.world.push(img);
    }
  }

  /** Back walls along the two far edges, so each place reads as an enclosed room. */
  addWalls(w: number, h: number, top: number, side: number, height = 150, accent?: number) {
    const g = this.add.graphics().setDepth(-950);
    const P = (x: number, y: number, up = 0) => new Phaser.Math.Vector2(isoX(x, y), isoY(x, y) - up);
    // wall along y = 0 (upper right) and x = 0 (upper left)
    g.fillStyle(side, 1);
    g.fillPoints([P(0, 0), P(w, 0), P(w, 0, height), P(0, 0, height)], true);
    g.fillStyle(top, 1);
    g.fillPoints([P(0, 0), P(0, h), P(0, h, height), P(0, 0, height)], true);
    // arches / bays
    g.lineStyle(2, 0x000000, 0.25);
    for (let x = TILE; x < w; x += TILE * 2) { const a = P(x, 0), b = P(x, 0, height); g.lineBetween(a.x, a.y, b.x, b.y); }
    for (let y = TILE; y < h; y += TILE * 2) { const a = P(0, y), b = P(0, y, height); g.lineBetween(a.x, a.y, b.x, b.y); }
    if (accent !== undefined) {
      g.lineStyle(3, accent, 0.35);
      g.lineBetween(P(0, 0, height).x, P(0, 0, height).y, P(w, 0, height).x, P(w, 0, height).y);
      g.lineBetween(P(0, 0, height).x, P(0, 0, height).y, P(0, h, height).x, P(0, h, height).y);
    }
    // a soft floor edge on the near sides
    g.lineStyle(2, 0x000000, 0.35);
    g.lineBetween(P(w, 0).x, P(w, 0).y, P(w, h).x, P(w, h).y);
    g.lineBetween(P(0, h).x, P(0, h).y, P(w, h).x, P(w, h).y);
    this.world.push(g);
    return g;
  }

  /** An isometric box: world rect (x, y, w, d) raised `hgt` screen pixels. */
  box(x: number, y: number, w: number, d: number, hgt: number, top: number, left: number, right: number, depthBias = 0) {
    const g = this.add.graphics();
    const P = (px: number, py: number, up = 0) => new Phaser.Math.Vector2(isoX(px, py), isoY(px, py) - up);
    g.fillStyle(left, 1); g.fillPoints([P(x, y + d), P(x + w, y + d), P(x + w, y + d, hgt), P(x, y + d, hgt)], true);
    g.fillStyle(right, 1); g.fillPoints([P(x + w, y), P(x + w, y + d), P(x + w, y + d, hgt), P(x + w, y, hgt)], true);
    g.fillStyle(top, 1); g.fillPoints([P(x, y, hgt), P(x + w, y, hgt), P(x + w, y + d, hgt), P(x, y + d, hgt)], true);
    g.setDepth(isoY(x + w, y + d) - 4 + depthBias);
    this.world.push(g);
    return g;
  }

  glow(x: number, y: number, r: number, color: number, alpha: number, up = 0) {
    const e = this.add.ellipse(isoX(x, y), isoY(x, y) - up, r * 2 * SQ2, r * SQ2, color, alpha).setBlendMode(Phaser.BlendModes.ADD).setDepth(-300);
    this.world.push(e);
    return e;
  }

  spawnPlayer(x: number, y: number) {
    this.player = new Actor(this, this.bank, 'bearer', x, y, PLAYER.radius, this.ps.maxHp, 0.5, 0.7);
    this.player.dir = 'NE';
    this.player.play('idle', { force: true });
    this.cameras.main.centerOn(isoX(x, y), isoY(x, y) - 30);
  }

  spawnCompanions(ids: CompanionId[], x: number, y: number) {
    ids.forEach((id, i) => {
      const c = new Companion(this, this.bank, COMPANIONS[id], x + (i ? 40 : -40), y + 30, i);
      c.dir = 'NE'; c.play('idle', { force: true });
      this.companions.push(c);
    });
  }

  buildHub() {
    this.clearWorld();
    this.mode = 'hub';
    this.W = 720; this.H = 720;
    this.addTiles('hollow-archive', this.W, this.H, 0xd8d4e8);
    this.addWalls(this.W, this.H, 0x1a1d38, 0x22264a, 190, 0xc98d4b);
    const lit = lanternsLit(this.save);
    // Shelves along both back walls; one light per three fragments ever recovered.
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const sx = 60 + i * 160;
      this.box(sx, 6, 120, 34, 120, 0x2c2a3e, 0x1d1b2b, 0x252338);
      for (let k = 0; k < 3; k++) { const on = n++ < lit; this.glow(sx + 20 + k * 40, 26, 8, on ? 0xf0c26a : 0x30355a, on ? 0.75 : 0.25, 70 + (k % 2) * 26); }
    }
    for (let i = 0; i < 4; i++) {
      const sy = 60 + i * 160;
      this.box(6, sy, 34, 120, 120, 0x2c2a3e, 0x1d1b2b, 0x252338);
      for (let k = 0; k < 3; k++) { const on = n++ < lit; this.glow(26, sy + 20 + k * 40, 8, on ? 0x7ff3ff : 0x30355a, on ? 0.6 : 0.25, 70 + (k % 2) * 26); }
    }
    // Map table
    this.box(300, 220, 120, 80, 34, 0x3a3150, 0x241f34, 0x2e2842);
    this.glow(360, 260, 46, 0x7ff3ff, 0.18, 36);
    // Hearth
    this.box(335, 445, 50, 50, 22, 0x4a3a32, 0x2c221e, 0x3a2d27);
    const fire = this.glow(360, 470, 70, 0xff9a4a, 0.28, 10);
    this.tweens.add({ targets: fire, alpha: { from: 0.2, to: 0.34 }, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.glow(360, 470, 18, 0xffd08a, 0.6, 30);
    // Sync stone (not in the CrazyGames build, where the platform keeps the save)
    if (!CG) {
      this.box(600, 560, 34, 34, 90, 0x3d4a66, 0x232c42, 0x2f3a55);
      const st = this.glow(617, 577, 30, 0x7ff3ff, 0.25, 96);
      this.tweens.add({ targets: st, alpha: { from: 0.12, to: 0.32 }, duration: 1800, yoyo: true, repeat: -1 });
    }
    // Pillars for the bigger hall.
    for (const [px, py] of [[180, 180], [540, 180], [180, 540]]) this.addPillar(px, py);
    this.props = [
      { id: 'map', x: 360, y: 260, label: 'The Map Table' },
      { id: 'hearth', x: 360, y: 470, label: 'The Hearth' },
      { id: 'shelves', x: 110, y: 110, label: 'The Shelves' },
      ...(CG ? [] : [{ id: 'stone' as const, x: 617, y: 577, label: 'The Sync Stone' }]),
    ];
    // colliders for the props
    this.pillars.push({ x: 360, y: 260, r: 62 }, { x: 360, y: 470, r: 34 });
    if (!CG) this.pillars.push({ x: 617, y: 577, r: 26 });
    this.computeStats(null);
    this.spawnPlayer(380, 640);
    const party = availableCompanions(this.save);
    party.forEach((id, i) => {
      const c = new Companion(this, this.bank, COMPANIONS[id], 300 + i * 120, 520 + (i % 2) * 20, i);
      c.dir = i === 0 ? 'NE' : 'NW'; c.play('idle', { force: true });
      this.companions.push(c);
    });
    this.initDust('archive');
    audio.setPlace('archive');
    ui.setTouchMode('hub');
    if (this.save.expeditions + this.save.deaths > 0) this.bark('home', 0.6, undefined, 1500);
  }

  addPillar(x: number, y: number) {
    const img = this.add.image(isoX(x, y), isoY(x, y) + 6, 'pillar').setOrigin(0.5, 0.92).setScale(0.62).setDepth(isoY(x, y));
    this.world.push(img);
    this.pillars.push({ x, y, r: 24 });
  }

  buildRoom() {
    const run = this.run!;
    const biome = BIOMES[run.offer.biome];
    this.clearWorld();
    this.mode = 'room';
    this.W = ROOM_SIZE; this.H = ROOM_SIZE;
    const state = regionState(this.save, biome.id);
    const tint = state === 'lost' ? 0x9298a8 : state === 'thriving' ? 0xfff4e6 : 0xd6dae6;
    const guardianRoom = run.room === ROOMS_PER_EXPEDITION;
    this.addTiles(guardianRoom && biome.id === 'belfry' ? 'bronze-hours' : biome.tile, this.W, this.H, tint);
    const wallTop = biome.id === 'ashen' ? 0x2a1e1c : biome.id === 'belfry' ? 0x13243a : 0x2a2618;
    const wallSide = biome.id === 'ashen' ? 0x352421 : biome.id === 'belfry' ? 0x182c46 : 0x342f1f;
    this.addWalls(this.W, this.H, wallTop, wallSide, 150, biome.accent);
    // Door on the far wall.
    this.door = { x: this.W / 2, y: 0 };
    const doorG = this.add.graphics().setDepth(-940);
    const P = (x: number, y: number, up = 0) => new Phaser.Math.Vector2(isoX(x, y), isoY(x, y) - up);
    doorG.fillStyle(0x05060c, 1);
    doorG.fillPoints([P(this.W / 2 - 46, 0), P(this.W / 2 + 46, 0), P(this.W / 2 + 46, 0, 110), P(this.W / 2, 0, 135), P(this.W / 2 - 46, 0, 110)], true);
    this.world.push(doorG);
    (this as any).doorGlow = this.glow(this.W / 2, 18, 40, biome.accent, 0.0, 20);
    // Pillars
    const r = rng(this.save.createdAt + this.save.expeditions * 31 + run.room * 7);
    const layouts = [
      [[140, 140], [420, 420]], [[140, 420], [420, 140]], [[280, 160], [160, 380], [400, 380]],
      [[150, 280], [410, 280]], [[200, 200], [360, 200], [200, 360], [360, 360]], [[120, 300], [300, 120]],
    ];
    if (!guardianRoom) for (const [x, y] of layouts[Math.floor(r() * layouts.length)]) this.addPillar(x, y);
    this.computeStats(run.meal);
    this.spawnPlayer(this.W / 2, this.H - 50);
    this.spawnCompanions(run.offer && this.save.party.filter((c) => availableCompanions(this.save).includes(c)), this.W / 2, this.H - 60);
    this.player.hp = (this as any).carryHp ?? this.ps.maxHp;
    this.ward = this.ps.ward;
    run.cleared = false; run.doorOpen = false; run.wave = 0; run.echoSpot = null; run.guardian = null;
    if (guardianRoom) {
      run.waves = [];
      this.time.delayedCall(900, () => this.spawnGuardian());
      audio.setPlace('guardian');
    } else {
      this.bark('start', run.room === 0 ? 1 : 0.35, undefined, 1200);
      run.waves = this.planWaves(run);
      run.pending = 1;
      this.time.delayedCall(500, () => { if (this.run !== run) return; run.pending -= 1; this.spawnWave(); });
      audio.setPlace(biome.id);
    }
    run.tollT = 9000;
    this.patches = [];
    if (run.offer.mod === 'ember-wind') for (let i = 0; i < 2; i++) this.patches.push({ x: 120 + r() * 320, y: 120 + r() * 320, vx: (r() - 0.5) * 50, vy: (r() - 0.5) * 50, r: 46, tick: 0 });
    this.initDust(biome.id);
    ui.setTouchMode('run');
    this.showRoomHints();
  }

  // ---------------------------------------------------------------- stats
  computeStats(meal: Recipe | null) {
    const s = this.save;
    const r = (id: any) => skillRank(s, id);
    const mv = (b: string) => (meal && meal.buff === b ? meal.value : 0);
    const mod = this.run?.offer.mod;
    this.ps = {
      maxHp: PLAYER.baseMaxHp + 25 * r('iron-resolve') + 4 * (s.level - 1) + mv('hp'),
      dmgMul: (1 + 0.04 * (s.level - 1)) * (1 + mv('damage')),
      focusMul: (1 + 0.2 * r('steady-focus')) * (1 + mv('focus')) * (mod === 'glass-silence' ? 2 : 1),
      dodgeCd: PLAYER.dodge.cooldown / (1 + mv('dodge')),
      pulseCd: PLAYER.pulse.cooldown / (1 + mv('pulse')),
      companionHeal: 1 + mv('companionHeal'),
      breakMul: 1 + mv('break'),
      ward: mv('ward'),
      xpMul: (1 + mv('xp')) * (mod === 'swift-grief' ? 1.25 : 1),
      fragMul: (1 + mv('fragments')) * (mod === 'hollow-dead' ? 1.4 : 1),
      speedMul: mod === 'rising-water' ? 0.9 : 1,
    };
  }

  get stance(): StanceId { return this.save.stance; }

  // ---------------------------------------------------------------- expedition flow
  makeOffers(): Offer[] {
    if (cheat('trust')) for (const st of Object.values(this.save.companions)) if (st.joined && !st.ended) st.trust = Math.max(st.trust, 6);
    const s = this.save;
    const r = rng(s.createdAt % 100000 + s.expeditions * 7919 + s.deaths * 131);
    const mods = MODIFIERS.slice();
    return BIOME_IDS.map((b) => {
      const mod = mods.splice(Math.floor(r() * mods.length), 1)[0];
      const tier = tierFor(s) + (regionState(s, b) === 'lost' ? 1 : 0);
      return { biome: b, mod: mod.id, echo: nextEcho(s, b), danger: tier + mod.danger, tier };
    });
  }

  startExpedition(offer: Offer) {
    const s = this.save;
    const meal = s.meal ? RECIPES.find((m) => m.id === s.meal) || null : null;
    s.meal = null;
    saveLocal(s);
    this.run = {
      offer, room: cheat('boss') ? ROOMS_PER_EXPEDITION : cheat('echo') ? 1 : 0, xp: 0, fragments: 0, ingredients: {}, meal, echoDone: false, waves: [], wave: 0,
      cleared: false, doorOpen: false, kills: 0, tollT: 9000, endT: 0, ended: false, echoSpot: null, guardian: null, pending: 0,
    };
    (this as any).carryHp = undefined;
    this.focus = 0; this.duo = 0; this.pulseCd = 0; this.dodgeCd = 0;
    this.transition(() => {
      this.buildRoom();
      ui.hudVisible(true);
      ui.banner(BIOMES[offer.biome].name, `${modById(offer.mod).name}. ${modById(offer.mod).text}`);
    });
  }

  transition(fn: () => void) {
    ui.fade(true);
    this.paused = true;
    setTimeout(() => { fn(); this.paused = false; setTimeout(() => ui.fade(false), 60); }, 420);
  }

  planWaves(run: Run): EnemyKind[][] {
    const r = rng(this.save.createdAt + this.save.expeditions * 101 + run.room * 13);
    const tier = run.offer.tier;
    const b = run.offer.biome;
    const w: Record<string, number> = b === 'ashen' ? { husk: 5, seeker: 2, warden: 1 } : b === 'belfry' ? { husk: 3, seeker: 4, warden: 1 } : { husk: 3, seeker: 2, warden: 3 };
    if (run.offer.mod === 'ashfall') w.husk *= 2;
    if (run.offer.mod === 'rising-water') w.seeker *= 2;
    const waves: EnemyKind[][] = [];
    const nWaves = run.room === 0 ? 1 : 2;
    for (let i = 0; i < nWaves; i++) {
      let budget = 2.5 + tier * 0.9 + run.room * 1.1 + i * 0.8;
      const wave: EnemyKind[] = [];
      if (run.offer.mod === 'wardens-vigil' && i === 0) { wave.push('warden'); budget -= 3; }
      const firstEver = this.save.expeditions === 0 && run.room === 0;
      while (budget >= 1 && wave.length < 7) {
        let kind: EnemyKind;
        if (firstEver) kind = 'husk';
        else {
          const total = Object.values(w).reduce((a, c) => a + c, 0);
          let x = r() * total; kind = 'husk';
          for (const [k, v] of Object.entries(w)) { x -= v; if (x <= 0) { kind = k as EnemyKind; break; } }
        }
        const cost = THREAT[kind] || 1;
        if (cost > budget) { if (budget >= 1) { wave.push('husk'); budget -= 1; } continue; }
        wave.push(kind); budget -= cost;
      }
      waves.push(wave);
    }
    return waves;
  }

  enemyMuls() {
    const t = this.run!.offer.tier;
    const mod = this.run!.offer.mod;
    return {
      hp: (1 + 0.15 * (t - 1)) * (mod === 'hollow-dead' ? 1.2 : 1) * (this.save.settings.assist ? 0.85 : 1),
      dmg: 1 + 0.07 * (t - 1),
      spd: mod === 'swift-grief' ? 1.15 : 1,
    };
  }

  spawnEnemy(kind: EnemyKind, x?: number, y?: number) {
    const m = this.enemyMuls();
    let px = x, py = y;
    if (px === undefined || py === undefined) {
      for (let tries = 0; tries < 30; tries++) {
        px = 60 + Math.random() * (this.W - 120); py = 60 + Math.random() * (this.H - 180);
        if (dist(px, py, this.player.x, this.player.y) > 220 && !this.pillars.some((p) => dist(px!, py!, p.x, p.y) < p.r + 30)) break;
      }
    }
    const e = new Enemy(this, this.bank, ENEMIES[kind], px!, py!, m.hp, m.dmg, m.spd);
    e.dir = 'SW';
    e.play('idle', { force: true });
    this.enemies.push(e);
    this.fx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, life: 700, color: 0x6a5aa0, r: 50 });
    return e;
  }

  spawnWave() {
    const run = this.run!;
    const wave = run.waves[run.wave];
    if (!wave) return;
    run.pending += wave.length;
    const room = run.room;
    wave.forEach((k, i) => this.time.delayedCall(i * 140, () => { if (this.mode === 'room' && this.run === run && run.room === room) { run.pending -= 1; this.spawnEnemy(k); } }));
  }

  spawnGuardian() {
    const run = this.run!;
    const kind = BIOMES[run.offer.biome].guardian;
    const g = this.spawnEnemy(kind, this.W / 2, this.H / 2 - 60);
    g.spawnT = 1400;
    run.guardian = g;
    ui.banner(ENEMIES[kind].name, kind === 'bellkeeper' ? 'It has kept the hours alone for a very long time.' : kind === 'mourner' ? 'She never left the graveside.' : 'It still guards the gate.');
    audio.sfx('toll');
    this.bark('guardian', 1, undefined, 1600);
  }

  // ---------------------------------------------------------------- main loop
  update(_t: number, deltaMs: number) {
    const dtReal = Math.min(deltaMs, 50);
    if (this.barkCd > 0) this.barkCd -= dtReal;
    if (this.barkText && this.barkWho) this.barkText.setPosition(isoX(this.barkWho.x, this.barkWho.y), isoY(this.barkWho.x, this.barkWho.y) - 92);
    input.update();
    audio.tick(dtReal);
    platform.setPlaying(this.mode !== 'title' && !!this.player && !this.paused && !ui.isOpen);
    if (this.mode === 'title' || !this.player) { this.drawDust(dtReal); return; }
    if (this.paused || ui.isOpen) {
      this.anims.globalTimeScale = this.mode === 'hub' ? 1 : 0;
      this.drawDust(0);
      this.updateCamera(dtReal);
      if (!ui.isOpen) input.clearPresses();
      return;
    }
    if (input.take('pause')) { this.openPause(); return; }

    // time scale: wheel and focus aiming slow the world
    let ts = 1;
    if (this.slowT > 0) { this.slowT -= dtReal; ts = this.slowTo; }
    if (this.wheelOpen) ts = 0.15;
    if (this.aiming) ts = 0.1;
    if (this.hitStopT > 0) { this.hitStopT -= dtReal; ts = Math.min(ts, 0.05); }
    this.timeScale = ts;
    this.anims.globalTimeScale = ts;
    this.tweens.timeScale = 1;
    const dt = dtReal * ts;

    if (this.mode === 'hub') this.updateHub(dtReal);
    else this.updateRoom(dt, dtReal);

    this.drawDust(dt);
    this.updateCamera(dtReal);
    this.updateHud();
    if (DEBUG && !PHOTO) this.drawDebug();
  }

  drawDebug() {
    let el = document.getElementById('dbg');
    if (!el) { el = document.createElement('pre'); el.id = 'dbg'; el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:6px 8px;font:11px monospace;color:#9ff;background:rgba(0,0,0,.7);pointer-events:none;white-space:pre'; document.body.appendChild(el); }
    const r = this.run;
    const en = this.enemies.map((e) => `${e.kind}${e.dead ? '†' : ''}${e.spawnT > 0 ? '~' : ''}${e.finisher ? '!' : ''}@${Math.round(e.x)},${Math.round(e.y)} hp${Math.round(e.hp)} ${e.state}`).join('\n  ');
    el.textContent = `${platform.debug} mode ${this.mode} paused ${this.paused} ui ${ui.isOpen} ts ${this.timeScale.toFixed(2)} fps ${Math.round(this.game.loop.actualFps)}\n` +
      (r ? `room ${r.room} wave ${r.wave}/${r.waves.length} pending ${r.pending} cleared ${r.cleared} door ${r.doorOpen} ended ${r.ended} kills ${r.kills}\n` : '') +
      `player ${Math.round(this.player?.x ?? 0)},${Math.round(this.player?.y ?? 0)} ${this.player?.state} hp ${Math.round(this.player?.hp ?? 0)}\nenemies ${this.enemies.length}\n  ${en}`;
  }

  updateCamera(dtReal: number) {
    if (!this.player) return;
    const cam = this.cameras.main;
    const tx = isoX(this.player.x, this.player.y), ty = isoY(this.player.x, this.player.y) - 30;
    const k = 1 - Math.pow(0.001, dtReal / 1000);
    const cx = cam.midPoint.x + (tx - cam.midPoint.x) * k * 2.2;
    const cy = cam.midPoint.y + (ty - cam.midPoint.y) * k * 2.2;
    cam.centerOn(cx, cy);
  }

  // ---------------------------------------------------------------- hub
  updateHub(dt: number) {
    this.movePlayer(dt, 1);
    // Companions idle around the hearth and glance at you.
    for (const c of this.companions) { c.face(this.player.x - c.x, this.player.y - c.y, 30); c.play('idle'); c.sync(); }
    let near: Prop | null = null; let best = 115;
    for (const p of this.props) { const d = dist(p.x, p.y, this.player.x, this.player.y); if (d < best + (p.id === 'map' ? 40 : 0)) { best = d; near = p; } }
    this.nearProp = near;
    const verb = input.device === 'touch' ? 'Tap Use' : input.device === 'pad' ? 'Press A' : 'Press E';
    ui.prompt(near ? `${verb}: ${near.label}` : null);
    const use = input.take('interact') || input.take('light') || input.take('heavy') || input.take('confirm');
    input.clearPresses();
    if (use && near) this.useProp(near);
    this.drawGround(0);
  }

  useProp(p: Prop) {
    ui.prompt(null);
    audio.sfx('confirm');
    if (p.id === 'map') menus.openMapTable(this);
    if (p.id === 'hearth') menus.openHearth(this);
    if (p.id === 'shelves') menus.openShelves(this);
    if (p.id === 'stone') menus.openSyncStone(this);
  }

  enterHub(after?: () => void) {
    this.transition(() => {
      this.run = null;
      this.buildHub();
      ui.hudVisible(false);
      this.time.delayedCall(300, () => after?.());
    });
  }

  // ---------------------------------------------------------------- movement and collisions
  movePlayer(dt: number, speedMul: number) {
    const p = this.player;
    const mx = input.move.x, my = input.move.y;
    // screen intent -> world vector
    let wx = my + mx / 2, wy = my - mx / 2;
    const len = Math.hypot(wx, wy);
    const mag = Math.min(1, Math.hypot(mx, my));
    if (len > 0.001) { wx = (wx / len) * mag; wy = (wy / len) * mag; }
    const sp = PLAYER.speed * speedMul * this.ps.speedMul;
    p.vx = wx * sp; p.vy = wy * sp;
    p.x += (p.vx * dt) / 1000; p.y += (p.vy * dt) / 1000;
    if (mag > 0.1) { p.face(wx, wy); p.play('move'); } else p.play('idle');
    this.collide(p);
    p.sync();
  }

  collide(a: Actor) {
    for (const pl of this.pillars) {
      const d = dist(a.x, a.y, pl.x, pl.y), min = a.r + pl.r;
      if (d < min && d > 0.001) { a.x = pl.x + ((a.x - pl.x) / d) * min; a.y = pl.y + ((a.y - pl.y) / d) * min; }
    }
    a.x = clamp(a.x, a.r + 4, this.W - a.r - 4);
    a.y = clamp(a.y, a.r + 4, this.H - a.r - 4);
  }

  separate() {
    const all: Actor[] = [this.player, ...this.companions.filter((c) => c.downT <= 0), ...this.enemies.filter((e) => !e.dead && e.spawnT <= 0)];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const d = dist(a.x, a.y, b.x, b.y), min = a.r + b.r;
      if (d < min && d > 0.001) {
        const push = (min - d) / 2, nx = (b.x - a.x) / d, ny = (b.y - a.y) / d;
        const wa = a === this.player && this.player.state === 'dodge' ? 0 : 1;
        a.x -= nx * push * wa; a.y -= ny * push * wa; b.x += nx * push; b.y += ny * push;
      }
    }
  }

  // ---------------------------------------------------------------- room update
  updateRoom(dt: number, dtReal: number) {
    const run = this.run!;
    const p = this.player;
    if (this.wheelOpen) this.updateWheel();
    else if (input.take('wheel') && !this.aiming && p.state !== 'dead') this.openWheel();
    if (this.aiming) {
      this.aimT -= dtReal;
      if (input.take('focus') || input.take('confirm') || input.take('light')) this.executeCut();
      else if (this.aimT <= 0) this.executeCut();
    }
    this.updatePlayer(dt);
    this.updateCompanions(dt);
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.separate();
    for (const a of [p, ...this.companions, ...this.enemies]) { if (a !== p) this.collide(a); a.sync(); a.tickFlash(dt); }
    p.sync();
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updatePickups(dt);
    // remove the dead after their fall
    this.enemies = this.enemies.filter((e) => {
      if (e.dead && e.stateT > 1100) { e.destroy(); return false; }
      return true;
    });
    this.checkRoomFlow(dt);
    this.drawGround(dt);
    this.drawBlade();
    this.updateFx(dt);
    if (this.mouseAimT > 0) this.mouseAimT -= dtReal;
  }

  aimTarget(): { x: number; y: number } | null {
    const p = this.player;
    if (input.device === 'mouse' && this.mouseAimT > 0 && this.pointerWorld) return this.pointerWorld;
    if (input.device === 'pad' && Math.hypot(input.padAim.x, input.padAim.y) > 0.4) {
      const sx = input.padAim.x, sy = input.padAim.y;
      return { x: p.x + (sy + sx / 2) * 100, y: p.y + (sy - sx / 2) * 100 };
    }
    // nearest live enemy, preferring the one in front
    let best: Enemy | null = null; let bs = Infinity;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > 220) continue;
      const score = d + angleDiff(angleTo(p.x, p.y, e.x, e.y), p.aim) * 60;
      if (score < bs) { bs = score; best = e; }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  updatePlayer(dt: number) {
    const p = this.player;
    p.stateT += dt;
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.pulseCd = Math.max(0, this.pulseCd - dt);
    this.graceT = Math.max(0, this.graceT - dt);
    this.iframeT = Math.max(0, this.iframeT - dt);
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    if (this.bufferT > 0) this.bufferT -= dt; else this.buffered = null;
    if (p.state === 'dead') { this.collide(p); return; }

    // stance switching
    for (const [k, st] of [['stance1', 'vanguard'], ['stance2', 'bulwark'], ['stance3', 'tending']] as const) if (input.take(k)) this.setStance(st);
    if (input.take('duo')) this.tryDuo();

    // read presses into a small buffer so a tap during recovery still lands
    for (const a of ['light', 'heavy', 'dodge', 'pulse', 'focus'] as const) if (input.take(a)) { this.buffered = a; this.bufferT = 180; }

    const busy = ['light', 'heavy', 'pulse', 'dodge', 'hurt'].includes(p.state);
    const canAct = !busy || (p.state === 'light' && p.stateT > PLAYER.light.windup + PLAYER.light.active) || (p.state === 'hurt' && p.stateT > 180);
    if (canAct && this.buffered && !this.aiming) {
      const b = this.buffered; this.buffered = null;
      if (b === 'dodge' && this.dodgeCd <= 0) this.startDodge();
      else if (b === 'light') this.startAttack('light');
      else if (b === 'heavy') this.startAttack('heavy');
      else if (b === 'pulse') this.startPulse();
      else if (b === 'focus') this.startAim();
    } else if (busy && this.buffered === 'dodge' && this.dodgeCd <= 0 && p.state !== 'hurt' && p.stateT > 60) {
      // dodge cancels attacks after their first moment
      this.buffered = null; this.startDodge();
    }

    if (p.state === 'idle' || p.state === 'move') {
      this.movePlayer(dt, 1);
      p.state = Math.hypot(input.move.x, input.move.y) > 0.1 ? 'move' : 'idle';
    } else if (p.state === 'light' || p.state === 'heavy') this.tickAttack(dt);
    else if (p.state === 'pulse') this.tickPulse(dt);
    else if (p.state === 'dodge') {
      const spd = PLAYER.dodge.speed;
      p.x += (this.dodgeDir.x * spd * dt) / 1000; p.y += (this.dodgeDir.y * spd * dt) / 1000;
      this.collide(p);
      if (p.stateT >= PLAYER.dodge.duration) { p.setState('idle'); }
    } else if (p.state === 'hurt') { if (p.stateT > 220) p.setState('idle'); }

    // Tending stance: companions mend you.
    if (this.stance === 'tending' && this.companions.some((c) => c.downT <= 0)) {
      this.regenT += dt;
      if (this.regenT > 500) { this.regenT = 0; this.heal(1.4 * this.ps.companionHeal * this.companions.filter((c) => c.downT <= 0).length, false); }
    }
  }

  setStance(st: StanceId) {
    if (this.save.stance === st) return;
    this.save.stance = st;
    const s = STANCES.find((x) => x.id === st)!;
    ui.toast(`${s.name}: ${s.desc}`, 2600);
    audio.sfx('confirm');
  }

  attackSpec(kind: 'light' | 'heavy') { return kind === 'light' ? PLAYER.light : PLAYER.heavy; }

  startAttack(kind: 'light' | 'heavy') {
    const p = this.player;
    const t = this.aimTarget();
    if (t) p.face(t.x - p.x, t.y - p.y, 0);
    else if (Math.hypot(input.move.x, input.move.y) > 0.2) { const mx = input.move.x, my = input.move.y; p.face(my + mx / 2, my - mx / 2, 0); }
    p.setState(kind);
    this.atkHitDone = false;
    const spec = this.attackSpec(kind);
    p.play(kind, { duration: spec.windup + spec.active + spec.recovery, force: true });
    audio.sfx(kind === 'light' ? 'swing' : 'heavy');
    if (kind === 'light') { this.combo++; this.comboT = 900; }
  }

  tickAttack(dt: number) {
    const p = this.player;
    const kind = p.state as 'light' | 'heavy';
    const spec = this.attackSpec(kind);
    // lunge during windup and active
    if (p.stateT < spec.windup + spec.active) {
      const t = this.aimTarget();
      let lunge = spec.lunge;
      if (t) lunge = Math.min(lunge, Math.max(0, dist(p.x, p.y, t.x, t.y) - 34));
      const v = lunge / ((spec.windup + spec.active) / 1000);
      p.x += (Math.cos(p.aim) * v * dt) / 1000; p.y += (Math.sin(p.aim) * v * dt) / 1000;
      this.collide(p);
    }
    if (!this.atkHitDone && p.stateT >= spec.windup) {
      this.atkHitDone = true;
      this.fx.push({ kind: 'arc', x: p.x, y: p.y, t: 0, life: 200, color: kind === 'light' ? 0x7ff3ff : 0xf0c26a, r: spec.range, a: p.aim, arc: spec.arc });
      let hits = 0;
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const d = dist(p.x, p.y, e.x, e.y) - e.r;
        if (d <= spec.range && angleDiff(angleTo(p.x, p.y, e.x, e.y), p.aim) <= spec.arc / 2) {
          this.damageEnemy(e, spec.damage, spec.break, kind, angleTo(p.x, p.y, e.x, e.y));
          hits++;
        }
      }
      if (hits) { this.hitStopT = kind === 'heavy' ? 70 : 35; this.addFocus(kind === 'heavy' ? 6 : 3); this.duo = Math.min(100, this.duo + hits * 2.5); }
      // Split Moment: every third light sends a slash forward
      const sm = skillRank(this.save, 'split-moment');
      if (kind === 'light' && sm && this.combo % 3 === 0) {
        this.projs.push({ x: p.x + Math.cos(p.aim) * 30, y: p.y + Math.sin(p.aim) * 30, vx: Math.cos(p.aim) * 420, vy: Math.sin(p.aim) * 420, r: 18, dmg: 12 * sm, life: 600, owner: 'player' });
      }
    }
    if (p.stateT >= spec.windup + spec.active + spec.recovery) p.setState('idle');
  }

  startDodge() {
    const p = this.player;
    let dx = input.move.y + input.move.x / 2, dy = input.move.y - input.move.x / 2;
    const l = Math.hypot(dx, dy);
    if (l < 0.1) { dx = -Math.cos(p.aim); dy = -Math.sin(p.aim); } else { dx /= l; dy /= l; }
    this.dodgeDir = { x: dx, y: dy };
    const keepAim = p.aim;
    p.face(dx, dy, 0); p.aim = keepAim;
    p.setState('dodge');
    p.play('dodge', { duration: PLAYER.dodge.duration + 60, force: true });
    this.iframeT = PLAYER.dodge.iframes;
    this.dodgeCd = this.ps.dodgeCd;
    audio.sfx('dodge');
    const qp = skillRank(this.save, 'quickened-pulse');
    if (qp) this.pulseCd = Math.max(0, this.pulseCd - 900 * qp);
    const gs = skillRank(this.save, 'glass-step');
    if (gs) {
      const ox = p.x, oy = p.y;
      this.fx.push({ kind: 'ring', x: ox, y: oy, t: 0, life: 380, color: 0xbfe8ff, r: 44 });
      this.time.delayedCall(260, () => {
        for (const e of this.enemies) if (!e.dead && e.spawnT <= 0 && dist(ox, oy, e.x, e.y) < 60 + e.r) this.damageEnemy(e, 14 * gs, 10, 'glass', angleTo(ox, oy, e.x, e.y));
        this.fx.push({ kind: 'spark', x: ox, y: oy, t: 0, life: 300, color: 0xbfe8ff, r: 60 });
      });
    }
  }

  startPulse() {
    if (this.run?.offer.mod === 'glass-silence') { ui.toast('The Glass Silence swallows your pulse.'); return; }
    if (this.pulseCd > 0) return;
    const p = this.player;
    p.setState('pulse');
    this.atkHitDone = false;
    p.play('pulse', { duration: PLAYER.pulse.windup + PLAYER.pulse.active + PLAYER.pulse.recovery, force: true });
    this.pulseCd = this.ps.pulseCd;
  }

  tickPulse(_dt: number) {
    const p = this.player; const sp = PLAYER.pulse;
    if (!this.atkHitDone && p.stateT >= sp.windup) {
      this.atkHitDone = true;
      audio.sfx('pulse');
      this.fx.push({ kind: 'ring', x: p.x, y: p.y, t: 0, life: 420, color: 0x7ff3ff, r: sp.radius });
      const rl = skillRank(this.save, 'returning-light');
      let healed = 0;
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        if (dist(p.x, p.y, e.x, e.y) <= sp.radius + e.r) {
          this.damageEnemy(e, sp.damage, sp.break, 'pulse', angleTo(p.x, p.y, e.x, e.y));
          if (rl && healed < 10 * rl) { this.heal(4); healed += 4; }
          this.addFocus(2);
        }
      }
      for (const pr of this.projs) if (pr.owner === 'enemy' && dist(p.x, p.y, pr.x, pr.y) < sp.radius) pr.life = 0;
    }
    if (p.stateT >= sp.windup + sp.active + sp.recovery) p.setState('idle');
  }

  addFocus(n: number) { this.focus = Math.min(100, this.focus + n * this.ps.focusMul); }

  heal(n: number, show = true) {
    const p = this.player;
    if (p.hp >= this.ps.maxHp) return;
    p.hp = Math.min(this.ps.maxHp, p.hp + n);
    if (show && n >= 3) this.floatText(p.x, p.y, `+${Math.round(n)}`, '#9ff0b0');
  }

  // ---------------------------------------------------------------- focus cut
  startAim() {
    if (this.focus < 50) { ui.toast('Focus is not full enough yet. Land hits and dodge at the last moment to build it.'); return; }
    if (!this.enemies.some((e) => !e.dead && e.spawnT <= 0)) return;
    this.aiming = true; this.aimT = 2200; this.aimPath = []; this.aimDrawing = false;
    audio.sfx('focus');
    ui.setTouchMode('aim');
    if (!this.hintsShown.has('aim')) {
      this.hintsShown.add('aim');
      ui.toast(input.device === 'touch' ? 'Drag a line through your enemies, then lift your finger.' : input.device === 'mouse' ? 'Hold the mouse button and draw a line through enemies. Release to cut.' : 'Press Focus again to cut through the nearest enemies.', 4200);
    }
  }

  extendAim(x: number, y: number) {
    const last = this.aimPath[this.aimPath.length - 1];
    if (!last) { this.aimPath.push([x, y]); return; }
    let total = 0;
    for (let i = 1; i < this.aimPath.length; i++) total += dist(this.aimPath[i - 1][0], this.aimPath[i - 1][1], this.aimPath[i][0], this.aimPath[i][1]);
    if (total > 560) return;
    if (dist(last[0], last[1], x, y) > 18) this.aimPath.push([clamp(x, 20, this.W - 20), clamp(y, 20, this.H - 20)]);
  }

  autoAimPath() {
    const p = this.player;
    const path = [[p.x, p.y]];
    const left = this.enemies.filter((e) => !e.dead && e.spawnT <= 0);
    let cx = p.x, cy = p.y;
    for (let i = 0; i < 4 && left.length; i++) {
      left.sort((a, b) => dist(cx, cy, a.x, a.y) - dist(cx, cy, b.x, b.y));
      const e = left.shift()!;
      if (dist(cx, cy, e.x, e.y) > 300) break;
      const ang = angleTo(cx, cy, e.x, e.y);
      cx = e.x + Math.cos(ang) * (e.r + 24); cy = e.y + Math.sin(ang) * (e.r + 24);
      path.push([clamp(cx, 20, this.W - 20), clamp(cy, 20, this.H - 20)]);
    }
    if (path.length === 1) path.push([p.x + Math.cos(p.aim) * 200, p.y + Math.sin(p.aim) * 200]);
    return path;
  }

  executeCut() {
    if (!this.aiming) return;
    this.aiming = false; this.aimDrawing = false;
    ui.setTouchMode('run');
    const path = this.aimPath.length >= 2 ? this.aimPath : this.autoAimPath();
    this.aimPath = [];
    this.focus = Math.max(0, this.focus - 50);
    const p = this.player;
    const hit = new Set<Enemy>();
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i];
      for (const e of this.enemies) if (!e.dead && e.spawnT <= 0 && distToSegment(e.x, e.y, ax, ay, bx, by) < e.r + 28) hit.add(e);
    }
    const end = path[path.length - 1];
    const ex = clamp(end[0], p.r + 4, this.W - p.r - 4), ey = clamp(end[1], p.r + 4, this.H - p.r - 4);
    this.fx.push({ kind: 'cut', x: p.x, y: p.y, t: 0, life: 700, color: 0x7ff3ff, pts: path.map((q) => [q[0], q[1]]) });
    const ang = angleTo(path[path.length - 2][0], path[path.length - 2][1], ex, ey);
    p.x = ex; p.y = ey; this.collide(p);
    p.face(Math.cos(ang), Math.sin(ang), 0);
    p.setState('light'); this.atkHitDone = true; p.play('light', { duration: 320, force: true });
    this.iframeT = 350;
    audio.sfx('cut');
    if (!this.save.settings.reducedFlash) this.cameras.main.flash(120, 180, 250, 255);
    this.time.delayedCall(140, () => {
      for (const e of hit) this.damageEnemy(e, 45, 55, 'cut', ang);
      if (hit.size) this.hitStopT = 120;
    });
  }

  // ---------------------------------------------------------------- duo tech
  duoName() {
    const c = this.companions.find((x) => x.downT <= 0) || this.companions[0];
    if (!c) return '';
    return c.def.id === 'maren' ? 'Undertow' : c.def.id === 'ivo' ? 'Lantern Tide' : 'True North';
  }

  tryDuo() {
    if (!this.companions.length) { ui.toast('Duo techs need a companion beside you.'); return; }
    if (this.duo < 100) { ui.toast('The duo tech is still charging.'); return; }
    const c = this.companions.find((x) => x.downT <= 0);
    if (!c) { ui.toast('Your companions need a moment to gather themselves.'); return; }
    this.duo = 0;
    const name = this.duoName();
    const p = this.player;
    audio.sfx('duo');
    ui.banner(name, `${this.save.level >= 1 ? 'The Bearer and ' + c.def.name : ''}`, 1400);
    this.slowT = 500; this.slowTo = 0.25;
    const sb = skillRank(this.save, 'shared-breath');
    const R = 210;
    this.fx.push({ kind: 'ring', x: p.x, y: p.y, t: 0, life: 900, color: c.def.tint, r: R });
    this.fx.push({ kind: 'heal', x: p.x, y: p.y, t: 0, life: 900, color: c.def.tint, r: 60 });
    this.time.delayedCall(250, () => {
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0) continue;
        const d = dist(p.x, p.y, e.x, e.y);
        if (d > R + e.r) continue;
        if (c.def.id === 'maren' && !e.def.guardian) { const a = angleTo(e.x, e.y, p.x, p.y); const pull = Math.min(d - 50, 110); e.x += Math.cos(a) * pull; e.y += Math.sin(a) * pull; }
        this.damageEnemy(e, 58, 70, 'duo', angleTo(p.x, p.y, e.x, e.y));
        if (c.def.id === 'ivo') { e.burnT = 4000; e.burnDps = Math.max(e.burnDps, 10); }
        if (c.def.id === 'sela') { e.brokenT = Math.max(e.brokenT, 1200); }
      }
      this.heal(20 + 10 * sb);
    });
  }

  // ---------------------------------------------------------------- command wheel
  wheelOptions() {
    const pulseOff = this.run?.offer.mod === 'glass-silence';
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
    return [
      ...STANCES.map((s) => ({ id: s.id, label: s.name, sub: this.stance === s.id ? 'Current' : s.short, enabled: true, color: hex(s.color), key: s.key })),
      { id: 'focus', label: 'Focus Cut', sub: this.focus >= 50 ? 'Ready' : `${Math.floor(this.focus)} of 50`, enabled: this.focus >= 50, color: '#7ff3ff', key: 'F' },
      { id: 'duo', label: this.duoName() || 'Duo tech', sub: this.companions.length ? (this.duo >= 100 ? 'Ready' : `${Math.floor(this.duo)}%`) : 'Needs a companion', enabled: this.duo >= 100 && this.companions.length > 0, color: '#c9b4ff', key: 'V' },
      { id: 'pulse', label: 'Echo Pulse', sub: pulseOff ? 'Silenced' : this.pulseCd > 0 ? `${Math.ceil(this.pulseCd / 1000)}s` : 'Ready', enabled: !pulseOff && this.pulseCd <= 0, color: '#9ff0ff', key: 'Q' },
    ];
  }

  openWheel() {
    this.wheelOpen = true;
    this.wheelPad = input.device === 'pad' && input.held.has('wheel');
    audio.sfx('ui');
    input.clearPresses();
    ui.openWheel(this.wheelOptions(), (id) => this.pickWheel(id));
    if (!this.hintsShown.has('wheel')) { this.hintsShown.add('wheel'); }
  }

  pickWheel(id: string | null) {
    this.closeWheel();
    if (!id) return;
    if (id === 'vanguard' || id === 'bulwark' || id === 'tending') this.setStance(id);
    else if (id === 'focus') this.startAim();
    else if (id === 'duo') this.tryDuo();
    else if (id === 'pulse') { if (['idle', 'move'].includes(this.player.state)) this.startPulse(); else this.buffered = 'pulse'; this.bufferT = 400; }
  }

  closeWheel() { if (!this.wheelOpen) return; this.wheelOpen = false; ui.closeWheel(); }

  updateWheel() {
    if (input.take('wheel') && !this.wheelPad) { this.closeWheel(); return; }
    if (input.take('pause')) { this.closeWheel(); return; }
    const keyPick: [any, string][] = [['stance1', 'vanguard'], ['stance2', 'bulwark'], ['stance3', 'tending'], ['focus', 'focus'], ['duo', 'duo'], ['pulse', 'pulse']];
    for (const [a, id] of keyPick) if (input.take(a)) { const o = this.wheelOptions().find((x) => x.id === id); if (o?.enabled) this.pickWheel(id); return; }
    if (this.wheelPad) {
      const mx = input.move.x, my = input.move.y;
      const opts = this.wheelOptions();
      if (Math.hypot(mx, my) > 0.5) {
        let a = (Math.atan2(my, mx) * 180) / Math.PI + 90; if (a < 0) a += 360;
        const i = Math.round(a / (360 / opts.length)) % opts.length;
        ui.highlightWheel(i);
      }
      if (!input.held.has('wheel')) {
        const i = ui.wheelHighlight;
        this.pickWheel(i >= 0 && opts[i]?.enabled ? opts[i].id : null);
      }
    }
    input.clearPresses();
  }

  // ---------------------------------------------------------------- damage
  damageEnemy(e: Enemy, base: number, brk: number, source: string, fromAngle: number) {
    if (e.dead) return;
    if (e.finisher) {
      if (source === 'light' || source === 'heavy' || source === 'cut') this.finishGuardian(e);
      return;
    }
    let dmg = base * this.ps.dmgMul * (this.stance === 'vanguard' ? 1.1 : 1);
    let guarded = false;
    if ((e.kind === 'warden' || e.kind === 'lastwarden') && e.brokenT <= 0 && source !== 'burn' && source !== 'duo') {
      const facingDiff = angleDiff(fromAngle + Math.PI, e.aim);
      if (facingDiff < (70 * Math.PI) / 180) { dmg *= 0.3; guarded = true; }
    }
    if (e.brokenT > 0) dmg *= 1.5;
    e.hp -= dmg;
    e.lastHitT = 0;
    if (e.brokenT <= 0) {
      e.brk += brk * this.ps.breakMul * (this.stance === 'vanguard' ? 1.15 : 1);
      if (e.brk >= e.brkMax) this.breakEnemy(e);
    }
    const ember = skillRank(this.save, 'ember-edge');
    if (ember && source !== 'burn') { e.burnT = 3000; e.burnDps = Math.max(e.burnDps, 4 * ember); }
    e.flash(guarded ? 40 : 80);
    if (guarded) { audio.sfx('guard'); e.guardT = 300; e.play('guard', { force: true }); }
    else if (source !== 'burn') audio.sfx(source === 'heavy' || source === 'cut' || source === 'duo' ? 'hitHeavy' : 'hit');
    if (source !== 'burn') this.fx.push({ kind: 'spark', x: e.x, y: e.y, t: 0, life: 220, color: guarded ? 0xbfc8ff : 0xffe2a8, r: 16 });
    if (this.save.settings.showDamage) this.floatText(e.x, e.y, String(Math.round(dmg)), guarded ? '#9aa6d8' : source === 'burn' ? '#ff9a5a' : e.brokenT > 0 ? '#ffd27a' : '#eef3fa');
    // light knockback for small foes
    if (!e.def.poise && source !== 'burn') {
      const kb = source === 'heavy' || source === 'cut' ? 26 : 8;
      e.x += Math.cos(fromAngle) * kb; e.y += Math.sin(fromAngle) * kb;
      if ((source === 'heavy' || source === 'cut') && e.atk && e.state === 'windup') { e.atk = null; e.setState('hurt'); e.play('hurt', { force: true }); }
    }
    if (e.hp <= 0) {
      if (e.def.guardian) {
        e.hp = 0; e.finisher = true; e.atk = null; e.brokenT = 0;
        e.play('hurt', { force: true, repeat: -1 });
        this.slowT = 700; this.slowTo = 0.25;
        ui.banner('It kneels', input.device === 'touch' ? 'Strike to release it.' : 'Strike once more to release it.', 2200);
      } else this.killEnemy(e);
    }
  }

  breakEnemy(e: Enemy) {
    e.brokenT = e.def.guardian ? 3200 : 2500;
    e.brk = e.brkMax;
    e.atk = null;
    e.setState('broken');
    e.play('hurt', { force: true });
    audio.sfx('break');
    this.addFocus(25);
    this.duo = Math.min(100, this.duo + 12);
    this.floatText(e.x, e.y - 10, 'BREAK', '#7ff3ff', 20);
    this.fx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, life: 400, color: 0x7ff3ff, r: e.r + 30 });
    if (!this.hintsShown.has('break')) { this.hintsShown.add('break'); ui.toast('Broken enemies take 50% more damage and cannot act. Their break fills your Focus.', 4200); }
  }

  killEnemy(e: Enemy) {
    e.dead = true; e.atk = null; e.setState('dead');
    e.play('death', { force: true });
    e.shadow.setVisible(false);
    audio.sfx('die');
    const run = this.run!;
    run.kills++;
    run.xp += e.def.xp * this.ps.xpMul;
    const frag = (Math.random() < 0.35 ? 1 : 0) + (e.def.guardian ? 4 : 0);
    if (frag) {
      const n = Math.max(1, Math.round(frag * this.ps.fragMul));
      run.fragments += n;
      this.floatText(e.x, e.y - 20, `+${n} fragment${n > 1 ? 's' : ''}`, '#f0c26a', 13);
      audio.sfx('pickup');
    }
    if (run.offer.mod === 'kind-lanterns' && Math.random() < 0.3) this.pickups.push({ x: e.x, y: e.y, kind: 'light', t: 0 });
    this.tweens.add({ targets: e.sprite, alpha: 0, delay: 650, duration: 450 });
  }

  finishGuardian(e: Enemy) {
    e.finisher = false;
    this.slowT = 1200; this.slowTo = 0.2;
    if (!this.save.settings.reducedFlash) this.cameras.main.flash(400, 255, 245, 220);
    audio.sfx('memory');
    this.killEnemy(e);
    if (e.kind === 'bellkeeper') this.save.flags['bellkeeper-down'] = true;
    if (e.kind === 'lastwarden') this.save.flags['lastwarden-down'] = true;
    if (e.kind === 'mourner') this.save.flags['mourner-down'] = true;
    // clear any adds
    for (const o of this.enemies) if (!o.dead && o !== e) this.killEnemy(o);
    platform.happy();
    this.time.delayedCall(1800, () => this.endRun('victory'));
  }

  hurtPlayer(dmg: number, fromX: number, fromY: number) {
    if (cheat('god')) return;
    const p = this.player;
    if (p.state === 'dead') return;
    if (this.iframeT > 0) {
      if (p.state === 'dodge') this.perfectDodge();
      return;
    }
    if (this.graceT > 0) return;
    let d = dmg * (this.stance === 'bulwark' ? 0.75 : 1) * (this.save.settings.assist ? 0.5 : 1);
    if (this.ward > 0) { const a = Math.min(this.ward, d); this.ward -= a; d -= a; }
    p.hp -= d;
    this.graceT = PLAYER.hitGrace;
    p.flash(90);
    audio.sfx('hurt');
    if (this.save.settings.shake) this.cameras.main.shake(120, 0.004);
    this.floatText(p.x, p.y, String(Math.round(d)), '#ff7a70');
    if (!this.hurtBarked && p.hp > 0 && p.hp < this.ps.maxHp * 0.3) { this.hurtBarked = true; this.bark('hurt', 0.9); }
    if (p.state !== 'heavy' || p.stateT > PLAYER.heavy.windup + PLAYER.heavy.active) {
      p.setState('hurt'); p.play('hurt', { force: true });
      const a = angleTo(fromX, fromY, p.x, p.y);
      p.x += Math.cos(a) * 14; p.y += Math.sin(a) * 14;
    }
    if (p.hp <= 0) this.fall();
  }

  perfectDodge() {
    if ((this as any).perfectT > 0) return;
    (this as any).perfectT = 1;
    this.time.delayedCall(400, () => ((this as any).perfectT = 0));
    this.addFocus(15);
    this.slowT = 260; this.slowTo = 0.3;
    audio.sfx('perfect');
    this.fx.push({ kind: 'ring', x: this.player.x, y: this.player.y, t: 0, life: 300, color: 0xffffff, r: 40 });
    if (!this.hintsShown.has('perfect')) { this.hintsShown.add('perfect'); ui.toast('A last-moment dodge slows time and fills Focus.'); }
  }

  hurtCompanion(c: Companion, dmg: number) {
    if (c.downT > 0) return;
    c.hp -= dmg * (this.stance === 'bulwark' ? 0.5 : 1);
    c.flash(80);
    if (c.hp <= 0) {
      c.hp = 0; c.downT = 7000; c.sprite.setAlpha(0.25); c.glow.setAlpha(0.05);
      ui.toast(`${c.def.name} fades for a moment.`, 2200);
      this.bark('down', 0.8, undefined, 300);
    }
  }

  fall() {
    const p = this.player;
    p.hp = 0;
    p.setState('dead');
    p.play('death', { force: true });
    this.closeWheel(); this.aiming = false;
    audio.sfx('fall');
    this.slowT = 1200; this.slowTo = 0.3;
    this.time.delayedCall(1700, () => this.endRun('fall'));
  }

  // ---------------------------------------------------------------- companions
  updateCompanions(dt: number) {
    const p = this.player;
    const live = this.enemies.filter((e) => !e.dead && e.spawnT <= 0 && !e.finisher);
    const fading = this.run?.offer.mod === 'fading-light' ? 0.6 : 1;
    for (const c of this.companions) {
      c.stateT += dt;
      if (c.downT > 0) {
        c.downT -= dt;
        if (c.downT <= 0) { c.hp = c.maxHp * 0.5; c.sprite.setAlpha(0.88); c.glow.setAlpha(0.18); }
        continue;
      }
      c.attackCd -= dt; c.tauntCd -= dt; c.healCd -= dt;
      // formation slot behind the player
      const side = c.slot === 0 ? 1 : -1;
      const back = this.stance === 'tending' ? 80 : 50;
      let gx = p.x - Math.cos(p.aim) * back + Math.cos(p.aim + Math.PI / 2) * 46 * side;
      let gy = p.y - Math.sin(p.aim) * back + Math.sin(p.aim + Math.PI / 2) * 46 * side;
      let target: Enemy | null = null;
      if (live.length && this.stance !== 'tending') {
        target = live.reduce((a, b) => (dist(c.x, c.y, a.x, a.y) < dist(c.x, c.y, b.x, b.y) ? a : b));
        const reach = this.stance === 'vanguard' ? 999 : 120;
        if (dist(p.x, p.y, target.x, target.y) < reach + 200) { const a = angleTo(target.x, target.y, c.x, c.y); gx = target.x + Math.cos(a) * (target.r + c.r + 14); gy = target.y + Math.sin(a) * (target.r + c.r + 14); }
        if (this.stance === 'bulwark' && dist(p.x, p.y, gx, gy) > 110) { gx = p.x + Math.cos(p.aim) * 50; gy = p.y + Math.sin(p.aim) * 50; }
      }
      const d = dist(c.x, c.y, gx, gy);
      if (c.state === 'attack') {
        if (c.stateT > 160 && !(c as any).hitDone) {
          (c as any).hitDone = true;
          if (target && dist(c.x, c.y, target.x, target.y) < target.r + c.r + 40) {
            const base = this.stance === 'vanguard' ? 8 : 5;
            this.damageEnemyByCompanion(target, base * fading * (1 + 0.04 * (this.save.level - 1)), this.stance === 'vanguard' ? 14 : 8, c);
          }
        }
        if (c.stateT > 420) c.setState('idle');
      } else if (d > 12) {
        const sp = 175 * (d > 200 ? 1.5 : 1);
        c.vx = ((gx - c.x) / d) * sp; c.vy = ((gy - c.y) / d) * sp;
        c.x += (c.vx * dt) / 1000; c.y += (c.vy * dt) / 1000;
        c.face(c.vx, c.vy); c.play('move');
      } else {
        if (target) c.face(target.x - c.x, target.y - c.y, 20); else c.face(p.x - c.x, p.y - c.y, 30);
        c.play('idle');
      }
      if (target && c.state !== 'attack' && c.attackCd <= 0 && dist(c.x, c.y, target.x, target.y) < target.r + c.r + 30) {
        c.face(target.x - c.x, target.y - c.y, 0);
        c.setState('attack'); (c as any).hitDone = false;
        c.play('light', { duration: 420, force: true });
        c.attackCd = this.stance === 'vanguard' ? 1000 : 1500;
      }
      if (this.stance === 'bulwark' && c.tauntCd <= 0 && live.length) {
        c.tauntCd = 2600;
        let n = 0;
        for (const e of live) if (dist(c.x, c.y, e.x, e.y) < 200 && !e.def.guardian && n < 2) { e.targetId = c.id; e.tauntT = 3000; n++; }
        if (n) this.fx.push({ kind: 'ring', x: c.x, y: c.y, t: 0, life: 400, color: 0x8ab4ff, r: 60 });
      }
      if (this.stance === 'tending' && c.healCd <= 0 && p.hp < this.ps.maxHp * 0.6) {
        c.healCd = 4200; this.heal(8 * this.ps.companionHeal);
        this.fx.push({ kind: 'heal', x: p.x, y: p.y, t: 0, life: 600, color: 0x9ff0b0, r: 30 });
      }
    }
  }

  damageEnemyByCompanion(e: Enemy, dmg: number, brk: number, c: Companion) {
    if (e.dead || e.finisher) return;
    e.hp -= dmg * (e.brokenT > 0 ? 1.5 : 1);
    if (e.brokenT <= 0) { e.brk += brk * this.ps.breakMul; if (e.brk >= e.brkMax) this.breakEnemy(e); }
    e.flash(50);
    this.fx.push({ kind: 'spark', x: e.x, y: e.y, t: 0, life: 200, color: c.def.tint, r: 12 });
    this.duo = Math.min(100, this.duo + 1.5);
    if (e.hp <= 0) {
      if (e.def.guardian) { e.hp = 1; } else this.killEnemy(e);
    }
  }

  // ---------------------------------------------------------------- enemies
  targetOf(e: Enemy): Actor {
    if (e.tauntT > 0) {
      const c = this.companions.find((x) => x.id === e.targetId && x.downT <= 0);
      if (c) return c;
    }
    return this.player;
  }

  updateEnemy(e: Enemy, dt: number) {
    e.stateT += dt;
    if (e.dead) return;
    if (e.spawnT > 0) {
      e.spawnT -= dt;
      e.sprite.setAlpha(clamp(1 - e.spawnT / 700, 0, 1));
      if (e.spawnT <= 0) e.sprite.setAlpha(1);
      return;
    }
    e.lastHitT += dt;
    e.tauntT -= dt;
    if (e.guardT > 0) e.guardT -= dt;
    if (e.burnT > 0) {
      e.burnT -= dt * (this.stance === 'tending' ? 1 : 1);
      (e as any).burnTick = ((e as any).burnTick || 0) + dt;
      if ((e as any).burnTick > 500) { (e as any).burnTick = 0; this.damageEnemy(e, e.burnDps / 2 / this.ps.dmgMul, 0, 'burn', 0); }
      if (e.dead) return;
    }
    if (e.finisher) return;
    if (e.brokenT > 0) {
      e.brokenT -= dt;
      if (e.brokenT <= 0) { e.brk = 0; e.setState('idle'); e.play('idle', { force: true }); }
      return;
    }
    if (e.lastHitT > 2500 && e.brk > 0) e.brk = Math.max(0, e.brk - (e.brkMax * 0.25 * dt) / 1000);
    if (e.state === 'hurt') { if (e.stateT > 260) e.setState('idle'); return; }
    // guardian phase two
    if (e.def.guardian && !e.phase2 && e.hp < e.maxHp * 0.5) {
      e.phase2 = true; e.speed *= 1.2;
      ui.banner(e.def.name, e.kind === 'bellkeeper' ? 'The bell cracks, and the toll quickens.' : e.kind === 'mourner' ? 'Her grief calls the others home.' : 'It raises its shield and calls the watch.', 2200);
      audio.sfx('toll');
      if (e.kind === 'bellkeeper') { e.atk = { name: 'phase', shape: 'summon', windup: 600, active: 100, recovery: 500, damage: 0, range: 0, anim: 'phase-two', count: 2 }; e.setState('windup'); e.atkHit = false; e.play('phase-two', { duration: 1200, force: true }); return; }
      e.atk = { name: 'summon', shape: 'summon', windup: 700, active: 100, recovery: 500, damage: 0, range: 0, count: 2 }; e.setState('windup'); e.atkHit = false; e.play('windup', { duration: 700, force: true }); return;
    }
    const tgt = this.targetOf(e);
    const d = dist(e.x, e.y, tgt.x, tgt.y);
    if (e.atk) { this.tickEnemyAttack(e, tgt, dt); return; }
    e.cooldown -= dt;
    // movement
    let want = 0; // +1 approach, -1 retreat, 0 strafe/hold
    const near = e.def.attack.range * 0.75 + tgt.r;
    if (e.kind === 'seeker') want = d < 170 ? -1 : d > 280 ? 1 : 0;
    else if (e.kind === 'bellkeeper') want = d > 150 ? 1 : 0;
    else want = d > near ? 1 : 0;
    const a = angleTo(e.x, e.y, tgt.x, tgt.y);
    let mvx = 0, mvy = 0;
    if (want !== 0) { mvx = Math.cos(a) * want; mvy = Math.sin(a) * want; }
    else if (!e.def.guardian) { mvx = Math.cos(a + (Math.PI / 2) * e.strafe) * 0.45; mvy = Math.sin(a + (Math.PI / 2) * e.strafe) * 0.45; if (Math.random() < 0.004) e.strafe *= -1; }
    e.x += (mvx * e.speed * dt) / 1000; e.y += (mvy * e.speed * dt) / 1000;
    e.face(Math.cos(a), Math.sin(a), 20);
    if (e.guardT <= 0) e.play(Math.hypot(mvx, mvy) > 0.1 ? 'move' : 'idle');
    if (e.cooldown <= 0) {
      const spec = this.pickAttack(e, d, tgt);
      if (spec) this.beginEnemyAttack(e, spec, tgt);
    }
  }

  pickAttack(e: Enemy, d: number, tgt: Actor): AttackSpec | null {
    const A = e.def.attack;
    const ph = e.phase2 ? 0.85 : 1;
    const w = (n: number) => Math.round(n * ph * (this.save.settings.assist ? 1.15 : 1));
    switch (e.kind) {
      case 'husk': return d <= A.range + tgt.r + 8 ? { name: 'claw', shape: 'arc', windup: w(A.windup), active: A.active, recovery: A.recovery, damage: A.damage, range: A.range, arc: A.arc } : null;
      case 'seeker': return d <= A.range ? { name: 'orb', shape: 'projectile', windup: w(A.windup), active: A.active, recovery: A.recovery, damage: A.damage, range: A.range } : null;
      case 'warden': return d <= A.range ? { name: 'slam', shape: 'circle', windup: w(A.windup), active: A.active, recovery: A.recovery, damage: A.damage, range: A.range, radius: A.radius } : null;
      case 'mourner': {
        e.atkCount++;
        if (e.phase2 && e.atkCount % 5 === 0) return { name: 'summon', shape: 'summon', windup: 800, active: 100, recovery: 500, damage: 0, range: 0, count: 2 };
        if (e.atkCount % 3 === 0) return { name: 'ash nova', shape: 'nova', windup: w(1000), active: 160, recovery: 700, damage: 18, range: 0, radius: 150 };
        return d <= A.range + tgt.r + 30 ? { name: 'grief sweep', shape: 'arc', windup: w(A.windup), active: A.active, recovery: A.recovery, damage: A.damage, range: A.range, arc: A.arc } : (e.atkCount--, null);
      }
      case 'bellkeeper': {
        e.atkCount++;
        if (e.phase2 && e.atkCount % 6 === 0) return { name: 'summon', shape: 'summon', windup: 700, active: 100, recovery: 500, damage: 0, range: 0, anim: 'summon', count: 2 };
        if (e.atkCount % 4 === 0) return { name: 'toll', shape: 'marks', windup: w(1300), active: 160, recovery: 600, damage: 20, range: 0, radius: 62, anim: 'toll', count: e.phase2 ? 5 : 3 };
        if (e.atkCount % 3 === 0 || d < 120) return { name: 'burst', shape: 'nova', windup: w(950), active: 160, recovery: 650, damage: 18, range: 0, radius: 190, anim: 'burst' };
        return d <= 190 ? { name: 'sweep', shape: 'arc', windup: w(700), active: 150, recovery: 600, damage: A.damage, range: 170, arc: (200 * Math.PI) / 180, anim: 'sweep' } : (e.atkCount--, null);
      }
      case 'lastwarden': {
        e.atkCount++;
        if (e.phase2 && e.atkCount % 5 === 0) return { name: 'summon', shape: 'summon', windup: 800, active: 100, recovery: 500, damage: 0, range: 0, count: 2 };
        if (e.atkCount % 3 === 0 && d > 140) return { name: 'charge', shape: 'charge', windup: w(750), active: 520, recovery: 700, damage: 22, range: 300, radius: 40 };
        return d <= A.range ? { name: 'slam', shape: 'circle', windup: w(A.windup), active: A.active, recovery: A.recovery, damage: A.damage, range: A.range, radius: A.radius } : (e.atkCount--, null);
      }
    }
    return null;
  }

  beginEnemyAttack(e: Enemy, spec: AttackSpec, tgt: Actor) {
    e.atk = spec; e.atkHit = false; e.setState('windup');
    e.face(tgt.x - e.x, tgt.y - e.y, 0);
    if (spec.shape === 'marks') {
      spec.marks = [];
      for (let i = 0; i < (spec.count || 3); i++) {
        const ang = Math.random() * Math.PI * 2, rr = i === 0 ? 0 : 60 + Math.random() * 110;
        spec.marks.push({ x: clamp(tgt.x + Math.cos(ang) * rr, 30, this.W - 30), y: clamp(tgt.y + Math.sin(ang) * rr, 30, this.H - 30) });
      }
      audio.sfx('toll');
    }
    if (spec.anim) e.play(spec.anim, { duration: spec.windup + spec.active + spec.recovery, force: true });
    else e.play('windup', { duration: spec.windup, force: true });
  }

  tickEnemyAttack(e: Enemy, tgt: Actor, dt: number) {
    const spec = e.atk!;
    if (e.state === 'windup') {
      if (e.stateT < spec.windup * 0.6) {
        e.face(tgt.x - e.x, tgt.y - e.y, 0);
        if (spec.shape === 'circle') {
          const d = Math.min(dist(e.x, e.y, tgt.x, tgt.y), spec.range);
          const a = angleTo(e.x, e.y, tgt.x, tgt.y);
          spec.tx = e.x + Math.cos(a) * d; spec.ty = e.y + Math.sin(a) * d;
        }
      }
      if (e.stateT >= spec.windup) {
        e.setState('active');
        if (!spec.anim) e.play('active', { duration: Math.max(spec.active, 120), force: true });
        this.resolveEnemyHit(e, tgt);
      }
    } else if (e.state === 'active') {
      if (spec.shape === 'charge') {
        const sp = 430;
        e.x += (Math.cos(e.aim) * sp * dt) / 1000; e.y += (Math.sin(e.aim) * sp * dt) / 1000;
        for (const t of this.targets()) {
          if ((t as any)._chargeHit === e.id) continue;
          if (dist(e.x, e.y, t.x, t.y) < e.r + t.r + 6) { (t as any)._chargeHit = e.id; this.hitTarget(t, spec.damage * e.dmgMul, e.x, e.y); }
        }
        e.play('move');
      }
      if (e.stateT >= spec.active) {
        e.setState('recovery');
        if (!spec.anim) e.play('recovery', { duration: spec.recovery, force: true });
        for (const t of this.targets()) (t as any)._chargeHit = 0;
      }
    } else if (e.state === 'recovery') {
      if (e.stateT >= spec.recovery) {
        e.atk = null; e.setState('idle');
        e.cooldown = e.def.guardian ? 300 + Math.random() * 400 : 450 + Math.random() * 700;
        if (Math.random() < 0.3 && !e.def.guardian) e.tauntT = 0;
      }
    }
  }

  targets(): Actor[] { return [this.player, ...this.companions.filter((c) => c.downT <= 0)]; }

  hitTarget(t: Actor, dmg: number, fx: number, fy: number) {
    if (t === this.player) this.hurtPlayer(dmg, fx, fy);
    else this.hurtCompanion(t as Companion, dmg);
  }

  resolveEnemyHit(e: Enemy, tgt: Actor) {
    const s = e.atk!;
    const dmg = s.damage * e.dmgMul;
    if (s.shape === 'arc') {
      for (const t of this.targets()) {
        const d = dist(e.x, e.y, t.x, t.y) - t.r;
        if (d <= s.range && angleDiff(angleTo(e.x, e.y, t.x, t.y), e.aim) <= (s.arc || 1) / 2) this.hitTarget(t, dmg, e.x, e.y);
      }
      this.fx.push({ kind: 'arc', x: e.x, y: e.y, t: 0, life: 180, color: 0xff7a70, r: s.range, a: e.aim, arc: s.arc });
    } else if (s.shape === 'circle') {
      for (const t of this.targets()) if (dist(s.tx!, s.ty!, t.x, t.y) <= s.radius! + t.r) this.hitTarget(t, dmg, s.tx!, s.ty!);
      this.fx.push({ kind: 'ring', x: s.tx!, y: s.ty!, t: 0, life: 300, color: 0xff9a6a, r: s.radius! });
      if (this.save.settings.shake) this.cameras.main.shake(100, 0.003);
    } else if (s.shape === 'nova') {
      for (const t of this.targets()) if (dist(e.x, e.y, t.x, t.y) <= s.radius! + t.r) this.hitTarget(t, dmg, e.x, e.y);
      this.fx.push({ kind: 'ring', x: e.x, y: e.y, t: 0, life: 400, color: 0xff9a6a, r: s.radius! });
      if (this.save.settings.shake) this.cameras.main.shake(140, 0.004);
    } else if (s.shape === 'marks') {
      for (const m of s.marks || []) {
        for (const t of this.targets()) if (dist(m.x, m.y, t.x, t.y) <= s.radius! + t.r) this.hitTarget(t, dmg, m.x, m.y);
        this.fx.push({ kind: 'ring', x: m.x, y: m.y, t: 0, life: 360, color: 0xf0c26a, r: s.radius! });
      }
      audio.sfx('toll');
    } else if (s.shape === 'projectile') {
      const a = angleTo(e.x, e.y, tgt.x, tgt.y);
      const n = e.phase2 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const aa = a + (i - (n - 1) / 2) * 0.25;
        this.projs.push({ x: e.x + Math.cos(aa) * 20, y: e.y + Math.sin(aa) * 20, vx: Math.cos(aa) * 270, vy: Math.sin(aa) * 270, r: 9, dmg, life: 2000, owner: 'enemy' });
      }
      audio.sfx('shoot');
    } else if (s.shape === 'summon') {
      const kinds: EnemyKind[] = e.kind === 'bellkeeper' ? ['seeker', 'husk'] : e.kind === 'mourner' ? ['husk', 'husk'] : ['seeker', 'seeker'];
      const live = this.enemies.filter((x) => !x.dead && !x.def.guardian).length;
      if (live < 4) for (let i = 0; i < (s.count || 2); i++) { const k = kinds[i % kinds.length]; const a = Math.random() * Math.PI * 2; this.spawnEnemy(k, clamp(e.x + Math.cos(a) * 120, 40, this.W - 40), clamp(e.y + Math.sin(a) * 120, 40, this.H - 40)); }
    }
  }

  updateProjectiles(dt: number) {
    for (const pr of this.projs) {
      pr.life -= dt;
      pr.x += (pr.vx * dt) / 1000; pr.y += (pr.vy * dt) / 1000;
      if (pr.x < 0 || pr.y < 0 || pr.x > this.W || pr.y > this.H) pr.life = 0;
      if (this.pillars.some((p) => dist(p.x, p.y, pr.x, pr.y) < p.r + pr.r)) pr.life = 0;
      if (pr.life <= 0) continue;
      if (pr.owner === 'enemy') {
        for (const t of this.targets()) if (dist(pr.x, pr.y, t.x, t.y) < pr.r + t.r) { this.hitTarget(t, pr.dmg, pr.x - pr.vx * 0.05, pr.y - pr.vy * 0.05); if (t !== this.player || this.iframeT <= 0) pr.life = 0; break; }
      } else {
        for (const e of this.enemies) if (!e.dead && e.spawnT <= 0 && !(pr as any)['h' + e.id] && dist(pr.x, pr.y, e.x, e.y) < pr.r + e.r) { (pr as any)['h' + e.id] = 1; this.damageEnemy(e, pr.dmg, 8, 'split', Math.atan2(pr.vy, pr.vx)); }
      }
    }
    this.projs = this.projs.filter((p) => p.life > 0);
  }

  updateHazards(dt: number) {
    const run = this.run!;
    const live = this.enemies.some((e) => !e.dead);
    if (run.offer.mod === 'tolling-hour' && live) {
      run.tollT -= dt;
      if (run.tollT <= 0) {
        run.tollT = 14000;
        audio.sfx('toll');
        const p = this.player;
        for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2, r = i ? 70 + Math.random() * 90 : 0; this.marks.push({ x: clamp(p.x + Math.cos(a) * r, 30, this.W - 30), y: clamp(p.y + Math.sin(a) * r, 30, this.H - 30), r: 55, t: 0, at: 1600, dmg: 14 * this.enemyMuls().dmg }); }
      }
    }
    for (const m of this.marks) {
      m.t += dt;
      if (!m.hit && m.t >= m.at) {
        m.hit = true;
        for (const t of this.targets()) if (dist(m.x, m.y, t.x, t.y) < m.r + t.r) this.hitTarget(t, m.dmg, m.x, m.y);
        this.fx.push({ kind: 'ring', x: m.x, y: m.y, t: 0, life: 300, color: 0xf0c26a, r: m.r });
      }
    }
    this.marks = this.marks.filter((m) => m.t < m.at + 100);
    for (const pa of this.patches) {
      pa.x += (pa.vx * dt) / 1000; pa.y += (pa.vy * dt) / 1000;
      if (pa.x < pa.r || pa.x > this.W - pa.r) pa.vx *= -1;
      if (pa.y < pa.r || pa.y > this.H - pa.r) pa.vy *= -1;
      pa.tick -= dt;
      if (pa.tick <= 0 && live && dist(pa.x, pa.y, this.player.x, this.player.y) < pa.r + this.player.r) { pa.tick = 500; this.hurtPlayer(4 * this.enemyMuls().dmg, pa.x, pa.y); }
    }
  }

  updatePickups(dt: number) {
    for (const pk of this.pickups) {
      pk.t += dt;
      if (dist(pk.x, pk.y, this.player.x, this.player.y) < 30) { pk.t = 1e9; this.heal(12); audio.sfx('pickup'); }
    }
    this.pickups = this.pickups.filter((p) => p.t < 12000);
  }

  // ---------------------------------------------------------------- room flow
  checkRoomFlow(_dt: number) {
    const run = this.run!;
    if (run.ended || this.player.state === 'dead') return;
    const live = this.enemies.filter((e) => !e.dead);
    const isGuardian = run.room === ROOMS_PER_EXPEDITION;
    if (!run.cleared && !isGuardian) {
      if (run.pending > 0) { /* still arriving */ }
      else if (live.length <= 1 && run.wave < run.waves.length - 1 && this.enemies.every((e) => e.spawnT <= 0)) { run.wave++; this.spawnWave(); }
      else if (live.length === 0 && run.wave >= run.waves.length - 1 && this.enemies.length === 0) {
        run.cleared = true;
        this.onRoomCleared();
      }
    }
    if (run.echoSpot && dist(run.echoSpot.x, run.echoSpot.y, this.player.x, this.player.y) < 44) {
      const spot = run.echoSpot; run.echoSpot = null;
      this.player.setState('idle');
      this.bark('echo', 0.5);
      menus.echoVignette(this, run.offer.echo!, () => { run.echoDone = true; (spot as any).g?.destroy(); });
    }
    if (run.doorOpen && dist(this.door.x, this.door.y, this.player.x, this.player.y) < 88) {
      run.doorOpen = false;
      this.player.y += 40;
      menus.pathChoice(this, (choice) => this.nextRoom(choice));
    }
  }

  onRoomCleared() {
    const run = this.run!;
    audio.sfx('door');
    this.bark('clear', 0.75, undefined, 700);
    this.time.delayedCall(500, () => {
      const glow = (this as any).doorGlow as Phaser.GameObjects.Ellipse;
      this.tweens.add({ targets: glow, alpha: 0.45, duration: 600 });
      const dx = isoX(this.door.x, this.door.y + 18), dy = isoY(this.door.x, this.door.y + 18);
      const beam = this.add.rectangle(dx, dy - 90, 46, 180, 0xf0c26a, 0).setBlendMode(Phaser.BlendModes.ADD).setDepth(dy - 1);
      this.world.push(beam);
      this.tweens.add({ targets: beam, alpha: { from: 0.12, to: 0.32 }, duration: 900, yoyo: true, repeat: -1 });
      run.doorOpen = true;
      ui.toast(run.room === ROOMS_PER_EXPEDITION - 1 ? 'The way to the guardian is open.' : 'The far door opens.', 2400);
    });
    // The Echo waits in the second room.
    if (run.room === 1 && run.offer.echo && !run.echoDone) {
      const ex = this.W / 2, ey = this.H / 2;
      const g = this.glow(ex, ey, 34, 0x7ff3ff, 0.5, 0);
      const col = this.add.rectangle(isoX(ex, ey), isoY(ex, ey) - 70, 14, 140, 0x7ff3ff, 0.35).setBlendMode(Phaser.BlendModes.ADD).setDepth(isoY(ex, ey));
      this.world.push(col);
      this.tweens.add({ targets: [g, col], alpha: { from: 0.2, to: 0.6 }, duration: 900, yoyo: true, repeat: -1 });
      run.echoSpot = { x: ex, y: ey };
      (run.echoSpot as any).g = col;
      audio.sfx('memory');
      ui.banner('An Echo lingers here', run.offer.echo.title, 2600);
    }
  }

  nextRoom(choice: 'mend' | 'forage' | 'search' | 'home') {
    const run = this.run!;
    const p = this.player;
    if (choice === 'home') { this.endRun('retreat'); return; }
    if (choice === 'mend') { (this as any).carryHp = Math.min(this.ps.maxHp, p.hp + this.ps.maxHp * 0.4); }
    else (this as any).carryHp = p.hp;
    if (choice === 'forage') {
      const b = BIOMES[run.offer.biome];
      const bonus = (regionState(this.save, b.id) === 'thriving' ? 1 : 0) + (run.offer.mod === 'fading-light' ? 1 : 0);
      const n = 2 + bonus + (Math.random() < 0.5 ? 1 : 0);
      const got: string[] = [];
      for (let i = 0; i < n; i++) { const k = b.ingredients[Math.floor(Math.random() * b.ingredients.length)]; run.ingredients[k] = (run.ingredients[k] || 0) + 1; got.push(INGREDIENTS[k].name); }
      ui.toast(`Gathered: ${summarize(got)}`, 3000);
    }
    if (choice === 'search') { const n = Math.round((3 + (Math.random() < 0.3 ? 2 : 0)) * this.ps.fragMul); run.fragments += n; ui.toast(`Found ${n} fragments among the ruins.`); }
    for (const c of this.companions) if (c.downT <= 0) c.hp = Math.min(c.maxHp, c.hp + (choice === 'mend' ? c.maxHp : c.maxHp * 0.3));
    run.room++;
    this.transition(() => {
      this.buildRoom();
      if (run.room < ROOMS_PER_EXPEDITION) ui.banner(`${BIOMES[run.offer.biome].name}`, `Chamber ${run.room + 1} of ${ROOMS_PER_EXPEDITION}`, 1600);
    });
  }

  endRun(outcome: 'victory' | 'retreat' | 'fall') {
    const run = this.run!;
    if (run.ended) return;
    run.ended = true;
    this.closeWheel(); this.aiming = false;
    const s = this.save;
    const res: RunResult = { outcome, xp: Math.round(run.xp), levels: 0, fragments: 0, ingredients: {}, biome: run.offer.biome, regionDelta: 0, lore: [], trust: [] };
    if (outcome === 'victory') res.xp += 40 + 10 * run.offer.tier;
    res.levels = addXp(s, res.xp);
    if (outcome !== 'fall') {
      res.fragments = run.fragments;
      res.ingredients = { ...run.ingredients };
      s.fragments += run.fragments; s.fragmentsTotal += run.fragments;
      for (const [k, v] of Object.entries(run.ingredients)) s.ingredients[k] = (s.ingredients[k] || 0) + v;
    }
    if (outcome === 'victory') {
      s.expeditions++;
      s.guardians[run.offer.biome] = (s.guardians[run.offer.biome] || 0) + 1;
      res.regionDelta = s.region[run.offer.biome] < 3 ? 1 : 0;
      s.region[run.offer.biome] = Math.min(3, s.region[run.offer.biome] + 1);
      s.bestTier = Math.max(s.bestTier, run.offer.tier);
      for (const c of this.companions) { const st = s.companions[c.def.id]; if (!st.ended) { st.trust += 1; res.trust.push(c.def.id); } }
    }
    if (outcome === 'fall') {
      s.deaths++;
      res.regionDelta = s.region[run.offer.biome] > -3 ? -1 : 0;
      s.region[run.offer.biome] = Math.max(-3, s.region[run.offer.biome] - 1);
    }
    res.lore = this.unlockLore();
    saveLocal(s);
    this.trySync();
    if (res.levels) audio.sfx('levelup');
    menus.showSummary(this, res, () => this.enterHub(() => this.afterReturn(outcome)));
  }

  unlockLore(): string[] {
    const s = this.save; const out: string[] = [];
    for (const l of LORE) {
      if (s.loreSeen.includes(l.id)) continue;
      const ok = (l.threshold !== undefined && s.fragmentsTotal >= l.threshold) || (l.flag && s.flags[l.flag]);
      if (ok) { s.loreSeen.push(l.id); out.push(l.title); }
    }
    return out;
  }

  /** On coming home: endings first, then one camp scene, then a glimpse of what waits. */
  afterReturn(outcome: string) {
    const s = this.save;
    if (s.pendingScene) {
      const [kind, cid, key] = s.pendingScene.split(':');
      s.pendingScene = null;
      saveLocal(s);
      if (kind === 'ending') {
        const c = COMPANIONS[cid as CompanionId];
        const end = c.endings[key];
        ui.scene(end.title, end.lines, () => {
          if (end.leaves && !s.companions.sela.joined) {
            s.companions.sela.joined = true;
            if (s.party.length < 2) s.party.push('sela');
            saveLocal(s);
            const sc = COMPANIONS.sela.scenes[0];
            s.companions.sela.sceneSeen = 0;
            ui.scene(sc.title, sc.lines, () => { saveLocal(s); this.buildHub(); }, 'Someone new at the door');
          } else this.buildHub();
        }, c.name);
        return;
      }
    }
    if (outcome === 'victory') {
      for (const id of availableCompanions(s)) {
        const st = s.companions[id]; const def = COMPANIONS[id];
        const idx = def.scenes.findIndex((sc, i) => i > st.sceneSeen && st.trust >= sc.minTrust);
        if (idx >= 0) {
          st.sceneSeen = idx; saveLocal(s);
          const sc = def.scenes[idx];
          ui.scene(sc.title, sc.lines, () => this.glimpse(), `At the hearth with ${def.name}`);
          return;
        }
      }
    }
    this.glimpse();
  }

  glimpse() {
    const offers = this.makeOffers().filter((o) => o.echo);
    if (!offers.length) return;
    const o = offers[Math.floor(Math.random() * offers.length)];
    ui.toast(`The ${BIOMES[o.biome].name} is holding an Echo: ${o.echo!.title}.`, 4000);
  }

  /** Called by the Echo vignette when you choose. */
  applyEcho(echo: Echo, choice: number) {
    const s = this.save; const run = this.run;
    const eff = echo.choices[choice].effect;
    s.echoes[echo.id] = choice;
    if (eff.region) s.region[echo.biome] = clamp(s.region[echo.biome] + eff.region, -3, 3);
    if (eff.trust) for (const [k, v] of Object.entries(eff.trust)) { const st = s.companions[k as CompanionId]; if (st.joined && !st.ended) st.trust += v!; }
    if (eff.fragments && run) run.fragments += eff.fragments;
    if (eff.xp && run) run.xp += eff.xp;
    if (eff.flag) s.flags[eff.flag] = true;
    if (eff.ending) {
      const st = s.companions[eff.ending.companion];
      st.ended = eff.ending.ending;
      s.pendingScene = `ending:${eff.ending.companion}:${eff.ending.ending}`;
      const end = COMPANIONS[eff.ending.companion].endings[eff.ending.ending];
      if (end.leaves) s.party = s.party.filter((c) => c !== eff.ending!.companion);
    }
    saveLocal(s);
  }

  // ---------------------------------------------------------------- pause and sync
  openPause() {
    this.closeWheel();
    if (this.aiming) { this.aiming = false; ui.setTouchMode('run'); }
    menus.openPause(this);
  }

  async trySync(manual = false) {
    const s = this.save;
    if (CG || !s.sync.code) return null;
    const res = await syncPush(s);
    if (res.ok) { s.sync.rev = res.rev; s.sync.at = Date.now(); saveLocal(s, false); if (manual) ui.toast('Synced.'); }
    else if ('conflict' in res && res.conflict) { menus.syncConflict(this, res.server); }
    else if (manual) ui.toast((res as any).error);
    return res;
  }

  replaceSave(data: SaveData) {
    this.save = normalize(data);
    saveLocal(this.save, false);
    audio.setVolumes(this.save.settings.volume, this.save.settings.music);
    if (this.mode !== 'room') { const m = this.mode; this.buildHub(); this.mode = m; }
  }

  quitToTitle() {
    this.closeWheel();
    ui.closeAll();
    this.transition(() => {
      this.run = null;
      this.buildHub();
      this.mode = 'title';
      ui.hudVisible(false);
      ui.setTouchMode('off');
      ui.prompt(null);
      menus.showTitle(this);
    });
  }

  // ---------------------------------------------------------------- drawing
  ell(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, fill: boolean) {
    const sx = isoX(x, y), sy = isoY(x, y);
    if (fill) g.fillEllipse(sx, sy, r * 2 * SQ2, r * SQ2, 40); else g.strokeEllipse(sx, sy, r * 2 * SQ2, r * SQ2, 40);
  }

  pie(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, a: number, arc: number, fill: boolean) {
    const pts: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(isoX(x, y), isoY(x, y))];
    const n = 18;
    for (let i = 0; i <= n; i++) { const t = a - arc / 2 + (arc * i) / n; const px = x + Math.cos(t) * r, py = y + Math.sin(t) * r; pts.push(new Phaser.Math.Vector2(isoX(px, py), isoY(px, py))); }
    if (fill) g.fillPoints(pts, true); else g.strokePoints(pts, true);
  }

  drawGround(_dt: number) {
    const g = this.gGround;
    g.clear();
    // A bright ring marks the Bearer so the hero never gets lost among companions.
    if (this.player && this.player.hp > 0) {
      g.lineStyle(2, 0x7ff3ff, 0.75); this.ell(g, this.player.x, this.player.y, 20, false);
      g.fillStyle(0x7ff3ff, 0.12); this.ell(g, this.player.x, this.player.y, 20, true);
    }
    // Each companion gets a soft ring in their own colour, so they're easy to tell apart on any renderer.
    for (const c of this.companions) {
      if ((c as any).hp !== undefined && (c as any).hp <= 0) continue;
      g.lineStyle(1.5, c.def.tint, 0.55); this.ell(g, c.x, c.y, 16, false);
    }
    if (this.mode === 'hub') {
      if (this.nearProp) { g.lineStyle(2, 0x7ff3ff, 0.5); this.ell(g, this.nearProp.x, this.nearProp.y, 70, false); }
      return;
    }
    const flashOK = !this.save.settings.reducedFlash;
    for (const e of this.enemies) {
      if (!e.atk || e.dead) continue;
      const s = e.atk;
      if (e.state !== 'windup') continue;
      const t = clamp(e.stateT / s.windup, 0, 1);
      const col = 0xff5a50;
      g.lineStyle(2, col, 0.7); g.fillStyle(col, 0.12 + (flashOK ? 0.18 * t : 0.1));
      if (s.shape === 'arc') { this.pie(g, e.x, e.y, s.range, e.aim, s.arc!, false); g.fillStyle(col, 0.25); this.pie(g, e.x, e.y, s.range * t, e.aim, s.arc!, true); }
      else if (s.shape === 'circle' && s.tx !== undefined) { this.ell(g, s.tx, s.ty!, s.radius!, false); g.fillStyle(col, 0.25); this.ell(g, s.tx, s.ty!, s.radius! * t, true); }
      else if (s.shape === 'nova') { this.ell(g, e.x, e.y, s.radius!, false); g.fillStyle(col, 0.18); this.ell(g, e.x, e.y, s.radius! * t, true); }
      else if (s.shape === 'marks') for (const m of s.marks || []) { g.lineStyle(2, 0xf0c26a, 0.8); this.ell(g, m.x, m.y, s.radius!, false); g.fillStyle(0xf0c26a, 0.25); this.ell(g, m.x, m.y, s.radius! * t, true); }
      else if (s.shape === 'charge') { const ex = e.x + Math.cos(e.aim) * 240, ey = e.y + Math.sin(e.aim) * 240; g.lineStyle(e.r * 1.4, col, 0.15 + 0.2 * t); g.lineBetween(isoX(e.x, e.y), isoY(e.x, e.y), isoX(ex, ey), isoY(ex, ey)); }
      else if (s.shape === 'projectile') { g.lineStyle(2, 0xc9b4ff, 0.3 + 0.4 * t); const tg = this.targetOf(e); g.lineBetween(isoX(e.x, e.y), isoY(e.x, e.y), isoX(tg.x, tg.y), isoY(tg.x, tg.y)); }
    }
    for (const m of this.marks) { const t = clamp(m.t / m.at, 0, 1); g.lineStyle(2, 0xf0c26a, 0.8); this.ell(g, m.x, m.y, m.r, false); g.fillStyle(0xf0c26a, 0.25); this.ell(g, m.x, m.y, m.r * t, true); }
    for (const pa of this.patches) { g.fillStyle(0xff7a3a, 0.22); this.ell(g, pa.x, pa.y, pa.r, true); g.lineStyle(1, 0xffa060, 0.5); this.ell(g, pa.x, pa.y, pa.r, false); }
    for (const pk of this.pickups) { g.fillStyle(0xf0c26a, 0.5 + 0.3 * Math.sin(pk.t / 150)); this.ell(g, pk.x, pk.y, 10, true); }
    // guide arrow toward an open door (or the Echo)
    const run = this.run;
    const goal = run?.echoSpot ? run.echoSpot : run?.doorOpen ? this.door : null;
    if (goal && this.player && dist(goal.x, goal.y, this.player.x, this.player.y) > 110) {
      const a = angleTo(this.player.x, this.player.y, goal.x, goal.y);
      const pulse = 0.55 + 0.35 * Math.sin(this.time.now / 220);
      const col = run?.echoSpot ? 0x7ff3ff : 0xf0c26a;
      for (let i = 0; i < 3; i++) {
        const d0 = 58 + i * 18, px = this.player.x + Math.cos(a) * d0, py = this.player.y + Math.sin(a) * d0;
        const l = { x: px + Math.cos(a + 2.4) * 12, y: py + Math.sin(a + 2.4) * 12 }, r = { x: px + Math.cos(a - 2.4) * 12, y: py + Math.sin(a - 2.4) * 12 };
        g.lineStyle(3, col, pulse * (1 - i * 0.25));
        g.beginPath(); g.moveTo(isoX(l.x, l.y), isoY(l.x, l.y)); g.lineTo(isoX(px, py), isoY(px, py)); g.lineTo(isoX(r.x, r.y), isoY(r.x, r.y)); g.strokePath();
      }
    }
    // broken / break meters under enemies
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0 || e.def.guardian) continue;
      const sx = isoX(e.x, e.y), sy = isoY(e.x, e.y) + 10;
      const w = 34;
      g.fillStyle(0x000000, 0.5); g.fillRect(sx - w / 2, sy, w, 4);
      g.fillStyle(0xff7a70, 0.9); g.fillRect(sx - w / 2, sy, w * (e.hp / e.maxHp), 4);
      g.fillStyle(0x7ff3ff, e.brokenT > 0 ? 1 : 0.8); g.fillRect(sx - w / 2, sy + 5, w * Math.min(1, e.brk / e.brkMax), 2);
    }
    if (this.aiming) {
      g.lineStyle(3, 0x7ff3ff, 0.9);
      const path = this.aimPath.length >= 2 ? this.aimPath : this.autoAimPath();
      for (let i = 1; i < path.length; i++) g.lineBetween(isoX(path[i - 1][0], path[i - 1][1]), isoY(path[i - 1][0], path[i - 1][1]), isoX(path[i][0], path[i][1]), isoY(path[i][0], path[i][1]));
      g.lineStyle(1, 0x7ff3ff, 0.4); this.ell(g, this.player.x, this.player.y, 40 + 8 * Math.sin(this.time.now / 80), false);
    }
    // projectiles
    for (const pr of this.projs) {
      const col = pr.owner === 'enemy' ? 0xc9b4ff : 0x7ff3ff;
      g.fillStyle(col, 0.9); g.fillCircle(isoX(pr.x, pr.y), isoY(pr.x, pr.y) - 16, pr.owner === 'enemy' ? 6 : 9);
      g.fillStyle(col, 0.25); g.fillCircle(isoX(pr.x, pr.y), isoY(pr.x, pr.y) - 16, pr.owner === 'enemy' ? 12 : 16);
    }
  }

  drawBlade() {
    const g = this.gBlade; g.clear();
    const p = this.player;
    if (p.state === 'dead') return;
    const hands = this.cache.json.get('hands') as Record<string, [number, number]>;
    const frameName = p.sprite.frame.name;
    const off = hands?.[frameName] || [0, -22];
    const fx = p.sprite.flipX ? -off[0] : off[0];
    const hx = p.sprite.x + fx * (p.scale / 0.5), hy = p.sprite.y + off[1] * (p.scale / 0.5);
    let a = p.aim;
    if (p.state === 'light' || p.state === 'heavy') {
      const spec = this.attackSpec(p.state);
      const t = clamp((p.stateT - spec.windup * 0.4) / (spec.windup * 0.6 + spec.active), 0, 1);
      a = p.aim - spec.arc / 2 + spec.arc * t;
    }
    const dx = Math.cos(a) - Math.sin(a), dy = (Math.cos(a) + Math.sin(a)) / 2;
    const l = Math.hypot(dx, dy) || 1;
    const len = 34;
    const ex = hx + (dx / l) * len, ey = hy + (dy / l) * len;
    g.setDepth(p.sprite.depth + (dy > 0 ? 0.5 : -0.5));
    g.lineStyle(6, 0x7ff3ff, 0.22); g.lineBetween(hx, hy, ex, ey);
    g.lineStyle(2.5, 0xe6fdff, 0.95); g.lineBetween(hx, hy, ex, ey);
  }

  updateFx(dt: number) {
    const g = this.gFx; g.clear();
    for (const f of this.fx) {
      f.t += dt;
      const k = clamp(f.t / f.life, 0, 1);
      const a = 1 - k;
      if (f.kind === 'arc') { g.fillStyle(f.color, 0.35 * a); this.pie(g, f.x, f.y, f.r! * (0.7 + 0.3 * k), f.a!, f.arc!, true); }
      else if (f.kind === 'ring') { g.lineStyle(3, f.color, 0.8 * a); this.ell(g, f.x, f.y, f.r! * (0.4 + 0.6 * k), false); }
      else if (f.kind === 'spark') { g.fillStyle(f.color, 0.9 * a); for (let i = 0; i < 5; i++) { const an = i * 1.26 + f.x; const rr = f.r! * k * 1.5; g.fillCircle(isoX(f.x, f.y) + Math.cos(an) * rr, isoY(f.x, f.y) - 20 + Math.sin(an) * rr * 0.6, 2.5); } }
      else if (f.kind === 'heal') { g.fillStyle(f.color, 0.6 * a); for (let i = 0; i < 6; i++) g.fillCircle(isoX(f.x, f.y) + Math.cos(i) * 18, isoY(f.x, f.y) - 10 - k * 50 - i * 6, 2.5); }
      else if (f.kind === 'cut' && f.pts) { g.lineStyle(10 * a + 2, f.color, 0.9 * a); for (let i = 1; i < f.pts.length; i++) g.lineBetween(isoX(f.pts[i - 1][0], f.pts[i - 1][1]), isoY(f.pts[i - 1][0], f.pts[i - 1][1]) - 20, isoX(f.pts[i][0], f.pts[i][1]), isoY(f.pts[i][0], f.pts[i][1]) - 20); }
    }
    this.fx = this.fx.filter((f) => f.t < f.life);
  }

  /** A companion says something short. `chance` keeps the banter from getting chatty. */
  bark(ev: BarkEvent, chance = 1, who?: Companion, delay = 0) {
    if (this.barkCd > 0 || Math.random() > chance) return;
    const pool = this.companions.filter((c) => c.downT <= 0 && c !== who);
    const c = who && who.downT <= 0 ? who : pool[Math.floor(Math.random() * pool.length)];
    if (!c) return;
    const lines = BARKS[c.def.id as CompanionId]?.[ev];
    if (!lines?.length) return;
    const line = lines[Math.floor(Math.random() * lines.length)];
    this.barkCd = 7000;
    this.time.delayedCall(delay, () => {
      if (!this.companions.includes(c)) return;
      this.barkText?.destroy();
      const col = '#' + c.def.tint.toString(16).padStart(6, '0');
      const t = this.add.text(isoX(c.x, c.y), isoY(c.x, c.y) - 92, line, {
        fontFamily: 'Inter, system-ui, sans-serif', fontSize: '14px', fontStyle: 'italic', color: col,
        stroke: '#0b0f1f', strokeThickness: 4, align: 'center', wordWrap: { width: 230 },
      }).setOrigin(0.5, 1).setDepth(96000).setAlpha(0);
      this.barkText = t; this.barkWho = c;
      const life = 1800 + line.length * 45;
      this.tweens.add({ targets: t, alpha: 1, duration: 160 });
      this.tweens.add({ targets: t, alpha: 0, delay: life, duration: 400, onComplete: () => { if (this.barkText === t) { this.barkText = null; this.barkWho = null; } t.destroy(); } });
    });
  }

  floatText(x: number, y: number, txt: string, color: string, size = 15) {
    const t = this.add.text(isoX(x, y) + (Math.random() - 0.5) * 16, isoY(x, y) - 50, txt, { fontFamily: 'Palatino Linotype, Palatino, Georgia, serif', fontSize: `${size}px`, color, stroke: '#0b0f1f', strokeThickness: 3 }).setOrigin(0.5).setDepth(95000);
    this.texts.push(t);
    this.tweens.add({ targets: t, y: t.y - 34, alpha: 0, duration: 800, ease: 'Cubic.out', onComplete: () => { t.destroy(); this.texts = this.texts.filter((x) => x !== t); } });
  }

  initDust(place: string) {
    this.dust = [];
    (this as any).dustPlace = place;
    for (let i = 0; i < 46; i++) this.dust.push(this.newMote(place, true));
  }

  newMote(place: string, anywhere: boolean) {
    const W = this.W, H = this.H;
    const x = Math.random() * W, y = Math.random() * H;
    const s = place === 'ashen' ? { vx: 6, vy: 18, a: 0.5 } : place === 'belfry' ? { vx: 0, vy: -10, a: 0.35 } : place === 'ossuary' ? { vx: 3, vy: -6, a: 0.6 } : { vx: 2, vy: -3, a: 0.35 };
    return { x, y, vx: s.vx * (0.5 + Math.random()), vy: s.vy * (0.5 + Math.random()), a: s.a * Math.random(), s: anywhere ? Math.random() * 200 : 200 };
  }

  drawDust(dt: number) {
    const g = this.gDust; g.clear();
    const place = (this as any).dustPlace || 'archive';
    const col = place === 'ashen' ? 0xc9b8a8 : place === 'belfry' ? 0x9ff0ff : place === 'ossuary' ? 0xf0c26a : 0xd8d4ff;
    for (const m of this.dust) {
      m.s += dt * 0.05;
      m.x += (m.vx * dt) / 1000; m.y += (m.vy * dt) / 1000;
      if (m.x < 0 || m.y < 0 || m.x > this.W || m.y > this.H) Object.assign(m, this.newMote(place, false));
      const up = 40 + (m.s % 200);
      g.fillStyle(col, m.a);
      g.fillCircle(isoX(m.x, m.y), isoY(m.x, m.y) - up, place === 'ossuary' ? 1.8 : 1.4);
    }
  }

  // ---------------------------------------------------------------- HUD
  updateHud() {
    if (this.mode !== 'room' || !this.run) return;
    const run = this.run;
    const st = STANCES.find((s) => s.id === this.stance)!;
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
    const g = run.guardian;
    ui.setHud({
      hp: this.player.hp, maxHp: this.ps.maxHp, ward: this.ward, focus: this.focus, duo: this.duo, duoReady: this.duo >= 100 && this.companions.length > 0, duoName: this.companions.length ? this.duoName() : '',
      pulseCd: this.pulseCd, pulseMax: this.ps.pulseCd, pulseOff: run.offer.mod === 'glass-silence',
      stance: st.name, stanceColor: hex(st.color),
      room: run.room === ROOMS_PER_EXPEDITION ? 'Guardian' : `Chamber ${run.room + 1} of ${ROOMS_PER_EXPEDITION}`,
      fragments: run.fragments,
      companions: this.companions.map((c) => ({ name: c.def.name, hp: c.hp, max: c.maxHp, color: hex(c.def.tint), down: c.downT > 0 })),
      boss: g && !g.dead ? { name: g.def.name, hp: g.hp, max: g.maxHp, brk: g.brokenT > 0 ? g.brkMax : g.brk, brkMax: g.brkMax } : null,
      inRun: true,
    });
  }

  showRoomHints() {
    if (this.save.expeditions > 0 || this.run!.room > 1) return;
    const dev = input.device;
    if (this.run!.room === 0 && !this.hintsShown.has('controls')) {
      this.hintsShown.add('controls');
      const msg = dev === 'touch' ? 'Move with your left thumb. Strike, Heavy and Dodge are on the right.'
        : dev === 'pad' ? 'Left stick moves. A strikes, X heavy, B dodges, Y pulses. Hold LB for the command wheel.'
        : `WASD moves. Space or click strikes, E or right-click is heavy, Shift dodges${this.run!.offer.mod === 'glass-silence' ? '' : ', Q pulses'}.`;
      this.time.delayedCall(1200, () => ui.toast(msg, 6000));
      this.time.delayedCall(8000, () => ui.toast(dev === 'touch' ? 'Tap Wheel to slow time and change stance. Fill Focus to draw a cut.' : 'Tab opens the command wheel and slows time. When Focus is half full, press F to draw a cut.', 6000));
    }
  }
}

function summarize(names: string[]) {
  const c: Record<string, number> = {};
  for (const n of names) c[n] = (c[n] || 0) + 1;
  return Object.entries(c).map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(', ');
}

export const SKILL_EFFECT_NOTE = 'Skill ranks are permanent. Meals last one expedition.';
export { ECHOES, LORE };
