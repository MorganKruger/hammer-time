import * as THREE from 'three';
import { DRAG, EVENTS, HAND, PLAYER, WARNINGS } from '../config/constants.js';

/**
 * Pointer input for first person (pointer-locked mouse). The mouse always looks.
 *
 *   click on empty space / quick click on an object -> whip the hammer at the crosshair
 *   click-HOLD on a movable object                  -> carry it, Skyrim style (wheel = distance)
 *   right-click hold                                -> hold the hammer out: slow, gentle pushing
 *
 * Carrying pulls the object toward a point in front of the crosshair by
 * velocity, capped by speed, mass and stamina, and drops it if it lags too far.
 */
export class InteractionController {
  constructor({ engine, hammer, stamina, player }) {
    this.engine = engine;
    this.hammer = hammer;
    this.stamina = stamina;
    this.player = player;
    this.bus = engine.bus;

    this._ray = new THREE.Raycaster();
    this._center = new THREE.Vector2(0, 0);
    this._fwd = new THREE.Vector3();
    this._aimPoint = new THREE.Vector3();

    this._held = null;
    this._pending = null;       // { entity, t }: pressed on an object, undecided between swing and grab
    this._holdDist = 2;
    this._dragStarts = [];
    this._lastWarningAt = -Infinity;
    this._useables = [];        // { mesh, prompt(), onUse() }: things you look at and press E on
    this._prompt = null;
    this.inputBlocked = false;  // set while a menu is open

    const el = engine.renderer.domElement;
    this._el = el;
    el.addEventListener('mousedown', (e) => this._onDown(e));
    window.addEventListener('mouseup', (e) => this._onUp(e));
    document.addEventListener('mousemove', (e) => { if (this.locked) this.player.look(e.movementX, e.movementY); });
    el.addEventListener('wheel', (e) => this._onWheel(e), { passive: true });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && this.locked && !e.repeat) { e.preventDefault(); this.hammer.swing(this._aim()); }
      if (e.code === 'KeyE' && this.locked && !e.repeat) this._use();
    });
    this.bus.on(EVENTS.OBJECT_REMOVED, ({ object }) => {
      if (this._held === object) this._release();
      if (this._pending?.entity === object) this._pending = null;
    });
    document.addEventListener('pointerlockchange', () => {
      if (!this.locked) { this._release(); this._pending = null; this.hammer.setReach(null); }
      document.body.classList.toggle('locked', this.locked);
    });
  }

  get locked() { return document.pointerLockElement === this._el; }

  // ---- aiming ------------------------------------------------------------

  /** World point under the crosshair (ignoring the hammer), or a point straight ahead. */
  _aim() {
    const cam = this.engine.camera;
    this._ray.far = 8;
    this._ray.setFromCamera(this._center, cam);
    for (const h of this._ray.intersectObjects(this.engine.scene.children, true)) {
      if (!h.object.isMesh || h.object.userData.noAim || this._isHammerPart(h.object)) continue;
      return this._aimPoint.copy(h.point);
    }
    cam.getWorldDirection(this._fwd);
    return this._aimPoint.copy(cam.position).addScaledVector(this._fwd, HAND.aimRange);
  }

  /**
   * Make `mesh` (or anything under it) something the player can look at and press E on.
   * `prompt()` returns the hint text, or null when it is not usable right now.
   */
  register(mesh, { prompt, onUse }) {
    this._useables.push({ mesh, prompt, onUse });
  }

  _useableAtCrosshair() {
    this._ray.far = PLAYER.reach + 1;
    this._ray.setFromCamera(this._center, this.engine.camera);
    let best = null;
    for (const u of this._useables) {
      const hit = this._ray.intersectObject(u.mesh, true)[0];
      if (!hit || (best && hit.distance >= best.distance)) continue;
      const text = u.prompt();
      if (text) best = { u, text, distance: hit.distance };
    }
    return best;
  }

  _use() {
    const found = this._useableAtCrosshair();
    if (found) found.u.onUse();
  }

  _updatePrompt() {
    const text = this.locked && !this.inputBlocked ? (this._useableAtCrosshair()?.text ?? null) : null;
    if (text === this._prompt) return;
    this._prompt = text;
    this.bus.emit(EVENTS.PROMPT, { text });
  }

  _isHammerPart(obj) {
    for (let o = obj; o; o = o.parent) if (o === this.hammer.mesh) return true;
    return false;
  }

  /** The grabbable object under the crosshair within reach, if any. */
  _objectAtCrosshair() {
    this._ray.far = PLAYER.reach;
    this._ray.setFromCamera(this._center, this.engine.camera);
    const meshes = this.engine.scene.children.filter((c) => c.userData.entity);
    return this._ray.intersectObjects(meshes, true)[0] ?? null;
  }

  // ---- input -------------------------------------------------------------

  _onDown(e) {
    if (!this.locked) { this._el.requestPointerLock(); return; }
    // Left-click: swing the hammer
    if (e.button === 0) {
      this.hammer.swing(this._aim());
      return;
    }
    // Right-click: pick up & carry object under crosshair
    if (e.button === 2) {
      const hit = this._objectAtCrosshair();
      if (hit) {
        this._startGrab({ entity: hit.object.userData.entity, distance: hit.distance });
      }
    }
  }

  _onUp(e) {
    if (e.button === 2) {
      this._release();
    }
  }

  _onWheel(e) {
    if (!this._held) return;
    this._holdDist = THREE.MathUtils.clamp(this._holdDist - Math.sign(e.deltaY) * 0.2, DRAG.minHoldDist, DRAG.maxHoldDist);
  }

  _startGrab({ entity, distance }) {
    this._held = entity;
    entity.body.wakeUp();
    this._holdDist = THREE.MathUtils.clamp(distance, DRAG.minHoldDist, DRAG.maxHoldDist);
    this.player.speedScale = DRAG.carrySpeedScale;
    this.stamina.drain(DRAG.grabCost);
    this._noteGrab();
    this.bus.emit(EVENTS.DRAG_START, { object: entity });
  }

  _release() {
    if (!this._held) return;
    const v = this._held.body.velocity;
    v.x *= 0.3; v.y *= 0.3; v.z *= 0.3; // let go: it drops, it is not thrown
    this.bus.emit(EVENTS.DRAG_END, { object: this._held });
    this._held = null;
    this.player.speedScale = 1;
  }

  // ---- per-frame ---------------------------------------------------------

  update(dt) {
    this.stamina.update(dt);

    if (this._pending) {
      this._pending.t += dt;
      if (this._pending.t >= HAND.clickHoldSec) {
        const p = this._pending;
        this._pending = null;
        this._startGrab(p);
      }
    }
    if (this._held) this._carry(dt);
    if (this.hammer.reaching) this.hammer.setReach(this._aim());
    this._updatePrompt();
  }

  _carry(dt) {
    const body = this._held.body;
    const cam = this.engine.camera;
    cam.getWorldDirection(this._fwd);

    const tx = cam.position.x + this._fwd.x * this._holdDist;
    const ty = Math.max(cam.position.y + this._fwd.y * this._holdDist, 0.4);
    const tz = cam.position.z + this._fwd.z * this._holdDist;
    const dx = tx - body.position.x, dy = ty - body.position.y, dz = tz - body.position.z;
    const dist = Math.hypot(dx, dy, dz);

    if (dist > DRAG.breakDistance) { this._release(); return; } // lost your grip

    this.stamina.drain(DRAG.staminaCostPerSec * dt);
    if (this.stamina.isLow) this._warn();

    // Heavier and more tired => slower.
    const cap = DRAG.maxSpeed * this.stamina.effectiveness * Math.min(1, DRAG.refMass / body.mass);
    const want = Math.min(dist * DRAG.holdGain, cap);
    const s = dist > 1e-4 ? want / dist : 0;
    body.velocity.set(dx * s, dy * s, dz * s);
    body.angularVelocity.x *= 0.8;
    body.angularVelocity.y *= 0.8;
    body.angularVelocity.z *= 0.8;
  }

  // ---- warnings ----------------------------------------------------------

  _noteGrab() {
    const now = performance.now() / 1000;
    this._dragStarts.push(now);
    this._dragStarts = this._dragStarts.filter((t) => now - t <= WARNINGS.repeatedDragWindowSec);
    if (this._dragStarts.length >= WARNINGS.repeatedDragCount || this.stamina.isLow) this._warn();
  }

  _warn() {
    const now = performance.now() / 1000;
    if (now - this._lastWarningAt < WARNINGS.cooldownSec) return;
    this._lastWarningAt = now;
    this.bus.emit(EVENTS.HUD_WARNING, { text: WARNINGS.hammerHint, durationSec: WARNINGS.displaySec });
  }
}
