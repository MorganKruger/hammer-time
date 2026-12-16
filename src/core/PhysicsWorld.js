import * as CANNON from 'cannon-es';
import { COLLISION, PHYSICS } from '../config/constants.js';

/**
 * Owns the cannon world and the body<->mesh sync list.
 * Anything with { body, mesh } can be registered; the world keeps meshes in sync.
 */
export class PhysicsWorld {
  constructor() {
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, PHYSICS.gravity, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;

    this.defaultMaterial = new CANNON.Material('default');
    this.world.defaultContactMaterial = new CANNON.ContactMaterial(
      this.defaultMaterial, this.defaultMaterial,
      { friction: PHYSICS.floorFriction, restitution: PHYSICS.restitution },
    );

    // Floor and walls are frictionless: cannon's friction solver strips most of a
    // fast impulse in a single step, which would defeat the hammer. Sliding
    // distance is controlled with linear damping instead (PHYSICS.linearDamping).
    // Object-on-object friction (stacked ore) is unchanged.
    this.floorMaterial = new CANNON.Material('floor');
    this.world.addContactMaterial(new CANNON.ContactMaterial(
      this.floorMaterial, this.defaultMaterial, { friction: 0, restitution: PHYSICS.restitution },
    ));

    // The player is frictionless too, so setting its velocity directly feels crisp.
    this.playerMaterial = new CANNON.Material('player');
    for (const other of [this.defaultMaterial, this.floorMaterial]) {
      this.world.addContactMaterial(new CANNON.ContactMaterial(
        this.playerMaterial, other, { friction: 0, restitution: 0 },
      ));
    }
    this._bindings = new Set();
  }

  /** Register an entity exposing `body` and optionally `mesh`. */
  add(entity) {
    this.world.addBody(entity.body);
    this._bindings.add(entity);
    return entity;
  }

  remove(entity) {
    this.world.removeBody(entity.body);
    this._bindings.delete(entity);
  }

  /** Static box. `tiltX` (radians) tilts it about the x axis, e.g. for a chute. */
  addStaticBox(halfExtents, position, tiltX = 0) {
    const body = new CANNON.Body({
      mass: 0,
      material: this.floorMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(...halfExtents)),
      position: new CANNON.Vec3(...position),
      collisionFilterGroup: COLLISION.STATIC,
      collisionFilterMask: COLLISION.PLAYER | COLLISION.DYNAMIC,
    });
    if (tiltX) body.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), tiltX);
    this.world.addBody(body);
    return body;
  }

  /** Invisible wall that only the player collides with. */
  addPlayerWall(halfExtents, position) {
    const body = new CANNON.Body({
      mass: 0,
      material: this.floorMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(...halfExtents)),
      position: new CANNON.Vec3(...position),
      collisionFilterGroup: COLLISION.PLAYER_WALL,
      collisionFilterMask: COLLISION.PLAYER,
    });
    this.world.addBody(body);
    return body;
  }

  update(dt) {
    this.world.step(PHYSICS.fixedStep, dt, PHYSICS.maxSubSteps);
    for (const e of this._bindings) {
      if (!e.mesh) continue;
      e.mesh.position.copy(e.body.position);
      e.mesh.quaternion.copy(e.body.quaternion);
    }
  }
}
