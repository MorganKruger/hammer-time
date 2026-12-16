import * as THREE from 'three';

// Shared geometry and materials: dozens of NPCs, few unique GPU resources.
const G = {
  torso: new THREE.BoxGeometry(0.44, 0.6, 0.26),
  head: new THREE.SphereGeometry(0.13, 12, 10),
  leg: new THREE.BoxGeometry(0.15, 0.62, 0.17),
  arm: new THREE.BoxGeometry(0.1, 0.52, 0.1),
  hand: new THREE.SphereGeometry(0.055, 8, 6),
  hood: new THREE.ConeGeometry(0.15, 0.3, 8),
  cap: new THREE.CylinderGeometry(0.14, 0.16, 0.09, 10),
  sack: new THREE.SphereGeometry(0.3, 10, 8),
  barrel: new THREE.CylinderGeometry(0.2, 0.21, 0.5, 12),
  hoop: new THREE.CylinderGeometry(0.215, 0.215, 0.04, 12),
  box: new THREE.BoxGeometry(1, 1, 1),
  rod: new THREE.CylinderGeometry(0.03, 0.03, 1, 6),
  disc: new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14),
  bucket: new THREE.CylinderGeometry(0.13, 0.1, 0.22, 10),
  wheel: new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12),
  log: new THREE.CylinderGeometry(0.07, 0.07, 0.8, 8),
  tip: new THREE.ConeGeometry(0.06, 0.25, 6),
};
const mats = new Map();
const mat = (hex, metal = 0, rough = 0.9) => {
  const k = `${hex}-${metal}`;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: hex, metalness: metal, roughness: metal ? 0.45 : rough }));
  return mats.get(k);
};

const TUNIC = [0x7a4b3a, 0x3f5b7a, 0x5c7a46, 0x8a6f3a, 0x6a4a7a, 0x7a3a3a, 0x4a4a52, 0x9a8a6a, 0x2f5a5a];
const PANTS = [0x3a3028, 0x2f3a45, 0x4a3b2a, 0x3b3b3b, 0x4a4030];
const SKIN = [0xe0b896, 0xc99772, 0x9a6b4a, 0x70492f, 0xf0c8a8];
const HATS = [0x4a3a2a, 0x6a2f2f, 0x2f4a6a, 0x3a3a3a, 0x7a6a3a];
const WOOD = 0x7a5230;
const STEEL = 0xaab2b9;

export const CARGO_KINDS = ['sack', 'barrel', 'crate', 'spear', 'pickaxe', 'shield', 'tools', 'logs', 'anvil', 'plank', 'none'];

const pick = (rng, arr) => arr[(rng() * arr.length) | 0];
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function part(geo, color, { x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, shadow = false, metal = 0 } = {}) {
  const m = new THREE.Mesh(geo, mat(color, metal));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = shadow;
  return m;
}

/**
 * A person built from primitives, carrying something. Two ways to move:
 *   lane   walks back and forth along a street lane forever (wraps at the ends)
 *   path   follows waypoints (optionally waiting at some), then resumes the lane or holds
 */
export class Npc {
  constructor(scene, rng, { cargo, cart = false, tunic, speed = 1.3 } = {}) {
    this.rng = rng;
    this.root = new THREE.Group();
    scene.add(this.root);

    this.mode = 'lane';
    this.laneZ = 0; this.dir = 1; this.laneSpeed = speed; this.limit = 72;
    this.speed = 0;
    this.heading = Math.PI / 2;
    this.phase = rng() * 6.28;
    this._t = rng() * 100;
    this._wobble = 0.1 + rng() * 0.15;

    this.path = null; this.pathIdx = 0; this.pathSpeed = 1.4; this.after = 'lane'; this.onDone = null;
    this._wait = null;
    this.tag = null; // free slot for owners (e.g. 'browsing')
    this.waving = false; // raise an arm and wave (customers at the counter)

    this.build({ cargo, cart, tunic });
  }

  /** (Re)create the model. Called on construction and when a lane NPC wraps around. */
  build({ cargo, cart = false, tunic, cartLoad } = {}) {
    const rng = this.rng;
    this.root.clear();
    this.wheels = [];
    this.cartGroup = null;
    this.cartGoods = [];
    this.fleeing = false;   // true while running off with loot
    this.runMultiplier = 2.4;

    this.model = new THREE.Group();
    this.model.scale.setScalar(0.92 + rng() * 0.16);
    this.root.add(this.model);
    this.body = new THREE.Group();
    this.model.add(this.body);

    const tunicC = tunic ?? pick(rng, TUNIC);
    const skin = pick(rng, SKIN);
    this.body.add(
      part(G.torso, tunicC, { y: 1.05, shadow: true }),
      part(G.head, skin, { y: 1.5 }),
    );

    // Headwear.
    const hat = rng();
    if (hat < 0.3) this.body.add(part(G.hood, pick(rng, HATS), { y: 1.68 }));
    else if (hat < 0.55) this.body.add(part(G.cap, pick(rng, HATS), { y: 1.62 }));

    // Legs hang from hip pivots; arms from shoulder pivots.
    const pantsC = pick(rng, PANTS);
    const pivot = (x, y, geo, color, off) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      g.add(part(geo, color, { y: off }));
      return g;
    };
    this.legL = pivot(-0.11, 0.78, G.leg, pantsC, -0.31);
    this.legR = pivot(0.11, 0.78, G.leg, pantsC, -0.31);
    this.model.add(this.legL, this.legR);
    this.armL = pivot(-0.29, 1.31, G.arm, tunicC, -0.24);
    this.armR = pivot(0.29, 1.31, G.arm, tunicC, -0.24);
    this.armL.add(part(G.hand, skin, { y: -0.52 }));
    this.armR.add(part(G.hand, skin, { y: -0.52 }));
    this.body.add(this.armL, this.armR);

    this.armMode = 'swing';
    this._cargo(cart ? 'none' : (cargo ?? pick(rng, CARGO_KINDS)));
    if (cart) this._cart(cartLoad);
  }

  // ---- cargo -----------------------------------------------------------------

  _cargo(kind) {
    const b = this.body, rng = this.rng;
    switch (kind) {
      case 'sack':
        b.add(part(G.sack, 0x9c8458, { y: 1.15, z: -0.3, sx: 0.9, sy: 1.1, sz: 0.8, shadow: true }),
          part(G.tip, 0x9c8458, { y: 1.55, z: -0.3, sx: 1.2, sy: 0.7, sz: 1.2 }));
        break;
      case 'barrel':
        b.add(part(G.barrel, WOOD, { x: 0.2, y: 1.7, shadow: true }),
          part(G.hoop, 0x333333, { x: 0.2, y: 1.58 }), part(G.hoop, 0x333333, { x: 0.2, y: 1.82 }));
        this.armMode = 'raiseR';
        break;
      case 'crate':
        b.add(part(G.box, 0x8a6a40, { y: 1.0, z: 0.42, sx: 0.5, sy: 0.34, sz: 0.4, shadow: true }));
        this.armMode = 'front';
        break;
      case 'anvil':
        b.add(part(G.box, 0x3a3f46, { y: 1.0, z: 0.42, sx: 0.22, sy: 0.14, sz: 0.46, shadow: true, metal: 0.6 }),
          part(G.box, 0x30353b, { y: 0.88, z: 0.42, sx: 0.3, sy: 0.12, sz: 0.3, metal: 0.6 }));
        this.armMode = 'front';
        break;
      case 'spear': {
        const g = new THREE.Group();
        g.position.set(0.27, 1.45, 0); g.rotation.x = -0.25;
        g.add(part(G.rod, WOOD, { sy: 2.7, rx: Math.PI / 2 }), part(G.tip, STEEL, { z: 1.45, rx: Math.PI / 2, metal: 0.8 }));
        b.add(g); this.armMode = 'raiseR';
        break;
      }
      case 'pickaxe': {
        const g = new THREE.Group();
        g.position.set(0.28, 1.4, -0.05); g.rotation.z = -0.35;
        g.add(part(G.rod, WOOD, { sy: 1.2 }), part(G.box, STEEL, { y: 0.55, sx: 0.5, sy: 0.07, sz: 0.07, metal: 0.8 }));
        b.add(g); this.armMode = 'raiseR';
        break;
      }
      case 'plank': {
        const g = new THREE.Group();
        g.position.set(0.24, 1.5, 0); g.rotation.x = -0.12;
        g.add(part(G.box, 0xa0824f, { sx: 0.18, sy: 0.05, sz: 2.5, shadow: true }));
        b.add(g); this.armMode = 'raiseR';
        break;
      }
      case 'shield':
        b.add(part(G.disc, 0x8a2f2f, { y: 1.12, z: -0.18, rx: Math.PI / 2, shadow: true }),
          part(G.hood, STEEL, { y: 1.12, z: -0.22, rx: -Math.PI / 2, sx: 0.5, sy: 0.4, sz: 0.5, metal: 0.8 }),
          part(G.box, 0x5a4a3a, { x: 0.27, y: 0.85, z: -0.1, sx: 0.06, sy: 0.06, sz: 0.85, rx: 0.5 }));
        break;
      case 'tools': {
        const bucket = part(G.bucket, 0x6a5a4a, { y: -0.68 });
        this.armL.add(bucket);
        const hammer = new THREE.Group(); hammer.position.y = -0.55;
        hammer.add(part(G.rod, WOOD, { y: -0.1, sy: 0.4 }), part(G.box, STEEL, { y: 0.1, sx: 0.07, sy: 0.07, sz: 0.2, metal: 0.8 }));
        this.armR.add(hammer);
        break;
      }
      case 'logs':
        for (let i = 0; i < 3; i++) {
          b.add(part(G.log, 0x6a4a2a, { x: (i - 1) * 0.15, y: 1.05 + (i === 1 ? 0.12 : 0), z: -0.3, rx: Math.PI / 2, shadow: true }));
        }
        break;
      default: break;
    }
    void rng;
  }

  /** A hand cart pulled behind the NPC, piled with goods. */
  _cart(load) {
    const rng = this.rng;
    const cart = new THREE.Group();
    cart.position.set(0, 0, -1.55);
    cart.add(part(G.box, 0x6a4a2a, { y: 0.55, sx: 1.0, sy: 0.1, sz: 1.4, shadow: true }));
    for (const sx of [-0.5, 0.5]) cart.add(part(G.box, 0x6a4a2a, { x: sx, y: 0.75, sx: 0.05, sy: 0.3, sz: 1.4 }));
    cart.add(part(G.box, 0x6a4a2a, { y: 0.75, z: -0.7, sx: 1.0, sy: 0.3, sz: 0.05 }));
    for (const sx of [-0.56, 0.56]) {
      const w = new THREE.Group();
      w.position.set(sx, 0.28, 0);
      w.add(part(G.wheel, 0x4a3a2a, { rz: Math.PI / 2, shadow: true }));
      cart.add(w);
      this.wheels.push(w);
    }
    // Goods: either a pile of ore (deliveries) or a random mix.
    if (load === 'ore') {
      for (let i = 0; i < 6; i++) {
        const g = part(G.box, 0x7a6f66, {
          x: (i % 2 ? 1 : -1) * 0.22, y: 0.78 + Math.floor(i / 4) * 0.34, z: -0.4 + Math.floor((i % 4) / 2) * 0.45,
          sx: 0.4, sy: 0.32, sz: 0.4, shadow: true,
        });
        cart.add(g); this.cartGoods.push(g);
      }
    } else {
      const n = 2 + ((rng() * 3) | 0);
      for (let i = 0; i < n; i++) {
        const px = (rng() - 0.5) * 0.5, pz = -0.3 + i * 0.35 - 0.2;
        const r = rng();
        let g;
        if (r < 0.4) g = part(G.barrel, WOOD, { x: px, y: 0.85, z: pz, shadow: true });
        else if (r < 0.75) g = part(G.box, 0x8a6a40, { x: px, y: 0.8, z: pz, sx: 0.45, sy: 0.4, sz: 0.4, shadow: true });
        else g = part(G.sack, 0x9c8458, { x: px, y: 0.85, z: pz, sx: 0.8, sy: 0.8, sz: 0.8, shadow: true });
        cart.add(g); this.cartGoods.push(g);
      }
    }
    this.model.add(cart);
    this.cartGroup = cart;
    // Handles run from the cart to the puller's hands.
    for (const sx of [-0.3, 0.3]) {
      this.model.add(part(G.rod, 0x6a4a2a, { x: sx, y: 0.85, z: -0.35, sy: 1.5, rx: Math.PI / 2 }));
    }
    this.armMode = 'pull';
  }

  // ---- movement --------------------------------------------------------------

  placeInLane(x, z, dir, speed) {
    this.mode = 'lane';
    this.laneZ = z; this.dir = dir; this.laneSpeed = speed;
    this.root.position.set(x, 0, z);
    this.heading = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.root.visible = true;
  }

  /**
   * Follow waypoints [{x, z, wait?, faceYaw?}].
   * after: 'lane' resumes the lane, 'hold' stands still when done.
   */
  walkPath(points, { speed = 1.4, after = 'lane', onDone = null } = {}) {
    this.mode = 'path';
    this.path = points; this.pathIdx = 0; this.pathSpeed = speed;
    this.after = after; this.onDone = onDone; this._wait = null; this._arrivedIdx = -1;
  }

  /** Unload one item from the cart (hides it). Returns how many are left. */
  hideCartGood() {
    const g = this.cartGoods.find((m) => m.visible);
    if (g) g.visible = false;
    return this.cartGoods.filter((m) => m.visible).length;
  }

  /** Pick something up and run off with it. Cleared when this person is rebuilt (wraps around). */
  setLoot(color, runMultiplier = 2.4) {
    this.loot = part(G.box, color, { x: 0.2, y: 1.68, sx: 0.4, sy: 0.32, sz: 0.4, shadow: true });
    this.body.add(this.loot);
    this.armMode = 'raiseR';
    this.fleeing = true;
    this.runMultiplier = runMultiplier;
  }

  update(dt) {
    if (!this.root.visible) return;
    this._t += dt;
    const p = this.root.position;
    let moving = false, targetHeading = this.heading, spd = 0;

    if (this.mode === 'lane') {
      const mult = this.fleeing ? this.runMultiplier : 1;
      p.x += this.dir * this.laneSpeed * mult * dt;
      p.z += (this.laneZ + Math.sin(this._t * 0.6 + this.phase) * this._wobble - p.z) * Math.min(1, dt * 2);
      moving = true; spd = this.laneSpeed * mult;
      targetHeading = this.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (Math.abs(p.x) > this.limit) {
        p.x = -Math.sign(p.x) * this.limit;
        this.build({ cart: this.rng() < 0.1 }); // a new person arrives from the gate
      }
    } else if (this.mode === 'path') {
      const wp = this.path[this.pathIdx];
      const dx = wp.x - p.x, dz = wp.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        const s = Math.min(this.pathSpeed, dist / dt);
        p.x += (dx / dist) * s * dt; p.z += (dz / dist) * s * dt;
        moving = true; spd = this.pathSpeed;
        targetHeading = Math.atan2(dx, dz);
      } else {
        if (this._arrivedIdx !== this.pathIdx) { this._arrivedIdx = this.pathIdx; wp.onArrive?.(this); }
        if (wp.wait !== undefined) {
          if (this._wait === null) this._wait = wp.wait;
          if (wp.faceYaw !== undefined) targetHeading = wp.faceYaw;
          this._wait -= dt;
        }
        if (wp.wait === undefined || this._wait <= 0) this._advancePath();
      }
    }

    this.speed += ((moving ? spd : 0) - this.speed) * Math.min(1, dt * 8);
    this.heading += wrapAngle(targetHeading - this.heading) * Math.min(1, dt * 7);
    this.model.rotation.y = this.heading;
    this._animate(dt);
  }

  _advancePath() {
    this._wait = null;
    if (++this.pathIdx < this.path.length) return;
    const done = this.onDone;
    this.path = null; this.onDone = null;
    this.mode = this.after === 'lane' ? 'lane' : 'idle';
    done?.(this);
  }

  _animate(dt) {
    const amount = Math.min(1, this.speed / 1.2);
    this.phase += this.speed * dt * 4.4;
    const sw = Math.sin(this.phase) * 0.65 * amount;
    this.legL.rotation.x = sw;
    this.legR.rotation.x = -sw;
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.035 * amount;

    switch (this.armMode) {
      case 'front': this.armL.rotation.x = this.armR.rotation.x = -1.3; break;
      case 'pull': this.armL.rotation.x = this.armR.rotation.x = -1.0 + sw * 0.1; break;
      case 'raiseR': this.armR.rotation.x = -2.5; this.armL.rotation.x = -sw * 0.8; break;
      default: this.armL.rotation.x = -sw * 0.8; this.armR.rotation.x = sw * 0.8;
    }
    // Waving overrides the right arm while standing still.
    if (this.waving && this.speed < 0.3) {
      this.armR.rotation.x = -2.75;
      this.armR.rotation.z = Math.sin(this._t * 9) * 0.5;
    } else {
      this.armR.rotation.z = 0;
    }
    for (const w of this.wheels) w.rotation.x += (this.speed * dt) / 0.28;
  }
}
