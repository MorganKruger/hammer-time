import { EVENTS } from '../config/constants.js';
import { HEAT, MATERIALS } from '../config/materials.js';

/**
 * The heat-driven part of the crafting chain.
 *
 *  Smelter: ore that gets thrown into the housing is swallowed and queued. While the
 *  furnace is at or above that metal's melting point the batch progresses; the
 *  closer to the sweet spot (melt .. melt+sweetTol), the better the bar. Too cold
 *  stalls it, far too hot burns it. Finished bars slide out the chute at the front.
 *
 */
export class SmithingSystem {
  constructor({ engine, registry, smelter, quality }) {
    this.engine = engine; this.bus = engine.bus; this.registry = registry;
    this.smelter = smelter; this.quality = quality;
    this.queue = [];          // ore waiting to melt: { material }
    this.current = null;      // { material, progress, qSum, t }
    this._barsOut = 0;
  }

  _inside(f, o) {
    const p = o.body.position;
    return Math.abs(p.x - f.cx) < f.w / 2 && p.z > f.cz - f.d / 2 && p.z < f.cz + f.d / 2 && p.y < 2.2;
  }

  update(dt) {
    this._smelt(dt);
  }

  _smelt(dt) {
    const sm = this.smelter;
    for (const o of [...this.registry.all]) {
      if (o.kind !== 'ore' || !this._inside(sm, o)) continue;
      this.queue.push({ material: o.data.material ?? 'iron' });
      this.registry.remove(o, 'smelted');
      this.bus.emit(EVENTS.SMELT_ADDED, { material: o.data.material });
    }

    if (!this.current && this.queue.length) this.current = { ...this.queue.shift(), progress: 0, qSum: 0, t: 0 };
    const c = this.current;
    if (!c) { sm.status = sm.temp > 300 ? 'EMPTY' : 'COLD'; return; }

    const m = MATERIALS[c.material] ?? MATERIALS.iron;
    const over = sm.temp - m.melt;
    if (over < 0) { sm.status = `${m.short} needs ${m.melt}°`; return; }

    // 1 inside the sweet spot, falling to 0.5 at burnTol and 0.25 beyond; hotter burns slower.
    const q = over <= HEAT.sweetTol ? 1
      : over <= HEAT.burnTol ? 1 - 0.5 * (over - HEAT.sweetTol) / (HEAT.burnTol - HEAT.sweetTol)
      : 0.25;
    const rate = over > HEAT.burnTol ? 0.5 : 1;
    c.progress += dt * rate / HEAT.smeltSeconds;
    c.qSum += q * dt; c.t += dt;
    sm.status = `${m.short} ${Math.min(100, Math.floor(c.progress * 100))}%${over > HEAT.sweetTol ? ' TOO HOT' : ''}`;
    if (c.progress >= 1) this._finish(c, m);
  }

  _finish(c, m) {
    const sm = this.smelter, q = c.t > 0 ? c.qSum / c.t : 1;
    this.current = null;
    const bar = this.registry.spawn({
      kind: 'bar',
      position: [sm.outputPoint.x, sm.outputPoint.y, sm.outputPoint.z],
      data: { material: c.material, quality: q, heat: 0 },
    });
    bar.body.wakeUp();
    // Pops out the front at high speed, fanned toward the open floor of the shop.
    const a = (Math.random() - 0.5) * 0.25;
    bar.body.velocity.set(-6 + a * 8, 2.6, 10.2);
    bar.body.angularVelocity.set(0, (Math.random() - 0.5) * 6, 0);
    this.quality.record('smelting', q);
    this.bus.emit(EVENTS.SMELT_DONE, { bar, material: c.material, quality: q });
    sm.status = 'BAR READY';
  }
}
