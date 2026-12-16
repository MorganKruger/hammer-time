import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { COLLISION, EVENTS, GAME_STATES } from '../config/constants.js';
import { ICON_ITEMS } from '../config/orders.js';
import { STREET } from '../config/world.js';
import { orderBillboardTexture } from '../world/Billboards.js';

const COUNTER_TOP = 1.12;
const HOP_TIME = 0.4;
const STAY_AFTER_HIT = 80;      // seconds a browsing customer waits once you hammer them
const TAKE_DELAY = 0.9;         // an item sits on the counter this long before it is picked up

/**
 * The shop counter as a place of business.
 *
 *  - Hammering a customer standing at the counter makes them stay (a browsing
 *    passer-by waits a long time; an order customer gives you their order) and
 *    puts a star on the template of the piece they want.
 *  - A finished piece hammered toward the counter hops up and rests on top,
 *    just like a bar onto the anvil. A customer who wants it takes it and pays.
 */
export class CounterSystem {
  constructor({ engine, registry, days, demand, customers, crowd, catalog }) {
    this.bus = engine.bus; this.registry = registry; this.days = days; this.demand = demand;
    this.customers = customers; this.crowd = crowd;
    this.items = new Map(catalog.map((c) => [c.id, c]));
    this.ids = catalog.map((c) => c.id);
    this.rng = Math.random;

    // Invisible hit targets that follow the customers (parked underground when nobody is there).
    const mk = (hit) => { const b = engine.physics.addStaticBox([0.5, 1.0, 0.4], [0, -50, 0]); b.onHammer = hit; return b; };
    this.orderBody = mk(() => this.customers.takeOrder());
    this.browseBody = mk(() => this._hammerBrowser());

    // The browsing customer's own state.
    this.cur = null;            // { npc, want, committed, served }
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    this.sprite.scale.set(1.05, 1.18, 1); this.sprite.position.y = 2.7; this.sprite.visible = false;
    this._tex = new Map();
    this._hop = null;
    this._caught = null;
    this._orderStar = null;
    this._t = 0;

    // Star for the order customer's item while their order is being made.
    this.bus.on(EVENTS.STATE_CHANGED, ({ from, to }) => {
      if (to === GAME_STATES.CRAFTING) {
        const ids = ICON_ITEMS[this.days.order?.icon];
        if (ids) { this._orderStar = ids[0]; this.demand.add(this._orderStar); }
      } else if (from === GAME_STATES.CRAFTING) this._clearOrderStar();
    });
    this.bus.on(EVENTS.DAY_CHANGED, () => this._clearOrderStar());

    // Anything equipment-like that slams into the counter gets caught.
    this.bus.on('object:collide', ({ object, impactSpeed, other }) => {
      if (this._caught || this._hop || object.kind !== 'equipment' || object.onCounter || impactSpeed < 1.2) return;
      if (other?.mass !== 0 || Math.abs(other.position.x) > 0.1 || Math.abs(other.position.z + 5.5) > 0.1) return;
      this._caught = object;
    });
    this.bus.on(EVENTS.OBJECT_REMOVED, ({ object }) => { if (this._hop?.obj === object) this._hop = null; });
  }

  _clearOrderStar() {
    if (this._orderStar) { this.demand.remove(this._orderStar); this._orderStar = null; }
  }

  // ---- browsing customer ---------------------------------------------------

  _atStand(npc) {
    const p = npc.root.position;
    return npc.speed < 0.05 && Math.abs(p.z - STREET.standZ) < 0.3 && Math.abs(p.x - STREET.browseStandX) < 0.3;
  }

  _price(id) { return Math.round((25 + (this.items.get(id)?.mass ?? 20) * 3) * this.days.payMultiplier); }

  _hammerBrowser() {
    const c = this.cur;
    if (!c || c.served || !this._atStand(c.npc)) return;
    if (c.committed) return this._say('This customer is already waiting for it');
    c.committed = true;
    this.demand.add(c.want);
    c.npc._wait = STAY_AFTER_HIT;                      // stays a lot longer
    this._say(`They'll wait for a ${this.items.get(c.want).name} (starred on the wall)`);
  }

  _say(text) { this.bus.emit(EVENTS.HUD_WARNING, { text, durationSec: 2 }); }

  _track() {
    const b = this.crowd.browser;
    if (this.cur && this.cur.npc !== b) this._dropBrowser();
    if (b && !this.cur) {
      const want = this.ids[(this.rng() * this.ids.length) | 0];
      this.cur = { npc: b, want, committed: false, served: false };
    }
    const c = this.cur;
    const here = !!c && this._atStand(c.npc);
    if (c && !here && c.committed && !c.served && c.npc.speed > 0.3 && Math.abs(c.npc.root.position.z - STREET.standZ) > 0.6) this._dropBrowser();
    const show = here && !c.served;
    if (show) {
      if (this.sprite.parent !== c.npc.root) c.npc.root.add(this.sprite);
      if (this._shownWant !== c.want) {
        const item = this.items.get(c.want);
        this.sprite.material.map = this._tex.get(c.want)
          ?? (this._tex.set(c.want, orderBillboardTexture({ icon: c.want, type: 'creation', item: item.name })), this._tex.get(c.want));
        this.sprite.material.needsUpdate = true; this._shownWant = c.want;
      }
      this.sprite.position.y = 2.7 + Math.sin(this._t * 2.2) * 0.05;
    }
    this.sprite.visible = show;
    this._park(this.browseBody, here && !c.served, STREET.browseStandX);
    this._park(this.orderBody, this.customers.canTakeOrder, STREET.counterStandX);
  }

  _dropBrowser() {
    const c = this.cur; this.cur = null; this._shownWant = null;
    if (c?.committed && !c.served) this.demand.remove(c.want);
    this.sprite.visible = false;
  }

  _park(body, active, x) {
    body.position.set(x, active ? 1.0 : -50, STREET.standZ);
    body.aabbNeedsUpdate = true;
  }

  // ---- items on the counter ----------------------------------------------------

  update(dt) {
    this._t += dt;
    this._track();
    if (this._hop) this._hopUpdate(dt);
    else if (this._caught) {
      const o = this._caught; this._caught = null;
      if (this.registry.all.has(o)) this._startHop(o);
    }
    for (const o of this.registry.all) {
      if (!o.onCounter) continue;
      if (o.body.position.y < 0.9 || Math.abs(o.body.position.z + 5.5) > 1) { o.onCounter = false; continue; } // knocked off
      if ((o.counterT += dt) >= TAKE_DELAY && this._offer(o)) break;
    }
  }

  /** A customer who wants this piece takes it and pays. Returns true if it was taken. */
  _offer(o) {
    const id = o.data?.equipmentId;
    const c = this.cur;
    if (c && !c.served && this._atStand(c.npc) && c.want === id) {
      const pay = this._price(id);
      this.days.earn(pay);
      if (c.committed) this.demand.remove(id);
      c.served = true; c.npc._wait = 1.5;
      this.sprite.visible = false;
      this.registry.remove(o, 'sold');
      this._say(`Sold ${this.items.get(id).name} for ${pay} gold`);
      return true;
    }
    if (this.customers.atCounter && this.days.state === GAME_STATES.CRAFTING && ICON_ITEMS[this.days.order?.icon]?.includes(id)) {
      this.registry.remove(o, 'sold');
      this.days.advance();                              // the order completes and pays
      return true;
    }
    return false;
  }

  _startHop(o) {
    const b = o.body, h = b.shapes[0].halfExtents;
    const x = Math.max(-2.4, Math.min(2.4, b.position.x));
    this._hop = { obj: o, t: 0, from: b.position.clone(), to: new CANNON.Vec3(x, COUNTER_TOP + h.y + 0.03, -5.55) };
    b.wakeUp();
    b.collisionFilterMask = COLLISION.DYNAMIC;
    b.angularVelocity.set(0, 0, 0);
  }

  _hopUpdate(dt) {
    const h = this._hop, b = h.obj.body;
    h.t += dt;
    const k = Math.min(1, h.t / HOP_TIME);
    const peak = Math.max(h.from.y, h.to.y) + 0.5;
    b.position.x = h.from.x + (h.to.x - h.from.x) * k;
    b.position.z = h.from.z + (h.to.z - h.from.z) * k;
    b.position.y = (1 - k) * h.from.y + k * h.to.y + 4 * (peak - (h.from.y + h.to.y) / 2) * k * (1 - k);
    b.velocity.set(0, 0, 0);
    const flat = new CANNON.Quaternion(); flat.setFromEuler(0, 0, 0);
    b.quaternion.slerp(flat, Math.min(1, dt * 14), b.quaternion);
    if (k < 1) return;
    this._hop = null;
    b.collisionFilterMask = COLLISION.STATIC | COLLISION.DYNAMIC;
    b.quaternion.copy(flat);
    b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0);
    h.obj.onCounter = true; h.obj.counterT = 0;
  }
}
