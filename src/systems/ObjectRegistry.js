import { EVENTS, SHOP } from '../config/constants.js';
import { ShopObject } from '../entities/ShopObject.js';

/**
 * Single place that creates and destroys loose shop objects, so the rest of the
 * game can count them, find them, and clean them up without owning them.
 */
export class ObjectRegistry {
  constructor(engine, stations) {
    this.engine = engine;
    this.stations = stations;
    this.all = new Set();
  }

  spawn(opts) {
    const obj = new ShopObject(this.engine.physics, this.engine.scene, { bus: this.engine.bus, ...opts });
    this.all.add(obj);
    this.stations.track(obj);
    this.engine.bus.emit(EVENTS.OBJECT_SPAWNED, { object: obj });
    return obj;
  }

  remove(obj, reason = 'removed') {
    if (!this.all.delete(obj)) return;
    this.stations.untrack(obj);
    obj.destroy();
    this.engine.bus.emit(EVENTS.OBJECT_REMOVED, { object: obj, reason });
  }

  /** Outside the shop footprint (street, alley) or fallen out of the world. */
  isOutside(obj) {
    const p = obj.body.position;
    return Math.abs(p.x) > SHOP.width / 2 + 0.3
      || Math.abs(p.z) > SHOP.depth / 2 + 0.3
      || p.y < -3;
  }

  count(predicate = () => true) {
    let n = 0;
    for (const o of this.all) if (predicate(o)) n++;
    return n;
  }
}
