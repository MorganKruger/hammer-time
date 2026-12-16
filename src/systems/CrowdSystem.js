import { Npc } from '../entities/Npc.js';
import { CROWD, LANES, STREET } from '../config/world.js';
import { mulberry32 } from '../world/Textures.js';

/**
 * The busy street: dozens of people walking lanes along the road and the
 * sidewalks, each carrying something. Now and then a passer-by on the near
 * sidewalk detours to the counter, browses for a few seconds, and moves on.
 *
 * `counterBusy()` lets the order-customer system claim the counter.
 */
export class CrowdSystem {
  constructor(engine, { counterBusy = () => false, seed = 7 } = {}) {
    this.rng = mulberry32(seed);
    this.counterBusy = counterBusy;
    this.npcs = [];
    this._browser = null;
    this._browseTimer = this._nextBrowse();

    for (const lane of LANES) {
      const spacing = (2 * STREET.limitX) / lane.count;
      for (let i = 0; i < lane.count; i++) {
        const npc = new Npc(engine.scene, this.rng, { cart: lane.zone === 'road' && this.rng() < CROWD.cartChance });
        npc.limit = STREET.limitX;
        const speed = lane.speed * (0.93 + this.rng() * 0.14);
        npc.placeInLane(-STREET.limitX + (i + this.rng() * 0.7) * spacing, lane.z, lane.dir, speed);
        npc.zone = lane.zone;
        this.npcs.push(npc);
      }
    }
  }

  /** The passer-by currently stopping in, if any. */
  get browser() { return this._browser; }

  _nextBrowse() {
    const [a, b] = CROWD.browseEverySec;
    return a + this.rng() * (b - a);
  }

  update(dt) {
    for (const n of this.npcs) n.update(dt);

    this._browseTimer -= dt;
    if (this._browseTimer > 0) return;
    this._browseTimer = this._nextBrowse();
    if (this._browser || this.counterBusy()) return;

    // Someone on the near sidewalk who is a few metres short of the counter.
    const candidates = this.npcs.filter((n) => n.zone === 'near' && n.mode === 'lane' && !n.tag && !n.fleeing
      && n.dir * (STREET.browseStandX - n.root.position.x) > 4 && n.dir * (STREET.browseStandX - n.root.position.x) < 14);
    if (!candidates.length) return;
    const npc = candidates[(this.rng() * candidates.length) | 0];
    const [wa, wb] = CROWD.browseWaitSec;
    const x = STREET.browseStandX;
    this._browser = npc;
    npc.walkPath([
      { x, z: npc.laneZ },
      { x, z: STREET.standZ, wait: wa + this.rng() * (wb - wa), faceYaw: 0 },
      { x: x + npc.dir * 2.5, z: npc.laneZ },
    ], { speed: npc.laneSpeed, after: 'lane', onDone: () => { this._browser = null; } });
  }
}
