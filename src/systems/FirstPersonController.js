import * as CANNON from 'cannon-es';
import { CAMERA, COLLISION, PLAYER, SHOP } from '../config/constants.js';

const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
};

/**
 * Player body + camera. A frictionless sphere that collides with walls and
 * furniture only (not loose objects), driven by WASD / arrow keys.
 * Looking is fed in through `look(dx, dy)` by the InteractionController, which
 * decides whether mouse motion looks around or swings the hammer.
 */
export class FirstPersonController {
  constructor(engine) {
    this.camera = engine.camera;
    this._world = engine.physics.world;
    this.ghost = false;
    this.yaw = 0;   // 0 = facing -z (the customer counter)
    this.pitch = 0;
    this.speedScale = 1;
    this._down = new Set();

    this.body = new CANNON.Body({
      mass: PLAYER.mass,
      material: engine.physics.playerMaterial,
      shape: new CANNON.Sphere(PLAYER.radius),
      position: new CANNON.Vec3(PLAYER.spawn[0], PLAYER.radius, PLAYER.spawn[1]),
      fixedRotation: true,
      allowSleep: false,
      collisionFilterGroup: COLLISION.PLAYER,
      collisionFilterMask: COLLISION.STATIC | COLLISION.PLAYER_WALL,
    });
    engine.physics.add({ body: this.body }); // no mesh: the camera is the view

    window.addEventListener('keydown', (e) => {
      if (e.code.startsWith('Arrow')) e.preventDefault();
      this._down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this._down.delete(e.code));
    window.addEventListener('blur', () => this._down.clear());
  }

  look(dx, dy) {
    this.yaw -= dx * PLAYER.lookSens;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * PLAYER.lookSens));
  }

  _axis(keys) {
    return keys.some((k) => this._down.has(k)) ? 1 : 0;
  }

  /** True if the player's centre has sunk well into a solid box (stuck inside furniture). */
  _embedded() {
    const p = this.body.position, local = new CANNON.Vec3();
    for (const b of this._world.bodies) {
      if (b.mass !== 0 || b.collisionFilterGroup !== COLLISION.STATIC || b.shapes.length !== 1) continue;
      const h = b.shapes[0].halfExtents;
      if (!h || Math.abs(b.position.x - p.x) > h.x + h.y + h.z + 1) continue;   // cheap reject
      b.pointToLocalFrame(p, local);
      const r = PLAYER.radius * 0.6;
      if (Math.abs(local.x) < h.x + r && Math.abs(local.y) < h.y + r && Math.abs(local.z) < h.z + r) return true;
    }
    return false;
  }

  /**
   * Anti soft-lock: if you end up inside furniture or a wall, collisions with
   * static things switch off so you can simply walk out, then switch back on.
   */
  _unstick() {
    const embedded = this._embedded();
    if (embedded !== this.ghost) {
      this.ghost = embedded;
      this.body.collisionFilterMask = embedded ? COLLISION.PLAYER_WALL : (COLLISION.STATIC | COLLISION.PLAYER_WALL);
    }
    if (this.ghost) { // the floor is switched off too, so hold the height; never leave the shop this way
      const p = this.body.position, lim = SHOP.width / 2 - 0.5;
      p.y = PLAYER.radius; this.body.velocity.y = 0;
      p.x = Math.max(-lim, Math.min(lim, p.x));
      p.z = Math.max(-SHOP.depth / 2 + 0.2, Math.min(SHOP.depth / 2 - 0.2, p.z));
    }
  }

  update() {
    this._unstick();
    const fwd = this._axis(KEYS.forward) - this._axis(KEYS.back);
    const strafe = this._axis(KEYS.right) - this._axis(KEYS.left);
    const len = Math.hypot(fwd, strafe) || 1;
    const speed = PLAYER.speed * this.speedScale;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // forward = (-sin, -cos), right = (cos, -sin)
    this.body.velocity.x = ((-sin * fwd + cos * strafe) / len) * speed;
    this.body.velocity.z = ((-cos * fwd - sin * strafe) / len) * speed;

    this.camera.position.set(this.body.position.x, CAMERA.eyeHeight, this.body.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
