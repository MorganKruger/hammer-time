import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { COLLISION, EVENTS, HAND, PHYSICS } from '../config/constants.js';
import { assets } from '../core/AssetManager.js';

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _down = new THREE.Vector3(0, -1, 0);
const _rest = new THREE.Vector3();
const _target = new THREE.Vector3();
const _handle = new THREE.Vector3();

const PHASE = Object.freeze({ IDLE: 'idle', WINDUP: 'windup', STRIKE: 'strike', RECOVER: 'recover' });

/**
 * First-person physics hammer: a real DYNAMIC body (gravity applies), carried
 * by a force-limited "hand" motor. It hangs upright at the lower right of the
 * view and has three behaviours:
 *
 *   idle     follows the view; pushes things only the way a body would.
 *   reach    (setReach) extends slowly toward the crosshair; still a gentle push.
 *   swing    (swing(point)) winds up, then whips at the point at strikeSpeed.
 *            Only a strike throws things: the throw grows with the square of the
 *            hammer's actual speed and is proportional to the target's mass.
 *
 * The hammer never reads input: the InteractionController calls it.
 */
export class Hammer {
  constructor(physics, scene, bus, stats, camera) {
    this.bus = bus;
    this.camera = camera;
    this.phase = PHASE.IDLE;
    this.reaching = false;
    this.reachPoint = new THREE.Vector3();

    this._phaseT = 0;
    this._aim = new THREE.Vector3();
    this._strikeDir = new THREE.Vector3(0, 0, -1);
    this._prevVel = new THREE.Vector3();
    this._hitTimes = new Map();
    this._t = 0;
    this._pending = []; // impulses applied next frame, outside the solver step

    this.mesh = new THREE.Group();  // position synced to the body by PhysicsWorld
    this.tilt = new THREE.Group();  // handle trails behind the head when moving fast
    this.yaw = new THREE.Group();   // faces where the player looks
    this.tilt.add(this.yaw);
    this.mesh.add(this.tilt);
    scene.add(this.mesh);

    this.body = new CANNON.Body({
      mass: stats.mass,
      material: physics.defaultMaterial,
      position: new CANNON.Vec3(0, 1.4, 0),
      linearDamping: 0.05,
      fixedRotation: true,
      allowSleep: false,
      collisionFilterGroup: COLLISION.DYNAMIC,
      collisionFilterMask: COLLISION.STATIC | COLLISION.DYNAMIC,
    });
    this.body.addEventListener('collide', (e) => this._onCollide(e));
    physics.add(this);

    this.setStats(stats);
  }

  /** Swap hammer (upgrades, modified secondary hammers). Rebuilds collider + model. */
  setStats(stats) {
    this.stats = stats;
    for (const s of [...this.body.shapes]) this.body.removeShape(s);
    this.body.addShape(new CANNON.Sphere(stats.colliderRadius));
    this.body.mass = stats.mass;
    this.body.updateMassProperties();
    this._buildModel(stats);
  }

  /**
   * Upright hammer, origin at the centre of the head, handle hanging below it.
   * The head's long axis is local z (the strike direction); the faces are its ends.
   */
  _buildModel({ headSize: [hx, hy, hz], handleLength: hl }) {
    this.yaw.clear();
    const steel = new THREE.MeshStandardMaterial({
      map: assets.texture('./assets/textures/metal_steel.png'),
      metalness: 0.85,
      roughness: 0.3,
    });
    const darkSteel = new THREE.MeshStandardMaterial({
      map: assets.texture('./assets/textures/metal_iron.png'),
      metalness: 0.85,
      roughness: 0.4,
    });
    const wood = new THREE.MeshStandardMaterial({
      map: assets.texture('./assets/textures/wood_handle.png'),
      roughness: 0.8,
    });
    const leather = new THREE.MeshStandardMaterial({
      map: assets.texture('./assets/textures/leather_wrap.png'),
      roughness: 0.9,
    });

    const core = new THREE.Mesh(new THREE.BoxGeometry(hx, hy, hz * 0.7), steel);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(hy * 0.62, hy * 0.55, hz * 0.18, 14), darkSteel);
    face.rotation.x = Math.PI / 2;
    face.position.z = -hz * 0.42;            // striking face, forward end
    const peen = new THREE.Mesh(new THREE.BoxGeometry(hx * 0.8, hy * 0.7, hz * 0.22), steel);
    peen.position.z = hz * 0.42;             // narrower back end

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(hx * 0.2, hx * 0.24, hl, 10), wood);
    handle.position.y = -hl / 2;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(hx * 0.27, hx * 0.27, hl * 0.35, 10), leather);
    grip.position.y = -hl * 0.8;
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(hx * 0.3, 10, 8), wood);
    pommel.position.y = -hl;

    const parts = [core, face, peen, handle, grip, pommel];
    for (const m of parts) m.castShadow = true;
    this.yaw.add(...parts);
  }

  /** Whip at a world-space point (usually what the crosshair is on). */
  swing(point) {
    if (this.phase !== PHASE.IDLE) return false;
    this._aim.copy(point);
    this._setPhase(PHASE.WINDUP);
    this.bus.emit(EVENTS.HAMMER_SWING, { point: this._aim.clone() });
    return true;
  }

  /** Hold the hammer out toward `point` (or stop, with null). Slow; never throws. */
  setReach(point) {
    this.reaching = !!point;
    if (point) this.reachPoint.copy(point);
  }

  get isStriking() { return this.phase === PHASE.STRIKE; }

  _setPhase(p) { this.phase = p; this._phaseT = 0; }

  update(dt) {
    this._t += dt;
    this._phaseT += dt;
    for (const { body, impulse } of this._pending) { body.wakeUp(); body.applyImpulse(impulse); }
    this._pending.length = 0;

    const b = this.body;
    this._prevVel.set(b.velocity.x, b.velocity.y, b.velocity.z); // pre-contact velocity, used for hits

    // Camera frame and rest pose (upright, lower right of the view).
    const cam = this.camera;
    cam.getWorldDirection(_f);
    _r.crossVectors(_f, _up).normalize();
    _u.crossVectors(_r, _f);
    _rest.copy(cam.position)
      .addScaledVector(_f, HAND.restForward)
      .addScaledVector(_r, HAND.restRight)
      .addScaledVector(_u, -HAND.restDown);

    const s = this.stats;
    this._updateGhost(dt, _rest);
    switch (this.phase) {
      case PHASE.IDLE:
        if (this.reaching) {
          // Slow poke toward the crosshair, stopping short of the surface.
          _target.copy(this.reachPoint).sub(cam.position);
          const d = Math.min(_target.length() - s.colliderRadius, HAND.reachMaxDist);
          _target.normalize().multiplyScalar(Math.max(d, HAND.restForward)).add(cam.position);
          this._drive(_target, HAND.reachSpeed, s.holdAccel, dt);
        } else {
          this._drive(_rest, 10, s.holdAccel, dt);
        }
        break;

      case PHASE.WINDUP:
        _target.copy(_rest).addScaledVector(_u, HAND.windupUp).addScaledVector(_f, -HAND.windupBack);
        this._drive(_target, 9, s.strikeAccel, dt);
        if (this._phaseT >= s.windupTime) {
          this._strikeDir.set(this._aim.x - b.position.x, this._aim.y - b.position.y, this._aim.z - b.position.z);
          if (this._strikeDir.lengthSq() < 1e-4) this._strikeDir.copy(_f);
          this._strikeDir.normalize();
          this._setPhase(PHASE.STRIKE);
        }
        break;

      case PHASE.STRIKE: {
        // Drive straight through the aim point at full speed. Ends on time, or 25cm past it
        // (follow-through, so a surface at the aim point is hit while still striking).
        const dx = this._aim.x - b.position.x, dy = this._aim.y - b.position.y, dz = this._aim.z - b.position.z;
        const passed = dx * this._strikeDir.x + dy * this._strikeDir.y + dz * this._strikeDir.z < -0.25;
        this._driveVelocity(this._strikeDir, s.strikeSpeed, s.strikeAccel);
        if (this._phaseT >= s.strikeTime || passed) this._setPhase(PHASE.RECOVER);
        break;
      }

      case PHASE.RECOVER:
        this._drive(_rest, 9, s.strikeAccel * 0.3, dt);
        if (this._phaseT >= s.recoverTime) this._setPhase(PHASE.IDLE);
        break;
    }

    this._updateVisual();
  }

  /**
   * If the hammer gets stranded far from the hand (thrown, wedged behind
   * something), it turns ghost and flies straight back through obstacles.
   */
  _updateGhost(dt, rest) {
    const b = this.body;
    const dist = Math.hypot(rest.x - b.position.x, rest.y - b.position.y, rest.z - b.position.z);
    const striking = this.phase === PHASE.STRIKE || this.phase === PHASE.WINDUP;
    this._lagT = !striking && dist > 1.4 ? (this._lagT ?? 0) + dt : 0;
    const ghost = !striking && (dist > 3.5 || this._lagT > 1.2 || (this.ghost && dist > 0.8));
    if (ghost !== !!this.ghost) {
      this.ghost = ghost;
      b.collisionFilterMask = ghost ? 0 : (COLLISION.STATIC | COLLISION.DYNAMIC);
      if (!ghost) b.wakeUp();
    }
    if (ghost) {
      // Straight line home, fast, no contacts.
      const k = Math.min(1, dt * 10);
      b.velocity.x += ((rest.x - b.position.x) * 8 - b.velocity.x) * k;
      b.velocity.y += ((rest.y - b.position.y) * 8 - b.velocity.y) * k;
      b.velocity.z += ((rest.z - b.position.z) * 8 - b.velocity.z) * k;
    }
  }

  /** Velocity motor toward a position: speed-capped, acceleration-capped, gravity compensated. */
  _drive(target, maxSpeed, maxAccel) {
    const b = this.body;
    const dx = target.x - b.position.x, dy = target.y - b.position.y, dz = target.z - b.position.z;
    const dist = Math.hypot(dx, dy, dz);
    const want = Math.min(dist * 14, maxSpeed);
    const k = dist > 1e-5 ? want / dist : 0;
    this._applyAccel((dx * k - b.velocity.x) / 0.06, (dy * k - b.velocity.y) / 0.06, (dz * k - b.velocity.z) / 0.06, maxAccel);
  }

  _driveVelocity(dir, speed, maxAccel) {
    const b = this.body;
    this._applyAccel((dir.x * speed - b.velocity.x) / 0.03, (dir.y * speed - b.velocity.y) / 0.03, (dir.z * speed - b.velocity.z) / 0.03, maxAccel);
  }

  _applyAccel(ax, ay, az, maxAccel) {
    ay += Math.abs(PHYSICS.gravity); // the hand holds it up against gravity
    const mag = Math.hypot(ax, ay, az);
    if (mag > maxAccel) { const k = maxAccel / mag; ax *= k; ay *= k; az *= k; }
    const m = this.stats.mass;
    this.body.force.x += ax * m;
    this.body.force.y += ay * m; // the world's own gravity is added on top
    this.body.force.z += az * m;
  }

  _updateVisual() {
    this.yaw.rotation.y = Math.atan2(-_f.x, -_f.z);
    // The handle trails behind the head, so a whip visibly lags.
    const lag = this.phase === PHASE.IDLE ? 0.012 : 0.045;
    const v = this.body.velocity;
    _handle.set(-v.x * lag, -1, -v.z * lag).normalize();
    this.tilt.quaternion.setFromUnitVectors(_down, _handle);
  }

  _onCollide(e) {
    if (this.phase !== PHASE.STRIKE) return; // only a whip throws things

    // Fixed props that react to a hit (e.g. furnace bellows): no throw, just a pump.
    if (e.body?.onHammer) {
      const hitSpeed = this._prevVel.length();
      const last = this._hitTimes.get(e.body.id) ?? -Infinity;
      if (hitSpeed < HAND.minHitSpeed || this._t - last < HAND.hitCooldownSec) return;
      this._hitTimes.set(e.body.id, this._t);
      e.body.onHammer({ power: Math.min(1.3, hitSpeed / this.stats.swingSpeed), speed: hitSpeed });
      this._phaseT = Math.max(this._phaseT, this.stats.strikeTime - 0.05);
      return;
    }

    const target = e.body?.entity;
    if (!target) return;
    const speed = this._prevVel.length();
    if (speed < HAND.minHitSpeed) return;
    const last = this._hitTimes.get(target.id) ?? -Infinity;
    if (this._t - last < HAND.hitCooldownSec) return;
    this._hitTimes.set(target.id, this._t);

    // Work held on the anvil: it takes the blow without moving.
    if (target.pinned) {
      const power = Math.min(1.3, speed / this.stats.swingSpeed);
      this.bus.emit(EVENTS.HAMMER_HIT, { object: target, impulse: 0, launchSpeed: 0, power, dir: this._strikeDir.clone() });
      this._phaseT = Math.max(this._phaseT, this.stats.strikeTime - 0.05);
      return;
    }

    // Throw along the strike, flattened so a downward slam sends things forward, not into the floor.
    const d = this._strikeDir.clone();
    if (Math.hypot(d.x, d.z) < 0.3) { this.camera.getWorldDirection(_f); d.set(_f.x, 0, _f.z).normalize(); }
    d.y = Math.max(d.y, 0) * 0.5;
    d.normalize();

    // Force ~ speed^2, proportional to the target's mass.
    const power = Math.min(1.3, speed / this.stats.swingSpeed);
    const launch = this.stats.launchSpeed * power * power;
    const J = e.body.mass * launch;
    // Applied next frame: an impulse inside the step gets partly undone by the contact solver.
    this._pending.push({ body: e.body, impulse: new CANNON.Vec3(d.x * J, d.y * J + J * 0.12, d.z * J) });
    this.bus.emit(EVENTS.HAMMER_HIT, { object: target, impulse: J, launchSpeed: launch, dir: d });

    // Follow-through ends quickly so the hammer does not plough on through the target.
    this._phaseT = Math.max(this._phaseT, this.stats.strikeTime - 0.05);
  }
}
