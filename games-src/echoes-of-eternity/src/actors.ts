import Phaser from 'phaser';
import { Dir, isoX, isoY, pickDiagonal } from './iso';
import type { EnemyDef, CompanionDef, EnemyKind } from './data';

/** Logical atlas -> texture keys it is spread across. */
export const ATLASES: Record<string, string[]> = {
  bearer: ['bearer'], husk: ['husk'], warden: ['warden'], seeker: ['seeker'], bk: ['bellkeeper-0', 'bellkeeper-1'],
};
const ONLY_SE = new Set(['bk']);
const LOOPING = new Set(['idle', 'move', 'guard']);

export class AnimBank {
  has: Record<string, Record<string, Set<Dir>>> = {};
  constructor(scene: Phaser.Scene) {
    for (const [atlas, keys] of Object.entries(ATLASES)) {
      const groups: Record<string, { key: string; frame: string; i: number }[]> = {};
      for (const key of keys) {
        const tex = scene.textures.get(key);
        for (const name of tex.getFrameNames()) {
          const [dir, anim, idx] = name.split('/');
          if (ONLY_SE.has(atlas) && dir !== 'SE') continue;
          const g = (groups[`${dir}/${anim}`] ||= []);
          g.push({ key, frame: name, i: Number(idx) });
        }
      }
      this.has[atlas] = {};
      for (const [k, frames] of Object.entries(groups)) {
        const [dir, anim] = k.split('/') as [Dir, string];
        frames.sort((a, b) => a.i - b.i);
        (this.has[atlas][anim] ||= new Set()).add(dir);
        scene.anims.create({
          key: `${atlas}:${dir}:${anim}`,
          frames: frames.map((f) => ({ key: f.key, frame: f.frame })),
          frameRate: anim === 'move' ? 12 : anim === 'idle' ? 6 : 14,
          repeat: LOOPING.has(anim) ? -1 : 0,
        });
      }
    }
  }
  resolve(atlas: string, dir: Dir, anim: string): { key: string; flip: boolean } | null {
    const dirs = this.has[atlas]?.[anim];
    if (!dirs || !dirs.size) return null;
    if (dirs.has(dir)) return { key: `${atlas}:${dir}:${anim}`, flip: false };
    const mirror: Record<Dir, Dir> = { SW: 'SE', SE: 'SW', NW: 'NE', NE: 'NW' };
    if (dirs.has(mirror[dir])) return { key: `${atlas}:${mirror[dir]}:${anim}`, flip: true };
    const west = dir === 'SW' || dir === 'NW';
    if (dirs.has('SE')) return { key: `${atlas}:SE:${anim}`, flip: west };
    const any = [...dirs][0];
    return { key: `${atlas}:${any}:${anim}`, flip: false };
  }
  firstFrame(atlas: string): { key: string; frame: string } {
    const r = this.resolve(atlas, 'SE', 'idle')!;
    return { key: ATLASES[atlas][0], frame: r.key.split(':').slice(1).join('/') + '/0' };
  }
}

let nextId = 1;

export class Actor {
  id = nextId++;
  x: number; y: number;
  vx = 0; vy = 0;
  r: number;
  hp: number; maxHp: number;
  dir: Dir = 'SE';
  aim = Math.PI / 4; // world-space facing angle
  state = 'idle';
  stateT = 0;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  atlas: string;
  baseTint = 0xffffff;
  flashT = 0;
  dead = false;
  scale: number;
  lift = 0; // screen-space vertical offset (spawn rise, knockback hop)

  constructor(public scene: Phaser.Scene, public bank: AnimBank, atlas: string, x: number, y: number, r: number, hp: number, scale = 0.5, shadowScale = 0.7) {
    this.atlas = atlas; this.x = x; this.y = y; this.r = r; this.hp = hp; this.maxHp = hp; this.scale = scale;
    const ff = bank.firstFrame(atlas);
    this.shadow = scene.add.ellipse(0, 0, 60 * shadowScale, 26 * shadowScale, 0x000000, 0.38).setDepth(-400);
    this.sprite = scene.add.sprite(0, 0, ff.key, ff.frame).setOrigin(0.5, 0.95).setScale(scale);
    this.play('idle');
    this.sync();
  }

  play(anim: string, opts: { duration?: number; force?: boolean; repeat?: number } = {}) {
    const r = this.bank.resolve(this.atlas, this.dir, anim) || this.bank.resolve(this.atlas, this.dir, 'idle');
    if (!r) return;
    this.sprite.setFlipX(r.flip);
    const cur = this.sprite.anims.currentAnim?.key;
    if (cur === r.key && this.sprite.anims.isPlaying && !opts.force) return;
    const cfg: Phaser.Types.Animations.PlayAnimationConfig = { key: r.key };
    if (opts.duration) cfg.duration = opts.duration;
    if (opts.repeat !== undefined) cfg.repeat = opts.repeat;
    this.sprite.play(cfg);
  }

  /** Turn to face a world-space vector (quantised to the four art diagonals). */
  face(vx: number, vy: number, hysteresis = 12) {
    if (Math.abs(vx) + Math.abs(vy) < 0.0001) return;
    this.aim = Math.atan2(vy, vx);
    this.dir = pickDiagonal(vx, vy, this.dir, hysteresis);
  }

  setState(s: string) { this.state = s; this.stateT = 0; }

  flash(ms = 70) { this.flashT = ms; this.sprite.setTintFill(0xffffff); }

  sync() {
    const sx = isoX(this.x, this.y), sy = isoY(this.x, this.y);
    this.sprite.setPosition(sx, sy - this.lift);
    this.shadow.setPosition(sx, sy);
    this.sprite.setDepth(sy);
  }

  tickFlash(dt: number) {
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) {
        this.sprite.clearTint();
        if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
      }
    }
  }

  destroy() { this.sprite.destroy(); this.shadow.destroy(); }
}

export interface AttackSpec {
  name: string; shape: 'arc' | 'circle' | 'nova' | 'projectile' | 'marks' | 'charge' | 'summon';
  windup: number; active: number; recovery: number; damage: number;
  range: number; arc?: number; radius?: number; count?: number;
  anim?: string; // single anim covering the whole attack (bellkeeper)
  tx?: number; ty?: number; marks?: { x: number; y: number }[];
}

export class Enemy extends Actor {
  def: EnemyDef;
  kind: EnemyKind;
  brk = 0; brkMax: number; brokenT = 0; lastHitT = 0;
  atk: AttackSpec | null = null; atkHit = false; atkCount = 0;
  cooldown = 600;
  speed: number; dmgMul = 1;
  targetId = 0; tauntT = 0;
  burnT = 0; burnDps = 0;
  spawnT = 700;
  phase2 = false;
  finisher = false; // guardian at zero health, waiting for the last strike
  guardT = 0;
  strafe = Math.random() < 0.5 ? 1 : -1;
  constructor(scene: Phaser.Scene, bank: AnimBank, def: EnemyDef, x: number, y: number, hpMul: number, dmgMul: number, speedMul: number) {
    super(scene, bank, def.atlas === 'bellkeeper' ? 'bk' : def.atlas, x, y, def.radius, Math.round(def.hp * hpMul), def.scale, def.shadow);
    this.def = def; this.kind = def.kind;
    this.brkMax = def.breakMax * (def.guardian ? 1 : Math.sqrt(hpMul));
    this.speed = def.speed * speedMul;
    this.dmgMul = dmgMul;
    if (def.tint) { this.baseTint = def.tint; this.sprite.setTint(def.tint); }
    this.sprite.setAlpha(0);
  }
}

export class Companion extends Actor {
  def: CompanionDef;
  attackCd = 800;
  tauntCd = 1500;
  healCd = 3000;
  downT = 0;
  glow: Phaser.GameObjects.Ellipse;
  slot: number;
  constructor(scene: Phaser.Scene, bank: AnimBank, def: CompanionDef, x: number, y: number, slot: number) {
    super(scene, bank, 'bearer', x, y, 13, 80, 0.47, 0.6);
    this.def = def; this.slot = slot;
    this.baseTint = def.tint;
    // Shift the shared hooded sprite's hue so each companion reads at a glance.
    const col = Phaser.Display.Color.IntegerToColor(def.tint);
    const fx = (this.sprite as any).preFX?.addColorMatrix?.();
    if (fx) {
      fx.hue(col.h * 360 - 228);
      fx.saturate(0.35, true);
      fx.brightness(1.25, true);
    } else {
      this.sprite.setTint(def.tint);
    }
    this.glow = scene.add.ellipse(0, 0, 70, 30, def.tint, 0.18).setDepth(-399).setBlendMode(Phaser.BlendModes.ADD);
  }
  sync() { super.sync(); this.glow?.setPosition(this.shadow.x, this.shadow.y); }
  destroy() { super.destroy(); this.glow.destroy(); }
}
