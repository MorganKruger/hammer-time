import * as THREE from 'three';
import { STATIONS } from '../config/stations.js';
import { SHOP } from '../config/constants.js';
import { assets } from '../core/AssetManager.js';
import { gableRoofGeometry } from '../world/Geometry.js';
import { signTexture, stripeTexture } from '../world/Textures.js';

/**
 * The smithy itself: an open-fronted shop on the street with a back-door
 * loading bay. Textured counter and anvil, timber ceiling and pitched roof,
 * striped awning and shop sign, and station signs hung from the ceiling on
 * chains. The smelter is built by entities/Furnace.js, and the
 * upgrade board by entities/BulletinBoard.js.
 * Each solid piece is a mesh plus a static physics box.
 */
export function buildShopLayout(engine) {
  const { scene, physics } = engine;
  const W = SHOP.width, D = SHOP.depth, H = SHOP.wallHeight;
  const FRONT = -D / 2; // -7
  const BACK = D / 2;   //  7

  const woodMat = new THREE.MeshStandardMaterial({
    map: assets.texture('./assets/textures/wood_planks.png', [2, 1]),
    roughness: 0.85,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: assets.texture('./assets/textures/wood_handle.png', [1, 1]),
    color: 0x8a6440,
    roughness: 0.9,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: assets.texture('./assets/textures/wood_handle.png', [1, 3]),
    color: 0x5a4030,
    roughness: 0.9,
  });
  const anvilMat = new THREE.MeshStandardMaterial({
    map: assets.texture('./assets/textures/anvil_iron.png', [2, 2]),
    metalness: 0.72,
    roughness: 0.42,
  });
  const metalTrimMat = new THREE.MeshStandardMaterial({
    map: assets.texture('./assets/textures/metal_iron.png'),
    metalness: 0.75,
    roughness: 0.4,
  });
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0xffd490, emissive: 0xffa94a, emissiveIntensity: 1.6 });

  const addBox = (size, pos, mat, { collide = true, shadow = true } = {}) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(...pos);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (collide) physics.addStaticBox(size.map((s) => s / 2), pos);
    return mesh;
  };
  const light = (color, intensity, distance, pos) => {
    const l = new THREE.PointLight(color, intensity, distance, 1.6);
    l.position.set(...pos);
    scene.add(l);
    return l;
  };

  // ---- Customer counter in the front opening -------------------------------
  addBox([6.0, 1.0, 1.0], [0, 0.5, -5.5], woodMat);
  addBox([6.4, 0.12, 1.3], [0, 1.06, -5.5], darkWoodMat, { shadow: false });
  for (const x of [-2.85, 0, 2.85]) addBox([0.16, 1.0, 0.16], [x, 0.5, -4.96], metalTrimMat, { collide: false });

  // ---- Open front: posts, rails, lintel -------------------------------------
  for (const x of [-3.5, 3.5]) addBox([0.45, H - 0.3, 0.45], [x, (H - 0.3) / 2, FRONT + 0.2], timberMat);
  for (const sx of [-1, 1]) {
    // Waist-high rails close the front on either side of the counter.
    const len = W / 2 - 3.7, cx = sx * (3.7 + len / 2);
    addBox([len, 0.1, 0.15], [cx, 1.0, FRONT + 0.55], timberMat);
    addBox([len, 0.08, 0.1], [cx, 0.55, FRONT + 0.55], timberMat, { collide: false });
    for (let i = 0; i <= 3; i++) addBox([0.12, 1.0, 0.12], [sx * (3.7 + (len * i) / 3), 0.5, FRONT + 0.55], timberMat, { collide: false });
  }
  addBox([W + 0.6, 0.5, 0.5], [0, H - 0.25, FRONT + 0.2], timberMat, { collide: false });

  // ---- Timber ceiling inside, pitched roof outside --------------------------
  addBox([W, 0.2, D], [0, H + 0.1, 0], woodMat, { collide: false });
  for (let x = -W / 2 + 2; x < W / 2; x += 4) addBox([0.3, 0.3, D], [x, H - 0.15, 0], timberMat, { collide: false });
  const overhang = 1.6;
  const roofSpan = D + overhang + 1.4;
  const roof = new THREE.Mesh(
    gableRoofGeometry(roofSpan, W + 3, 3.2, true),
    new THREE.MeshStandardMaterial({ color: 0x7a3a2b, roughness: 0.9, flatShading: true }),
  );
  roof.position.set(0, H + 0.2, FRONT - overhang + roofSpan / 2 - 0.7);
  roof.castShadow = roof.receiveShadow = true;
  scene.add(roof);

  // Fascia board along the eave with the shop sign mounted flat on it.
  const fasciaZ = FRONT - overhang - 0.4;
  addBox([W + 3, 0.7, 0.2], [0, H + 0.1, fasciaZ], new THREE.MeshStandardMaterial({ color: 0x3a2616, roughness: 0.9 }), { collide: false });
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 1.2),
    new THREE.MeshStandardMaterial({ map: signTexture('HAMMERSMITH'), roughness: 0.8 }),
  );
  sign.position.set(0, H + 0.1, fasciaZ - 0.11);
  scene.add(sign);

  // Striped awning over the counter, sloping down toward the street, on two posts.
  const awningTex = stripeTexture(); awningTex.repeat.set(6, 1);
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(7.4, 0.06, 2.7),
    new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.95 }),
  );
  awning.position.set(0, 3.1, FRONT - 1.35);
  awning.rotation.x = -0.26;
  awning.castShadow = true;
  scene.add(awning);
  for (const x of [-3.5, 3.5]) {
    addBox([0.14, 2.75, 0.14], [x, 1.37, FRONT - 2.6], timberMat, { collide: false });
    // Lantern hung from a bracket on the post.
    addBox([0.5, 0.05, 0.05], [x, 2.7, FRONT - 2.35], metalTrimMat, { collide: false, shadow: false });
    addBox([0.25, 0.35, 0.25], [x, 2.45, FRONT - 2.1], lanternMat, { collide: false, shadow: false });
  }
  light(0xffb868, 14, 12, [0, 2.6, FRONT - 1.4]);
  light(0xffc890, 16, 18, [-5, 3.4, 1.5]);
  light(0xffc890, 16, 18, [4, 3.4, 3]);

  // ---- Back door: an open loading bay onto the alley ------------------------
  const [bx0, bx1] = SHOP.backDoor;
  const bcx = (bx0 + bx1) / 2;
  for (const x of [bx0, bx1]) addBox([0.5, H - 0.3, 0.7], [x, (H - 0.3) / 2, BACK + 0.25], timberMat);
  addBox([bx1 - bx0 + 0.9, 0.7, 0.7], [bcx, H - 0.35, BACK + 0.25], timberMat, { collide: false });
  for (const hx of [bx0, bx1]) {
    // Door leaf, hinged at the jamb and swung open into the alley.
    const leafLen = 3, z0 = BACK + 0.6;
    addBox([0.12, 2.9, leafLen], [hx, 1.45, z0 + leafLen / 2], woodMat);
    addBox([0.16, 0.12, leafLen], [hx, 1.1, z0 + leafLen / 2], metalTrimMat, { collide: false });
    addBox([0.16, 0.12, leafLen], [hx, 2.3, z0 + leafLen / 2], metalTrimMat, { collide: false });
  }
  // Lantern on a short chain from the lintel.
  addBox([0.04, 0.35, 0.04], [bcx, 3.12, BACK + 0.7], metalTrimMat, { collide: false, shadow: false });
  addBox([0.25, 0.35, 0.25], [bcx, 2.8, BACK + 0.7], lanternMat, { collide: false, shadow: false });
  light(0xffc890, 12, 12, [bcx, 2.8, BACK - 1]);

  // ---- Blacksmith anvil -----------------------------------------------------
  const [ax, , az] = STATIONS.anvil.position;
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.55, 0.55, 10), darkWoodMat);
  stump.position.set(ax, 0.275, az);
  stump.castShadow = stump.receiveShadow = true;
  scene.add(stump);
  addBox([1.1, 0.14, 0.56], [ax, 0.62, az], anvilMat, { collide: false });
  addBox([0.62, 0.22, 0.36], [ax, 0.80, az], anvilMat, { collide: false });
  addBox([1.15, 0.18, 0.46], [ax, 0.98, az], anvilMat, { collide: false });
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.58, 10), anvilMat);
  horn.rotation.z = -Math.PI / 2;
  horn.position.set(ax + 0.82, 0.99, az);
  horn.castShadow = horn.receiveShadow = true;
  scene.add(horn);
  addBox([0.28, 0.12, 0.38], [ax - 0.68, 1.01, az], anvilMat, { collide: false });
  physics.addStaticBox([0.85, 0.54, 0.38], [ax, 0.54, az]);

  // ---- Station signs, hung from the ceiling on chains -----------------------
  const [px, , pz] = STATIONS.pile.position;
  const [sx_, , sz_] = STATIONS.smelter.position;
  hangSign('ORDERS', [0, 2.4, -6.7], 0);
  hangSign('ANVIL', [ax, 2.35, az - 1.3], 0);
  hangSign('ORE PILE', [px, 2.2, pz + 1.9], Math.PI);
  hangSign('SMELTER', [sx_, 2.55, sz_ + STATIONS.smelter.size[1] / 2 + 0.1], 0);

  /** A framed sign hanging from the ceiling by two chains, so it is never floating. */
  function hangSign(label, pos, rotY) {
    const group = addSign(scene, label, pos, rotY, woodMat, metalTrimMat);
    const top = H - pos[1] - 0.23;        // from the top of the board up to the ceiling
    for (const sx of [-0.62, 0.62]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, top, 5), metalTrimMat);
      chain.position.set(sx, 0.23 + top / 2, 0);
      group.add(chain);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.08), metalTrimMat);
      eye.position.set(sx, 0.23 + top, 0);
      group.add(eye);
    }
    return group;
  }
}

/** Framed wooden sign with canvas-rendered text. */
function addSign(scene, label, pos, rotY, woodMat, ironMat) {
  const group = new THREE.Group();
  group.position.set(...pos);
  group.rotation.y = rotY;

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.46, 0.08), woodMat);
  board.castShadow = true;
  group.add(board);

  // Iron corner brackets
  for (const sx of [-0.72, 0.72]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.11), ironMat);
    cap.position.x = sx;
    group.add(cap);
  }

  // Crisp text face
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3b2616';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#c89b54';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.38, 0.38),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }),
  );
  face.position.z = 0.045;
  group.add(face);

  // Back face so signs are readable from both sides
  const back = face.clone();
  back.rotation.y = Math.PI;
  back.position.z = -0.045;
  group.add(back);

  scene.add(group);
  return group;
}
