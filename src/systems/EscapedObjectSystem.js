import { EVENTS } from '../config/constants.js';
import { THEFT } from '../config/world.js';
import { MATERIALS } from '../config/materials.js';

/**
 * Objects that leave the shop are gone for good: you cannot reach them. To keep
 * the object count down, street NPCs sometimes notice one, sprint over, grab it
 * and run off. Whatever nobody takes vanishes after THEFT.despawnAfterSec.
 */
export class EscapedObjectSystem {
  constructor(engine, registry, crowd) {
    this.bus = engine.bus;
    this.registry = registry;
    this.crowd = crowd;
    this.rng = Math.random;
  }

  update(dt) {
    for (const obj of [...this.registry.all]) {
      if (!this.registry.isOutside(obj)) { obj._outsideT = 0; obj._checkT = THEFT.firstCheckSec; continue; }

      const p = obj.body.position;
      obj._outsideT = (obj._outsideT ?? 0) + dt;
      if (p.y < -3 || obj._outsideT > THEFT.despawnAfterSec) { this.registry.remove(obj, 'lost'); continue; }

      obj._checkT = (obj._checkT ?? THEFT.firstCheckSec) - dt;
      if (obj._checkT > 0 || obj._claimed) continue;
      obj._checkT = THEFT.checkEverySec;
      if (obj.body.velocity.length() > THEFT.settleSpeed) continue; // still flying or sliding
      if (this.rng() < THEFT.chance) this._dispatch(obj);
    }
  }

  /** Send the nearest free walker to grab it. */
  _dispatch(obj) {
    const { x: ox, z: oz } = obj.body.position;
    let best = null, bestScore = Infinity;
    for (const n of this.crowd.npcs) {
      if (n.mode !== 'lane' || n.tag || n.fleeing || n.wheels.length || n.armMode !== 'swing') continue;
      const dx = Math.abs(n.root.position.x - ox), dz = Math.abs(n.laneZ - oz);
      if (dx > THEFT.maxDistance || dz > 14) continue; // nobody around: it will just vanish later
      const approaching = n.dir * (ox - n.root.position.x) > 0;
      const score = dx + dz + (approaching ? 0 : 10);
      if (score < bestScore) { best = n; bestScore = score; }
    }
    if (!best) return;

    obj._claimed = true;
    best.tag = 'thief';
    const color = MATERIALS[obj.data?.material]?.oreColor ?? 0x7a6f66;
    const run = best.laneSpeed * THEFT.runMultiplier;
    best.walkPath([
      {
        x: ox, z: oz, wait: 0.45,
        onArrive: (npc) => this._grab(npc, obj, color),
      },
      { x: ox + best.dir * 25, z: best.laneZ },
    ], {
      speed: run, after: 'lane',
      onDone: (npc) => { npc.tag = null; obj._claimed = false; },
    });
  }

  _grab(npc, obj, color) {
    if (!this.registry.all.has(obj)) return;                       // already gone
    const p = obj.body.position, q = npc.root.position;
    if (Math.hypot(p.x - q.x, p.z - q.z) > 2) return;              // it moved away
    this.registry.remove(obj, 'stolen');
    npc.setLoot(color, THEFT.runMultiplier);
    this.bus.emit(EVENTS.OBJECT_STOLEN, { object: obj, by: npc });
  }
}
