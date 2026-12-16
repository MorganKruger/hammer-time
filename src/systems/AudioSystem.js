import { EVENTS } from '../config/constants.js';

const FOOTSTEP_STONE = [
  './assets/sfx/footstep_stone_1.wav',
  './assets/sfx/footstep_stone_2.wav',
  './assets/sfx/footstep_stone_3.wav',
];

const SFX = {
  hitMetal: './assets/sfx/hit_hammer_metal.wav',
  hitOre: './assets/sfx/hit_hammer_ore.wav',
  hitWood: './assets/sfx/hit_hammer_wood.wav',
  collideMetalHeavy: './assets/sfx/collide_metal_heavy.wav',
  collideMetalLight: './assets/sfx/collide_metal_light.wav',
  collideStone: './assets/sfx/collide_stone.wav',
  collideWood: './assets/sfx/collide_wood.wav',
  quench: './assets/sfx/quench_sizzle.wav',
};

/**
 * Plays footstep, hammer impact, and object collision SFX using Web Audio API.
 * Lazily unlocks on first user gesture.
 */
export class AudioSystem {
  constructor(bus, player) {
    this.bus = bus;
    this.player = player;
    this._ctx = null;
    this._buffers = new Map();
    this._stepDist = 0;
    this._lastPos = null;
    this._lastCollideAt = new Map();

    const unlock = () => this._ensureContext();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    bus.on(EVENTS.HAMMER_HIT, ({ object }) => this._onHammerHit(object));
    bus.on('object:collide', ({ object, impactSpeed }) => this._onObjectCollide(object, impactSpeed));
  }

  _ensureContext() {
    if (!this._ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this._ctx = new AC();
    }
    if (this._ctx?.state === 'suspended') this._ctx.resume();
    return this._ctx;
  }

  async _play(url, volume = 0.6, pitchJitter = 0.08) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      let buf = this._buffers.get(url);
      if (!buf) {
        const res = await fetch(url);
        const arr = await res.arrayBuffer();
        buf = await ctx.decodeAudioData(arr);
        this._buffers.set(url, buf);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0.02, Math.min(1, volume));
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {
      // Ignore decode/fetch errors if audio context isn't ready
    }
  }

  _onHammerHit(obj) {
    const kind = obj?.kind;
    if (kind === 'ore') this._play(SFX.hitOre, 0.85, 0.1);
    else if (kind === 'tool') this._play(SFX.hitWood, 0.75, 0.1);
    else this._play(SFX.hitMetal, 0.85, 0.08);
  }

  _onObjectCollide(obj, impactSpeed) {
    if (impactSpeed < 1.2) return;
    const now = performance.now();
    const id = obj?.id ?? 0;
    if (now - (this._lastCollideAt.get(id) ?? 0) < 120) return;
    this._lastCollideAt.set(id, now);

    const vol = Math.min(0.85, (impactSpeed - 1.0) / 10);
    const kind = obj?.kind;
    if (kind === 'ore') this._play(SFX.collideStone, vol, 0.12);
    else if (kind === 'tool') this._play(SFX.collideWood, vol, 0.12);
    else this._play(impactSpeed > 5 ? SFX.collideMetalHeavy : SFX.collideMetalLight, vol, 0.1);
  }

  update() {
    if (!this.player) return;
    const p = this.player.body.position;
    if (!this._lastPos) {
      this._lastPos = { x: p.x, z: p.z };
      return;
    }
    const dx = p.x - this._lastPos.x;
    const dz = p.z - this._lastPos.z;
    this._lastPos.x = p.x;
    this._lastPos.z = p.z;

    this._stepDist += Math.hypot(dx, dz);
    if (this._stepDist >= 1.65) {
      this._stepDist = 0;
      const clip = FOOTSTEP_STONE[Math.floor(Math.random() * FOOTSTEP_STONE.length)];
      this._play(clip, 0.35, 0.1);
    }
  }
}
