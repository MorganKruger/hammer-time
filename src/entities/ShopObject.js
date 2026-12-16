import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { COLLISION, PHYSICS, SHOP_OBJECT_DEFAULTS } from '../config/constants.js';
import { assets } from '../core/AssetManager.js';

let _nextId = 1;

const BAR_TEXTURES = {
  iron: './assets/textures/metal_iron.png',
  copper: './assets/textures/metal_bronze.png',
  gold: './assets/textures/metal_gold.png',
};

const ORE_TEXTURES = {
  iron: './assets/textures/ore_iron.png',
  copper: './assets/textures/ore_copper.png',
  gold: './assets/textures/ore_gold.png',
};

/**
 * Any heavy physical thing in the shop (ore, equipment, tools).
 * - `ore`: craggy rocky boulder textured by `data.material` (iron/copper/gold).
 * - `equipment`: loads one of the 12 Jacksmith-style .obj models + textures via `data.equipmentId`.
 * - `tool`: textured metal/wood tool block.
 */
export class ShopObject {
  constructor(physics, scene, { kind = 'ore', position = [0, 1, 0], mass, size, color, data = {}, bus = null } = {}) {
    const def = SHOP_OBJECT_DEFAULTS[kind];
    this.id = _nextId++;
    this._physics = physics;
    this._scene = scene;
    this.kind = kind;
    this.data = data;
    const s = size ?? def.size;

    this.mesh = new THREE.Group();
    this.mesh.userData.entity = this;
    scene.add(this.mesh);

    if (kind === 'ore') {
      this._buildOreVisual(s, data.material ?? 'iron');
    } else if (kind === 'bar') {
      this._buildBarVisual(s, data.material ?? 'iron');
    } else if (kind === 'equipment') {
      this._buildEquipmentVisual(s, data.equipmentId ?? 'longsword', color ?? def.color);
    } else {
      this._buildToolVisual(s, color ?? def.color);
    }

    this.body = new CANNON.Body({
      mass: mass ?? def.mass,
      material: physics.defaultMaterial,
      shape: new CANNON.Box(new CANNON.Vec3(s[0] / 2, s[1] / 2, s[2] / 2)),
      position: new CANNON.Vec3(...position),
      linearDamping: PHYSICS.linearDamping,
      angularDamping: PHYSICS.angularDamping,
      allowSleep: true,
      collisionFilterGroup: COLLISION.DYNAMIC,
      collisionFilterMask: COLLISION.STATIC | COLLISION.DYNAMIC,
    });
    this.body.entity = this;
    this._mass = this.body.mass;
    this.pinned = false;     // held fixed on the anvil (see AnvilSystem)

    if (bus) {
      this.body.addEventListener('collide', (e) => {
        const impactSpeed = Math.abs(e.contact.getImpactVelocityAlongNormal());
        bus.emit('object:collide', { object: this, impactSpeed, other: e.body });
      });
    }

    physics.add(this);
  }

  _tagMesh(obj) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.userData.entity = this;
      }
    });
  }

  _buildOreVisual(s, materialName) {
    const geo = new THREE.DodecahedronGeometry(0.5, 1);
    const pos = geo.attributes.position;
    // Perturb vertices deterministically per ore id for an organic rocky look
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const n = 0.82 + 0.32 * Math.abs(Math.sin(vx * 7.1 + vy * 5.3 + vz * 9.7 + this.id));
      pos.setXYZ(i, vx * s[0] * n, vy * s[1] * n, vz * s[2] * n);
    }
    geo.computeVertexNormals();

    const texPath = ORE_TEXTURES[materialName] ?? ORE_TEXTURES.iron;
    const mat = new THREE.MeshStandardMaterial({
      map: assets.texture(texPath),
      roughness: 0.88,
      metalness: materialName === 'gold' ? 0.35 : 0.2,
    });
    const rock = new THREE.Mesh(geo, mat);
    this.mesh.add(rock);
    this._tagMesh(rock);
  }

  /** A smelted metal bar, textured by material. Glows when heated (see setGlow). */
  _buildBarVisual(s, materialName) {
    const mat = new THREE.MeshStandardMaterial({
      map: assets.texture(BAR_TEXTURES[materialName] ?? BAR_TEXTURES.iron),
      metalness: 0.75,
      roughness: 0.38,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(...s), mat);
    this.mesh.add(bar);
    this._tagMesh(bar);
  }

  /** 0..1 heat glow (forged metal). */
  setGlow(f) {
    f = Math.max(0, Math.min(1, f));
    this.mesh.traverse((c) => {
      if (c.isMesh && c.material?.emissive) c.material.emissive.setRGB(f, f * 0.33, f * 0.04);
    });
  }

  /** Remove from the world: physics, scene, and this object's own GPU resources. */
  destroy() {
    this._physics.remove(this);
    this._scene.remove(this.mesh);
    const ownGeometry = this.kind !== 'equipment'; // equipment clones share loaded geometry
    this.mesh.traverse((c) => {
      if (!c.isMesh) return;
      if (ownGeometry) c.geometry.dispose();
      c.material?.dispose?.();
    });
  }

  _buildEquipmentVisual(s, equipmentId, fallbackColor) {
    // Placeholder while OBJ loads
    const placeholder = new THREE.Mesh(
      new THREE.BoxGeometry(...s),
      new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.5, metalness: 0.6 }),
    );
    this.mesh.add(placeholder);
    this._tagMesh(placeholder);

    const objPath = `./assets/models/equipment/${equipmentId}.obj`;
    const texPath = `./assets/textures/equipment/${equipmentId}.png`;
    assets.loadOBJ(objPath).then((obj) => {
      const mat = new THREE.MeshStandardMaterial({
        map: assets.texture(texPath),
        roughness: 0.42,
        metalness: 0.72,
      });
      obj.traverse((child) => {
        if (child.isMesh) child.material = mat;
      });
      // Lay tall weapons flat along X so they match the physics box cleanly
      if (s[0] > s[1] * 1.4) obj.rotation.z = Math.PI / 2;
      this.mesh.remove(placeholder);
      this.mesh.add(obj);
      this._tagMesh(obj);
    }).catch(() => {
      // Keep placeholder if OBJ fails to load
    });
  }

  _buildToolVisual(s, fallbackColor) {
    const mat = new THREE.MeshStandardMaterial({
      map: assets.texture('./assets/textures/wood_handle.png'),
      color: fallbackColor,
      roughness: 0.75,
      metalness: 0.25,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(...s), mat);
    this.mesh.add(m);
    this._tagMesh(m);
  }
}
