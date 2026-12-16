import * as THREE from 'three';
import { EVENTS, GAME_STATES } from '../config/constants.js';
import { STREET } from '../config/world.js';
import { Npc } from '../entities/Npc.js';
import { mulberry32 } from '../world/Textures.js';
import { orderBillboardTexture } from '../world/Billboards.js';

const WALK_LANE_Z = -8.9;
const ENTRY_X = 14;
const BRIGHT = [0xb83a3a, 0x3a6ab8, 0x3aa05a, 0xc88a2a, 0x8a3ab8];

/**
 * The person whose order you are working on. They come along the sidewalk
 * from the street, stop at the counter while the order is active, then walk
 * off along the sidewalk. Driven entirely by bus events.
 */
export class CustomerManager {
  /** `days` and `interaction` let the customer be talked to (E) to take their order. */
  constructor(engine, { days, interaction }) {
    this.bus = engine.bus;
    this.days = days;
    this.rng = mulberry32(99);
    this.npc = new Npc(engine.scene, this.rng, { cargo: 'sack' });
    this.npc.root.visible = false;
    this.npc.tag = 'customer';
    this._count = 0;
    this._present = false;

    // Picture bubble floating above the customer's head.
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    this.sprite.scale.set(1.05, 1.18, 1);
    this.sprite.position.y = 2.7;
    this.sprite.visible = false;
    this.npc.root.add(this.sprite);

    // Invisible box around the customer to look at and press E on.
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.0, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.y = 1.0;
    this.hit.userData.noAim = true;
    this.npc.root.add(this.hit);
    interaction.register(this.hit, {
      prompt: () => (this.canTakeOrder ? 'Hit the customer with your hammer (or press E) to take their order' : null),
      onUse: () => this.takeOrder(),
    });

    this.bus.on(EVENTS.ORDER_STARTED, ({ order }) => this._arrive(order));
    this.bus.on(EVENTS.ORDER_COMPLETED, () => this._leave());
    this.bus.on(EVENTS.DAY_CHANGED, () => { this._present = false; this.npc.root.visible = false; this.npc.waving = false; this.sprite.visible = false; });
  }

  /** True while a customer is on their way to, at, or just leaving the counter. */
  get busy() { return this._present; }

  get canTakeOrder() { return this._present && this.days.state === GAME_STATES.CUSTOMER_ACTIVE && this.atCounter; }

  /** Accepts the order (a hammer blow on the customer, or E). Their wanted item gets a star on the template wall. */
  takeOrder() { if (this.canTakeOrder) this.days.advance(); }

  get atCounter() {
    const p = this.npc.root.position;
    return this.npc.speed < 0.05 && Math.abs(p.z - STREET.standZ) < 0.3 && Math.abs(p.x - STREET.counterStandX) < 0.3;
  }

  _arrive(order) {
    const side = this._count % 2 ? 1 : -1;
    const n = this.npc;
    n.build({
      cargo: order.type === 'creation' ? 'sack' : 'shield',
      tunic: BRIGHT[this._count++ % BRIGHT.length],
    });
    n.root.position.set(side * ENTRY_X, 0, WALK_LANE_Z);
    n.root.visible = true;
    n.heading = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    this._present = true;
    this.sprite.material.map?.dispose();
    this.sprite.material.map = orderBillboardTexture(order);
    this.sprite.material.needsUpdate = true;
    this.sprite.visible = true;
    const x = STREET.counterStandX;
    n.walkPath([
      { x, z: WALK_LANE_Z },
      { x, z: STREET.standZ, wait: Infinity, faceYaw: 0 }, // stands, facing the counter
    ], { speed: 2.2, after: 'hold' });
  }

  _leave() {
    const n = this.npc;
    n.waving = false;
    this.sprite.visible = false;
    if (!n.root.visible) return;
    const exit = (this._count % 2 ? 1 : -1) * ENTRY_X;
    n.walkPath([
      { x: n.root.position.x, z: n.root.position.z, wait: 4, faceYaw: 0 },   // lingers a moment, taking it in
      { x: STREET.counterStandX, z: WALK_LANE_Z },
      { x: exit, z: WALK_LANE_Z },
    ], { speed: 2.2, after: 'hold', onDone: () => { n.root.visible = false; this._present = false; } });
  }

  update(dt) {
    // Wave to get noticed until the player takes the order.
    this.npc.waving = this._present && this.atCounter && this.days.state === GAME_STATES.CUSTOMER_ACTIVE;
    this._t = (this._t ?? 0) + dt;
    this.sprite.position.y = 2.7 + Math.sin(this._t * 2.2) * 0.05;
    this.npc.update(dt);
  }
}
