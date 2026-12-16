import * as CANNON from 'cannon-es';
import { COLLISION, EVENTS, PHYSICS } from '../config/constants.js';
import { STATIONS } from '../config/stations.js';

const TOP_Y = 1.08;            // top face of the anvil
const HOP_TIME = 0.4;
const CATCH_SPEED = 1.2;       // it must hit the anvil at least this fast to be caught

/**
 * Anvil work. A bar or piece of equipment that hits the anvil while moving
 * bounces up onto the top face and settles there, pinned so the player can
 * hammer it. A couple of solid hits (more for heavier pieces) finish it; then
 * it is released again. Quality comes from how hard the hits were.
 */
export class AnvilSystem {
  constructor({ engine, registry, quality, selection }) {
    this.bus = engine.bus; this.registry = registry; this.quality = quality; this.selection = selection;
    [this.x, , this.z] = STATIONS.anvil.position;
    this.hop = null;           // { obj, t, from, to }
    this.piece = null;         // pinned object being worked
    this.hits = 0; this.need = 0; this.powerSum = 0;

    this._caught = null;       // object that just slammed into the anvil, handled next update
    this.bus.on('object:collide', ({ object, impactSpeed, other }) => {
      if (this._caught || this.piece || this.hop || other?.mass !== 0) return;
      if (Math.abs(other.position.x - this.x) > 0.1 || Math.abs(other.position.z - this.z) > 0.1) return; // not the anvil
      if (object.kind === 'ore' || object.kind === 'tool' || object.pinned || object.data?.shaped || impactSpeed < CATCH_SPEED) return;
      this._caught = object;
    });
    this.bus.on(EVENTS.HAMMER_HIT, ({ object, power }) => { if (object === this.piece) this._struck(power); });
    this.bus.on(EVENTS.DRAG_START, ({ object }) => { if (object === this.piece) this._release(false); });
    this.bus.on(EVENTS.OBJECT_REMOVED, ({ object }) => {
      if (object === this.piece) { this.piece = null; }
      if (this.hop?.obj === object) this.hop = null;
    });
  }

  static difficulty(o) {
    if (o.data?.difficulty) return o.data.difficulty;
    return o.kind === 'bar' || o.body.mass < 30 ? 1 : 2;
  }

  update(dt) {
    if (this.hop) return this._hopUpdate(dt);
    if (this.piece) { this._caught = null; return; }
    if (this._caught) { const o = this._caught; this._caught = null; if (this.registry.all.has(o)) this._startHop(o); }
  }

  _startHop(o) {
    const b = o.body;
    const half = o.body.shapes[0].halfExtents;
    const restY = TOP_Y + Math.min(half.y, half.z, half.x) + 0.02;   // lie flat on its smallest side
    const to = new CANNON.Vec3(this.x + (Math.random() - 0.5) * 0.3, restY, this.z);
    this.hop = { obj: o, t: 0, to, from: b.position.clone() };
    b.wakeUp();
    b.collisionFilterMask = COLLISION.DYNAMIC;        // ghost through the anvil while it arcs onto it
    b.angularVelocity.set(0, 0, 0);
  }

  _hopUpdate(dt) {
    const h = this.hop, b = h.obj.body;
    h.t += dt;
    const k = Math.min(1, h.t / HOP_TIME);
    // Ballistic arc: straight-line blend in xz, a parabola in y peaking above the anvil.
    const peak = Math.max(h.from.y, h.to.y) + 0.45;
    b.position.x = h.from.x + (h.to.x - h.from.x) * k;
    b.position.z = h.from.z + (h.to.z - h.from.z) * k;
    b.position.y = (1 - k) * h.from.y + k * h.to.y + 4 * (peak - (h.from.y + h.to.y) / 2) * k * (1 - k);
    b.velocity.set(0, 0, 0);
    // Tumble flat, keeping its heading around the vertical.
    b.quaternion.slerp(this._flatQuat(b), Math.min(1, dt * 14), b.quaternion);
    if (k < 1) return;
    this.hop = null;
    this._pin(h.obj, h.to);
  }

  _flatQuat(b) {
    const q = new CANNON.Quaternion(); q.setFromEuler(0, Math.PI / 2, 0); // long side along z, facing the player
    return q;
  }

  _pin(o, at) {
    const b = o.body;
    b.collisionFilterMask = COLLISION.STATIC | COLLISION.DYNAMIC;
    b.position.copy(at);
    b.quaternion.copy(this._flatQuat(b));
    b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    b.mass = 0; b.type = CANNON.Body.STATIC; b.updateMassProperties();
    b.aabbNeedsUpdate = true;
    o.pinned = true;
    this.piece = o;
    this.hits = 0; this.powerSum = 0;
    this.need = this.selection.selected?.hits ?? 1 + AnvilSystem.difficulty(o);
    if (!this.selection.selected) this.bus.emit(EVENTS.HUD_WARNING, { text: 'Select a template from the back wall first (hammer one)', durationSec: 2.2 });
    else this._say();
  }

  _struck(power = 1) {
    if (!this.selection.selected) {
      this.bus.emit(EVENTS.HUD_WARNING, { text: 'Select a template from the back wall first (hammer one)', durationSec: 2.2 });
      return;
    }
    this.hits++; this.powerSum += Math.min(1, power);
    const o = this.piece;
    o.setGlow?.(1);
    setTimeout(() => o.setGlow?.(0), 120);
    if (this.hits >= this.need) return this._finish();
    this._say();
  }

  _say() {
    this.bus.emit(EVENTS.HUD_WARNING, { text: `Anvil: ${this.hits}/${this.need} hits`, durationSec: 1.2 });
  }

  _finish() {
    const o = this.piece;
    const q = Math.max(0.4, Math.min(1, this.powerSum / this.hits + 0.2));
    this.quality.record('shaping', q);
    o.data.shaped = true;
    this.bus.emit(EVENTS.HUD_WARNING, { text: 'Worked!', durationSec: 1.2 });
    this.bus.emit(EVENTS.ANVIL_DONE, { object: o, quality: q });
    const tpl = this.selection.selected;
    if (o.kind === 'bar' && tpl) this._forgeInto(o, tpl, q);
    else this._release(true);
  }

  /** The worked bar becomes the chosen piece of equipment, hopping off the anvil. */
  _forgeInto(bar, tpl, q) {
    this.piece = null; bar.pinned = false;
    const p = bar.body.position;
    this.registry.remove(bar, 'forged');
    const item = this.registry.spawn({
      kind: 'equipment', position: [p.x, TOP_Y + 0.4, p.z],
      data: { equipmentId: tpl.id, material: bar.data.material, quality: q, shaped: true },
    });
    item.body.velocity.set(0, 2.4, 1.8);
    this.bus.emit(EVENTS.HUD_WARNING, { text: `Forged: ${tpl.item.name}`, durationSec: 1.6 });
  }

  _release(pop) {
    const o = this.piece; if (!o) return;
    const b = o.body;
    this.piece = null; o.pinned = false;
    b.mass = o._mass;
    b.type = CANNON.Body.DYNAMIC; b.updateMassProperties(); b.wakeUp();
    if (pop) b.velocity.set(0, 2.2, 1.6);             // hops off toward the player
  }
}
