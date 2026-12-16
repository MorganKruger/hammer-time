import { randomMaterial } from '../config/materials.js';
import { ALLEY, DELIVERY } from '../config/world.js';
import { EVENTS } from '../config/constants.js';
import { STATIONS } from '../config/stations.js';
import { Npc } from '../entities/Npc.js';
import { mulberry32 } from '../world/Textures.js';

/**
 * A worker who wheels a cart of ore down the back alley, unloads a fresh pile
 * by the pile station, and leaves. Only comes when the shop is nearly out of
 * ore (DELIVERY.lowOreCount), then waits a bit and cools down afterwards.
 */
export class DeliverySystem {
  constructor(engine, registry) {
    this.bus = engine.bus;
    this.registry = registry;
    this.rng = mulberry32(555);
    this.npc = new Npc(engine.scene, this.rng, { cart: true, cartLoad: 'ore' });
    this.npc.root.visible = false;
    this.npc.tag = 'delivery';

    this.state = 'idle'; // idle | waiting | active
    this.timer = 0;
    this.cooldown = 0;
    this._toUnload = 0;
    this._unloadT = 0;
  }

  _oreLeft() {
    return this.registry.count((o) => o.kind === 'ore' && !this.registry.isOutside(o));
  }

  _rand([a, b]) { return a + this.rng() * (b - a); }

  update(dt) {
    this.npc.update(dt);

    switch (this.state) {
      case 'idle':
        this.cooldown -= dt;
        if (this.cooldown <= 0 && this._oreLeft() <= DELIVERY.lowOreCount) {
          this.state = 'waiting';
          this.timer = this._rand(DELIVERY.arriveDelaySec);
        }
        break;
      case 'waiting':
        if (this._oreLeft() > DELIVERY.lowOreCount) { this.state = 'idle'; break; }
        this.timer -= dt;
        if (this.timer <= 0) this._start();
        break;
      case 'active':
        if (this._toUnload > 0) {
          this._unloadT -= dt;
          if (this._unloadT <= 0) this._dropOne();
        }
        break;
    }
  }

  _start() {
    const side = this.rng() < 0.5 ? -1 : 1;
    const n = this.npc;
    const count = Math.round(this._rand(DELIVERY.oreCount));
    n.build({ cart: true, cartLoad: 'ore', tunic: 0x8a6f3a });
    n.root.position.set(side * ALLEY.entryX, 0, ALLEY.laneZ);
    n.root.visible = true;
    n.heading = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    this._count = count; this._dropped = 0; this._toUnload = 0;
    this.state = 'active';

    const [px, , pz] = STATIONS.pile.position;
    n.walkPath([
      { x: ALLEY.doorX, z: ALLEY.laneZ },
      {
        x: ALLEY.doorX, z: pz + 0.6, faceYaw: Math.PI,
        wait: count * DELIVERY.unloadIntervalSec + 1.5,
        onArrive: () => { this._toUnload = count; this._unloadT = 0.6; this.bus.emit(EVENTS.DELIVERY_ARRIVED, { count }); },
      },
      { x: ALLEY.doorX, z: ALLEY.laneZ },
      { x: -side * ALLEY.entryX, z: ALLEY.laneZ },
    ], {
      speed: DELIVERY.walkSpeed, after: 'hold',
      onDone: () => { n.root.visible = false; this.state = 'idle'; this.cooldown = DELIVERY.cooldownSec; },
    });
  }

  /** Tip one ore block off the cart onto the pile. */
  _dropOne() {
    const [px, , pz] = STATIONS.pile.position;
    const i = this._dropped++;
    this._toUnload--;
    this._unloadT = DELIVERY.unloadIntervalSec;
    this.npc.hideCartGood();
    this.registry.spawn({
      kind: 'ore',
      position: [
        px + ((i % 3) - 1) * 1.1 + (this.rng() - 0.5) * 1.1,
        1.1 + Math.floor(i / 3) * 0.8,
        pz + (Math.floor(i / 3) % 2 ? 0.5 : -0.5) * 1.2 + (this.rng() - 0.5) * 1.1,
      ],
      data: { material: randomMaterial(this.rng) },
    }).body.quaternion.setFromEuler((this.rng() - 0.5) * 1.4, this.rng() * 6.28, (this.rng() - 0.5) * 1.4);
  }
}
