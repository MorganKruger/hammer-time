import * as THREE from 'three';
import { ALLEY, STREET } from '../config/world.js';
import {
  mulberry32, facadeTexture, cobbleTexture, slabTexture, stoneWallTexture,
} from './Textures.js';
import { gableRoofGeometry, tiledBoxGeometry } from './Geometry.js';

const PLASTER = [0xe6d6b0, 0xd2bd9a, 0xc4b496, 0xddb89c, 0xb4b9b5, 0xcfa98a, 0xe0cfa8, 0xbfae92];
const ROOFS = [0x8a3b2b, 0x6e3226, 0x4a505c, 0x5a4a3a, 0x7a4a2a];

/**
 * Everything outside the shop: sky, ground, street, the tall buildings that
 * close the street in like a city canyon, the city walls and gates at both
 * ends, and street dressing. Static, no physics (the shop owns the physics).
 */
export function buildCity(engine) {
  const { scene } = engine;
  const rng = mulberry32(20260);
  const city = new THREE.Group();
  city.name = 'city';
  scene.add(city);

  const frozen = (m, shadow = false, receive = true) => {
    m.castShadow = shadow;
    m.receiveShadow = receive;
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    return m;
  };

  buildSky(scene);
  buildStreet(city, frozen);
  const facades = buildBuildings(city, rng, frozen);
  buildWallsAndGates(city, frozen);
  buildStreetDressing(city, rng, frozen, facades);
  buildColliders(engine);
}

// ---- sky -------------------------------------------------------------------

function buildSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x4f86c8) },
      mid: { value: new THREE.Color(0x9cc0e4) },
      bottom: { value: new THREE.Color(0xd9dfe4) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
      void main(){ float h = normalize(vP).y;
        vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : mix(mid, bottom, clamp(-h*6.0, 0.0, 1.0));
        c = mix(bottom, c, smoothstep(-0.02, 0.18, h));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), mat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
}

// ---- ground and street -----------------------------------------------------

function buildStreet(city, frozen) {
  const slab = slabTexture(), cobble = cobbleTexture();
  const mk = (w, d, y, z, tex, rx, rz, color = 0xffffff) => {
    tex = tex.clone(); tex.needsUpdate = true; tex.repeat.set(rx, rz);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.1, d),
      new THREE.MeshStandardMaterial({ map: tex, color, roughness: 0.95 }),
    );
    m.position.set(0, y, z);
    city.add(frozen(m));
  };
  const L = 170;
  const g = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: 0x5d564b, roughness: 1 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -0.15;
  city.add(frozen(g));

  const { nearWalk, road, farWalk } = STREET;
  mk(L, nearWalk[1] - nearWalk[0], -0.05, (nearWalk[0] + nearWalk[1]) / 2, slab, L / 4, 0.75);
  mk(L, road[1] - road[0], -0.09, (road[0] + road[1]) / 2, cobble, L / 4, 1.75);
  mk(L, farWalk[1] - farWalk[0], -0.05, (farWalk[0] + farWalk[1]) / 2, slab, L / 4, 0.75);
  mk(L, ALLEY.z1 - ALLEY.z0, -0.07, (ALLEY.z0 + ALLEY.z1) / 2, cobble, L / 4, 1.6);   // back alley
}

// ---- buildings -------------------------------------------------------------

function buildBuildings(city, rng, frozen) {
  const texDark = facadeTexture(false), texLit = facadeTexture(true);
  const matCache = new Map();
  const wallMat = (tint, lit) => {
    const key = `${tint}-${lit}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({ map: lit ? texLit : texDark, color: PLASTER[tint], roughness: 0.95 }));
    }
    return matCache.get(key);
  };
  const facades = [];
  const roofMats = ROOFS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }));
  const chimneyMat = new THREE.MeshStandardMaterial({ color: 0x6b5a50, roughness: 1 });

  /** Building footprint spans x in [x - w/2, x + w/2] and z in [zNear, zFar] (either order). */
  function building({ x, zNear, depthDir, w, d, h, shadow, detail }) {
    facades.push({ x, z: zNear, dir: -depthDir, w, h });   // dir: which way the street-facing wall looks
    const zc = zNear + (depthDir * d) / 2;
    const body = new THREE.Mesh(tiledBoxGeometry(w, h, d), wallMat((rng() * PLASTER.length) | 0, rng() < 0.25));
    body.position.set(x, h / 2, zc);
    city.add(frozen(body, shadow));

    const roofMat = roofMats[(rng() * roofMats.length) | 0];
    let roof;
    if (h > 26 && rng() < 0.5) {
      roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, Math.max(w, d) * 0.9, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(x, h + Math.max(w, d) * 0.45, zc);
    } else {
      const rise = Math.min(w, d) * 0.45 + 0.8;
      const alongX = true; // ridge parallel to the street, gables at the sides
      roof = new THREE.Mesh(gableRoofGeometry(d + 1, w + 0.8, rise, alongX), roofMat);
      roof.position.set(x, h, zc);
    }
    city.add(frozen(roof, shadow));

    if (detail && rng() < 0.45) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3, 0.9), chimneyMat);
      ch.position.set(x + (rng() - 0.5) * w * 0.5, h + 1.8, zc + (rng() - 0.5) * d * 0.4);
      city.add(frozen(ch, shadow));
    }
  }

  /** Lay buildings side by side along x. zFront is the street-facing wall; they extend `depthDir` from it. */
  function row({ x0, x1, zFront, depthDir, depth, hMin, hMax, gap = 0.12, shadow = false, detail = true, wMin = 6, wMax = 12, jitter = 0.15 }) {
    let x = x0;
    while (x < x1) {
      if (gap && rng() < gap && x > x0) { x += 2.5 + rng() * 2; continue; }
      const w = Math.min(wMin + rng() * (wMax - wMin), x1 - x);
      if (w < 3) break;
      building({
        x: x + w / 2, zNear: zFront, depthDir, w,
        d: depth * (1 - jitter + rng() * 2 * jitter), h: hMin + rng() * (hMax - hMin), shadow, detail,
      });
      x += w;
    }
  }

  const X = STREET.wallX - 2;
  // Across the street (north): tall, close, the canyon wall the player looks at.
  row({ x0: -X, x1: X, zFront: -20.2, depthDir: -1, depth: 14, hMin: 12, hMax: 26, shadow: true });
  row({ x0: -X - 10, x1: X + 10, zFront: -35, depthDir: -1, depth: 18, hMin: 20, hMax: 38, shadow: true });
  // Beside the shop: flush with its front line, shorter, like a row of shopfronts.
  // They stop at the alley (z = 7.5) behind the shop.
  row({ x0: 11.5, x1: X, zFront: STREET.frontZ, depthDir: 1, depth: ALLEY.z0 - STREET.frontZ, hMin: 9, hMax: 18, gap: 0, shadow: true, jitter: 0 });
  row({ x0: -X, x1: -11.5, zFront: STREET.frontZ, depthDir: 1, depth: ALLEY.z0 - STREET.frontZ, hMin: 9, hMax: 18, gap: 0, shadow: true, jitter: 0 });
  // Across the alley behind the shop, and further back.
  row({ x0: -X, x1: X, zFront: ALLEY.z1, depthDir: 1, depth: 16, hMin: 12, hMax: 26, shadow: true });
  row({ x0: -X - 10, x1: X + 10, zFront: ALLEY.z1 + 17, depthDir: 1, depth: 20, hMin: 20, hMax: 38 });
  // Distant skyline (rendered, fogged, never close).
  row({ x0: -110, x1: 110, zFront: -56, depthDir: -1, depth: 22, hMin: 26, hMax: 52, gap: 0.05, detail: false, wMin: 9, wMax: 16 });
  row({ x0: -110, x1: 110, zFront: 46, depthDir: 1, depth: 22, hMin: 26, hMax: 52, gap: 0.05, detail: false, wMin: 9, wMax: 16 });
  for (const sx of [-1, 1]) {
    for (let zc = -60; zc <= 60; zc += 17) {
      for (let k = 0; k < 3; k++) {
        const w = 9 + rng() * 6, d = 10 + rng() * 6;
        building({ x: sx * (76 + k * 16 + rng() * 4), zNear: zc - d / 2, depthDir: 1, w, d, h: 20 + rng() * 26, shadow: false, detail: false });
      }
    }
  }  return facades;
}

// ---- city walls and gates --------------------------------------------------

function buildWallsAndGates(city, frozen) {
  const stone = stoneWallTexture();
  const mat = (rx, ry) => {
    const t = stone.clone(); t.needsUpdate = true; t.repeat.set(rx, ry);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
  };
  const towerRoof = new THREE.MeshStandardMaterial({ color: 0x4a505c, roughness: 0.9, flatShading: true });
  const merlonMat = mat(1, 1);
  const H = 15, T = 5;
  const gateZ = [STREET.farWalk[0], STREET.nearWalk[1]]; // [-20, -7]
  const gateC = (gateZ[0] + gateZ[1]) / 2;

  const merlons = (x, z0, z1) => {
    const n = Math.floor((z1 - z0) / 2.4);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(T - 0.6, 1.4, 1.3), merlonMat, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { m.makeTranslation(x, H + 0.7, z0 + 1.2 + i * 2.4); inst.setMatrixAt(i, m); }
    city.add(frozen(inst, true));
  };

  for (const sx of [-1, 1]) {
    const x = sx * (STREET.wallX + T / 2);
    const seg = (z0, z1) => {
      const len = z1 - z0;
      const w = new THREE.Mesh(new THREE.BoxGeometry(T, H, len), mat(len / 8, H / 8));
      w.position.set(x, H / 2, (z0 + z1) / 2);
      city.add(frozen(w, true));
      merlons(x, z0, z1);
    };
    seg(-70, gateZ[0]);
    seg(gateZ[1], 70);

    // Gatehouse lintel spanning the road and both sidewalks.
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(T, 6, gateZ[1] - gateZ[0]), mat(2, 1));
    lintel.position.set(x, H - 3, gateC);
    city.add(frozen(lintel, true));
    merlons(x, gateZ[0], gateZ[1]);

    // Flanking towers.
    for (const tz of [gateZ[0] - 2.5, gateZ[1] + 2.5]) {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, H + 8, 16), mat(3, 3));
      tw.position.set(sx * (STREET.wallX + 1.5), (H + 8) / 2, tz);
      city.add(frozen(tw, true));
      const cap = new THREE.Mesh(new THREE.ConeGeometry(4.6, 6, 16), towerRoof);
      cap.position.set(tw.position.x, H + 8 + 3, tz);
      city.add(frozen(cap, true));
    }
  }
}

// ---- street dressing -------------------------------------------------------

function buildStreetDressing(city, rng, frozen, facades) {
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.7, metalness: 0.5 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xffd490, emissive: 0xffa94a, emissiveIntensity: 1.6 });
  const postGeo = new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8);
  const lampGeo = new THREE.BoxGeometry(0.32, 0.46, 0.32);
  const armGeo = new THREE.BoxGeometry(0.5, 0.05, 0.05);

  const lamp = (x, z, side) => {
    const p = new THREE.Mesh(postGeo, iron); p.position.set(x, 1.8, z);
    const a = new THREE.Mesh(armGeo, iron); a.position.set(x, 3.4, z + side * 0.25); a.rotation.y = Math.PI / 2;
    const l = new THREE.Mesh(lampGeo, glow); l.position.set(x, 3.2, z + side * 0.5);
    city.add(frozen(p, true), frozen(a), frozen(l, false, false));
  };
  for (let x = -60; x <= 60; x += 12) { lamp(x + 2, -9.95, 1); lamp(x - 2, -17.05, -1); }

  // Barrels and crates stacked against the building fronts.
  const barrelGeo = new THREE.CylinderGeometry(0.38, 0.4, 0.9, 12);
  const crateGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
  const woods = [0x7a5230, 0x6a4628, 0x8a6a40].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const prop = (x, z) => {
    const kind = rng();
    const m = kind < 0.5
      ? new THREE.Mesh(barrelGeo, woods[(rng() * 3) | 0])
      : new THREE.Mesh(crateGeo, woods[(rng() * 3) | 0]);
    m.position.set(x, kind < 0.5 ? 0.45 : 0.4, z);
    m.rotation.y = rng() * 3;
    city.add(frozen(m, true));
    if (kind > 0.75) { // stacked crate
      const top = new THREE.Mesh(crateGeo, woods[(rng() * 3) | 0]);
      top.position.set(x + 0.05, 1.2, z); top.rotation.y = rng() * 3;
      city.add(frozen(top, true));
    }
  };
  for (let i = 0; i < 26; i++) prop((rng() * 2 - 1) * 58, -19.4 + rng() * 0.4);
  for (let i = 0; i < 20; i++) {
    const x = (rng() * 2 - 1) * 58;
    if (Math.abs(x) > 12.5) prop(x, -7.8 - rng() * 0.3);
  }

  // Banners hang from a rod bracketed to a real street-facing wall (the buildings
  // across the road and the shopfronts beside ours), never in mid-air.
  const banner = [0x8a2a2a, 0x24456e, 0x2f5f3a, 0xb98a2c, 0x5a2a6a];
  const bGeo = new THREE.PlaneGeometry(1.3, 3.6);
  const rodGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6);
  const bracketGeo = new THREE.BoxGeometry(0.08, 0.08, 0.35);
  const street = facades.filter((f) => (f.z === -20.2 && f.dir > 0) || (f.z === STREET.frontZ && f.dir < 0));
  for (const f of street) {
    if (f.w < 4.5 || rng() < 0.35) continue;
    const x = f.x + (rng() - 0.5) * (f.w - 2.4);
    const rodY = Math.min(8.8, f.h - 1.2);
    const out = f.dir;                                   // +1 faces +z, -1 faces -z
    const mat = new THREE.MeshStandardMaterial({ color: banner[(rng() * banner.length) | 0], roughness: 0.9, side: THREE.DoubleSide });
    const rod = new THREE.Mesh(rodGeo, iron);
    rod.rotation.z = Math.PI / 2; rod.position.set(x, rodY, f.z + out * 0.38);
    city.add(frozen(rod));
    for (const sx of [-0.7, 0.7]) {
      const br = new THREE.Mesh(bracketGeo, iron);
      br.position.set(x + sx, rodY, f.z + out * 0.18);
      city.add(frozen(br));
    }
    const b = new THREE.Mesh(bGeo, mat);
    b.position.set(x, rodY - 1.85, f.z + out * 0.4);
    if (out < 0) b.rotation.y = Math.PI;
    city.add(frozen(b));
  }
}

// ---- collision for the outdoor space ---------------------------------------
// Things thrown out of the shop land on the sidewalk/road/alley and bounce off
// the building fronts, but cannot leave the street corridor. (Visual only
// otherwise: buildings, NPCs and props have no physics.)

function buildColliders(engine) {
  const box = (hx, hy, hz, x, y, z) => engine.physics.addStaticBox([hx, hy, hz], [x, y, z]);
  const END = STREET.limitX + 8;                       // street end caps, beyond the crowd wrap
  box(110, 0.25, 70, 0, -0.25, 0);                     // ground everywhere
  box(END, 15, 0.65, 0, 15, STREET.farWalk[0] - 0.65); // fronts of the buildings across the street
  box(END, 15, 0.5, 0, 15, ALLEY.z1 + 0.5);            // far side of the back alley
  for (const sx of [-1, 1]) {
    const x0 = 11.5, len = END - x0;
    box(len / 2, 10, (ALLEY.z0 - STREET.frontZ) / 2, sx * (x0 + len / 2), 10, (ALLEY.z0 + STREET.frontZ) / 2); // shops beside ours
    box(0.5, 15, (STREET.nearWalk[1] - STREET.farWalk[0]) / 2 , sx * (END + 0.5), 15, (STREET.nearWalk[1] + STREET.farWalk[0]) / 2); // street end
    box(0.5, 15, (ALLEY.z1 - ALLEY.z0) / 2, sx * (END + 0.5), 15, (ALLEY.z0 + ALLEY.z1) / 2);                                        // alley end
  }
}
