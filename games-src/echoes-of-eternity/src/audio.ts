import { platform } from './platform';
/**
 * All sound is synthesised with WebAudio, so the game ships no audio files.
 * A slow drone per place, bell tones for memory and loss, short noises for combat.
 */
type Place = 'title' | 'archive' | 'ashen' | 'belfry' | 'ossuary' | 'guardian';

const ROOTS: Record<Place, number> = { title: 55, archive: 55, ashen: 49, belfry: 41.2, ossuary: 61.7, guardian: 36.7 };

class Audio {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfxBus!: GainNode;
  musicBus!: GainNode;
  drone: { nodes: AudioNode[]; gain: GainNode } | null = null;
  place: Place | null = null;
  volume = 0.8;
  music = 0.6;
  private noiseBuf: AudioBuffer | null = null;
  private bellTimer = 0;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC() as AudioContext;
    this.master = this.ctx.createGain();
    this.master.gain.value = platform.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.music;
    this.musicBus.connect(this.master);
    const len = this.ctx.sampleRate * 1.5;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (this.place) { const p = this.place; this.place = null; this.setPlace(p); }
  }

  setVolumes(volume: number, music: number) {
    this.volume = volume; this.music = music;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(platform.muted ? 0 : volume, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(music, this.ctx.currentTime, 0.2);
  }

  setPlace(place: Place) {
    if (this.place === place) return;
    this.place = place;
    if (!this.ctx) return;
    const ctx = this.ctx;
    const old = this.drone;
    if (old) {
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.8);
      setTimeout(() => old.nodes.forEach((n) => { try { (n as OscillatorNode).stop?.(); n.disconnect(); } catch { /* */ } }), 4000);
    }
    const root = ROOTS[place];
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(place === 'guardian' ? 0.32 : 0.24, ctx.currentTime + 0.2, 1.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = place === 'belfry' ? 520 : 760;
    filter.Q.value = 0.7;
    filter.connect(gain);
    gain.connect(this.musicBus);
    const nodes: AudioNode[] = [gain, filter];
    const partials = place === 'guardian' ? [1, 1.5, 2.01, 3.02] : [1, 1.5, 2, 2.997];
    partials.forEach((p, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = root * p;
      o.detune.value = (i % 2 ? 1 : -1) * (3 + i * 2);
      const g = ctx.createGain();
      g.gain.value = [0.5, 0.22, 0.16, 0.08][i];
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.031;
      const lg = ctx.createGain();
      lg.gain.value = g.gain.value * 0.6;
      lfo.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(filter);
      o.start(); lfo.start();
      nodes.push(o, g, lfo, lg);
    });
    // Breath of wind/water.
    if (this.noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf; n.loop = true;
      const nf = ctx.createBiquadFilter();
      nf.type = 'bandpass'; nf.frequency.value = place === 'belfry' ? 300 : place === 'ashen' ? 900 : 600; nf.Q.value = 0.6;
      const ng = ctx.createGain(); ng.gain.value = place === 'archive' || place === 'title' ? 0.025 : 0.05;
      n.connect(nf); nf.connect(ng); ng.connect(gain);
      n.start();
      nodes.push(n, nf, ng);
    }
    this.drone = { nodes, gain };
  }

  /** Called every frame with real ms; plays a distant bell now and then. */
  tick(dtMs: number) {
    if (!this.ctx || !this.place) return;
    this.bellTimer -= dtMs;
    if (this.bellTimer <= 0) {
      this.bellTimer = 9000 + Math.random() * 14000;
      const root = ROOTS[this.place] * 8;
      const scale = [1, 1.2, 1.335, 1.5, 1.78, 2];
      this.bell(root * scale[Math.floor(Math.random() * scale.length)], 0.05, 5, this.musicBus);
    }
  }

  bell(freq: number, vol = 0.12, decay = 3, bus?: GainNode) {
    if (!this.ctx) return;
    const ctx = this.ctx; const t = ctx.currentTime;
    const out = ctx.createGain(); out.gain.value = 0; out.connect(bus || this.sfxBus);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + 0.01); out.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    [1, 2.76, 5.4, 8.93].forEach((p, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * p;
      const g = ctx.createGain(); g.gain.value = [1, 0.45, 0.25, 0.12][i];
      g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay / (1 + i));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + decay + 0.1);
    });
  }

  private noise(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass', sweepTo?: number) {
    if (!this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx; const t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(g); g.connect(this.sfxBus);
    n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', slideTo?: number) {
    if (!this.ctx) return;
    const ctx = this.ctx; const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }

  sfx(name: string) {
    if (!this.ctx) return;
    switch (name) {
      case 'swing': this.noise(0.12, 2200, 1.2, 0.12, 'bandpass', 900); break;
      case 'heavy': this.noise(0.25, 1200, 1, 0.18, 'bandpass', 300); break;
      case 'hit': this.tone(140, 0.12, 0.25, 'triangle', 60); this.noise(0.06, 3000, 2, 0.08); break;
      case 'hitHeavy': this.tone(90, 0.2, 0.32, 'triangle', 40); this.noise(0.1, 1500, 1, 0.14); break;
      case 'guard': this.tone(880, 0.12, 0.08, 'square', 600); break;
      case 'hurt': this.tone(220, 0.22, 0.2, 'sawtooth', 90); break;
      case 'dodge': this.noise(0.2, 600, 0.8, 0.1, 'bandpass', 2400); break;
      case 'perfect': this.bell(1320, 0.08, 1.2); break;
      case 'pulse': this.tone(220, 0.5, 0.14, 'sine', 880); this.bell(660, 0.06, 1.5); break;
      case 'break': this.noise(0.4, 5000, 3, 0.15, 'highpass'); this.bell(990, 0.08, 1.4); break;
      case 'die': this.bell(110, 0.1, 2.2); break;
      case 'focus': this.tone(110, 0.8, 0.12, 'sine', 55); break;
      case 'cut': this.noise(0.35, 4000, 1.5, 0.2, 'bandpass', 600); this.bell(1760, 0.08, 1.6); break;
      case 'duo': this.bell(330, 0.14, 3); this.bell(495, 0.1, 3); this.bell(660, 0.08, 3); break;
      case 'toll': this.bell(73.4, 0.22, 4); break;
      case 'shoot': this.tone(600, 0.18, 0.06, 'sine', 300); break;
      case 'ui': this.tone(660, 0.06, 0.05, 'sine'); break;
      case 'confirm': this.bell(880, 0.06, 0.8); break;
      case 'memory': this.bell(523, 0.12, 4); setTimeout(() => this.bell(784, 0.08, 4), 260); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.bell(f, 0.07, 2), i * 120)); break;
      case 'fall': this.tone(180, 1.6, 0.18, 'sine', 40); break;
      case 'door': this.bell(392, 0.08, 2); break;
      case 'pickup': this.tone(990, 0.1, 0.05, 'sine', 1320); break;
    }
  }
}

export const audio = new Audio();
