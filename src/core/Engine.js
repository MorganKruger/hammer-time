import * as THREE from 'three';
import { CAMERA, SHOP } from '../config/constants.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { EventBus } from './EventBus.js';
import { assets } from './AssetManager.js';
import { plankTexture } from '../world/Textures.js';

const HAZE = 0xc9d4de;

/**
 * Bootstraps renderer, scene, camera, physics and runs the main loop.
 * Systems are anything with `update(dt)`; they run in registration order
 * before physics steps, so forces they apply take effect the same frame.
 */
export class Engine {
  constructor(container) {
    this.container = container;
    this.bus = new EventBus();
    this.systems = [];

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(HAZE);
    this.scene.fog = new THREE.Fog(HAZE, 70, 230); // distant city fades into haze

    // Camera is driven by FirstPersonController.
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, 900);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.physics = new PhysicsWorld();
    this._buildStaticShop();

    this._clock = new THREE.Clock();
    window.addEventListener('resize', () => this._resize());
    this._resize();
  }

  addSystem(system) {
    this.systems.push(system);
    return system;
  }

  start() {
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _frame() {
    const dt = Math.min(this._clock.getDelta(), 0.05);
    for (const s of this.systems) s.update(dt);
    this.physics.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _buildStaticShop() {
    const { width, depth, wallHeight } = SHOP;

    // Sky light + a high midday sun that covers the whole street.
    this.scene.add(new THREE.HemisphereLight(0xd3e3f7, 0x8a7a68, 1.0));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    sun.position.set(14, 80, -14);
    sun.target.position.set(0, 0, -12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.06;
    Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 62, bottom: -62, near: 1, far: 220 });
    this.scene.add(sun, sun.target);

    // Interior floor (wood planks).
    const planks = plankTexture();
    planks.repeat.set(width / 2, depth / 2);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.5, depth),
      new THREE.MeshStandardMaterial({ map: planks, roughness: 0.9 }),
    );
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Side walls are visible. The front is open and so is a loading bay in the
    // back wall; invisible barriers keep the PLAYER in, but loose objects can leave.
    const t = 0.5, hh = wallHeight / 2;
    const wallMat = new THREE.MeshStandardMaterial({
      map: assets.texture('./assets/textures/wall_brick.png', [4, 2]),
      roughness: 0.95,
    });
    const wall = (sx, sz, x, z, visible = true) => {
      if (visible) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, wallHeight, sz), wallMat);
        m.position.set(x, hh, z);
        m.castShadow = m.receiveShadow = true;
        this.scene.add(m);
      }
      this.physics.addStaticBox([sx / 2, hh * 4, sz / 2], [x, hh, z]);
    };
    this.physics.addStaticBox([width / 2, 0.25, depth / 2], [0, -0.25, 0]);
    const [d0, d1] = SHOP.backDoor;
    const zBack = depth / 2 + t / 2, xEnd = width / 2 + t;
    wall(d0 + xEnd, t, (-xEnd + d0) / 2, zBack);              // back wall, west of the door
    wall(xEnd - d1, t, (d1 + xEnd) / 2, zBack);               // back wall, east of the door
    wall(t, depth, -width / 2 - t / 2, 0);
    wall(t, depth,  width / 2 + t / 2, 0);
    this.physics.addPlayerWall([width / 2 + t, 4, 0.3], [0, 4, -depth / 2 - 0.2]);          // front opening
    this.physics.addPlayerWall([(d1 - d0) / 2, 4, 0.3], [(d0 + d1) / 2, 4, depth / 2 + 0.1]); // back door
  }
}
