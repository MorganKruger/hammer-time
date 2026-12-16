import * as THREE from 'three';
import { EVENTS, SHOP } from '../config/constants.js';
import { UPGRADES, UPGRADE_CATEGORIES } from '../config/upgrades.js';
import { HAMMERS } from '../config/hammers.js';
import { assets } from '../core/AssetManager.js';
import { signTexture } from '../world/Textures.js';

const NW = 1.95, NH = 0.78;     // one notice, in metres
const CW = 512, CH = 205;       // its canvas

/**
 * Upgrade board on the west wall (away from the smelter). Every upgrade is a
 * notice pinned to the board, in columns Hammers / Shop / Marketing. Hit a notice
 * with the hammer to buy its next level (or equip an owned hammer); each
 * purchase leaves a dent in the notice, so the board shows what you own.
 */
export function buildBulletinBoard(engine, { upgrades, z = 0 }) {
  const { scene, physics, bus } = engine;
  const x = -SHOP.width / 2 + 0.07;
  const cy = 2.0, bw = 6.6, bh = 2.95;

  const timber = new THREE.MeshStandardMaterial({
    map: assets.texture('./assets/textures/wood_handle.png', [2, 1]), color: 0x6a4a30, roughness: 0.9,
  });
  const bar = (sy, sz, py, pz) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, sy, sz), timber);
    m.position.set(x - 0.01, py, pz); m.castShadow = true; scene.add(m);
  };

  // Cork backing.
  const c = document.createElement('canvas'); c.width = 1024; c.height = 460;
  const g = c.getContext('2d');
  g.fillStyle = '#a8794a'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(60,30,10,0.18)' : 'rgba(255,220,170,0.15)';
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const cork = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  cork.rotation.y = Math.PI / 2;
  cork.position.set(x, cy, z);
  cork.receiveShadow = true;
  scene.add(cork);
  bar(0.14, bw + 0.28, cy + bh / 2 + 0.07, z); bar(0.14, bw + 0.28, cy - bh / 2 - 0.07, z);
  bar(bh, 0.14, cy, z - bw / 2 - 0.07); bar(bh, 0.14, cy, z + bw / 2 + 0.07);

  const head = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.55), new THREE.MeshStandardMaterial({ map: signTexture('UPGRADES'), roughness: 0.8 }));
  head.rotation.y = Math.PI / 2;
  head.position.set(x + 0.005, cy + bh / 2 + 0.55, z);
  scene.add(head);
  bar(0.65, 3.35, cy + bh / 2 + 0.55, z);

  // One notice per upgrade, a column per category. (Wall looks along +x, so the board's left is +z.)
  const notices = [];
  UPGRADE_CATEGORIES.forEach((cat, col) => {
    UPGRADES.filter((u) => u.cat === cat.id).forEach((u, row) => {
      const nz = z + bw / 2 - 1.15 - col * 2.2;          // column centre
      const ny = cy + bh / 2 - 0.55 - row * 0.95;
      const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH;
      const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(NW, NH), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
      mesh.rotation.y = Math.PI / 2;
      mesh.position.set(x + 0.012, ny, nz);
      mesh.rotation.z = ((u.id.length * 7) % 5 - 2) * 0.012;      // pinned a little crooked
      mesh.userData.noAim = false;
      scene.add(mesh);
      const n = { u, canvas, map, mesh, catLabel: cat.label };
      notices.push(n);
      // Solid target for the hammer, just in front of the wall.
      const body = physics.addStaticBox([0.06, NH / 2, NW / 2], [x + 0.06, ny, nz]);
      body.onHammer = () => buy(n);
    });
  });

  function buy(n) {
    const u = n.u, lvl = upgrades.level(u.id), price = upgrades.nextPrice(u);
    const say = (text) => bus.emit(EVENTS.HUD_WARNING, { text, durationSec: 1.6 });
    if (u.hammer && upgrades.ownedHammers.has(u.hammer)) {
      if (upgrades.equipped === u.hammer) return say(`${u.name} already equipped`);
      upgrades.equip(u.hammer); return say(`Equipped ${u.name}`);
    }
    if (price == null) return say(`${u.name} is maxed`);
    if (!upgrades.buy(u.id)) return say(`Not enough gold: ${u.name} costs ${price}g`);
    say(`Bought ${u.name}${u.levels.length > 1 ? ` (level ${lvl + 1})` : ''}`);
  }

  function draw(n) {
    const u = n.u, lvl = upgrades.level(u.id), price = upgrades.nextPrice(u);
    const g = n.canvas.getContext('2d');
    const owned = !!u.hammer && upgrades.ownedHammers.has(u.hammer);
    g.fillStyle = '#efe2c0'; g.fillRect(0, 0, CW, CH);
    g.strokeStyle = '#b79a62'; g.lineWidth = 6; g.strokeRect(5, 5, CW - 10, CH - 10);
    g.fillStyle = '#7a1f1f'; g.font = 'bold 40px Georgia, serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(u.name, 22, 52);
    g.fillStyle = '#4a3626'; g.font = '23px Georgia, serif';
    wrap(g, u.desc, 22, 90, CW - 44, 28, 2);
    // Price line.
    g.font = 'bold 32px Georgia, serif'; g.textAlign = 'right';
    let label, color;
    if (owned) { const eq = upgrades.equipped === u.hammer; label = eq ? 'EQUIPPED' : 'OWNED - hit to equip'; color = eq ? '#2f7a3a' : '#8a6a20'; }
    else if (price == null) { label = 'MAXED'; color = '#2f7a3a'; }
    else { label = `${price} gold`; color = upgrades.days.gold >= price ? '#2f7a3a' : '#9a2a2a'; }
    g.fillStyle = color; g.fillText(label, CW - 24, CH - 24);
    // Level pips.
    g.textAlign = 'left';
    u.levels.forEach((_, i) => {
      g.beginPath(); g.arc(34 + i * 30, CH - 34, 10, 0, 7);
      g.fillStyle = i < lvl ? '#c9a24a' : 'rgba(0,0,0,0)'; g.fill();
      g.strokeStyle = '#8a6a20'; g.lineWidth = 3; g.stroke();
    });
    // A hammer dent for every purchase (hammers count as one).
    const dents = u.hammer ? (owned ? 1 : 0) : lvl;
    for (let i = 0; i < dents; i++) dent(g, 330 + i * 56 - (dents - 1) * 20 + ((u.id.length * 13 + i * 31) % 20), 40 + ((i * 47 + u.id.length * 11) % 30), 30 + (i % 2) * 6);
    n.map.needsUpdate = true;
  }

  const redraw = () => notices.forEach(draw);
  bus.on(EVENTS.UPGRADE_CHANGED, redraw);
  bus.on(EVENTS.GOLD_CHANGED, redraw);
  redraw();

  return { mesh: cork, meshes: [cork, ...notices.map((n) => n.mesh)] };
}

/** A hammer-face dent: dark centre, cracked ring, pale rim. */
function dent(g, x, y, r) {
  const grad = g.createRadialGradient(x, y, r * 0.1, x, y, r);
  grad.addColorStop(0, 'rgba(40,25,15,0.85)'); grad.addColorStop(0.6, 'rgba(70,45,25,0.55)'); grad.addColorStop(1, 'rgba(70,45,25,0)');
  g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.strokeStyle = 'rgba(40,25,15,0.8)'; g.lineWidth = 2.5;
  for (let a = 0.3; a < 6.2; a += 1.25) { g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5); g.lineTo(x + Math.cos(a + 0.15) * r * 1.25, y + Math.sin(a + 0.15) * r * 1.25); g.stroke(); }
  g.strokeStyle = 'rgba(255,245,220,0.7)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * 0.75, 3.6, 5.2); g.stroke();
}

function wrap(g, text, x, y, maxW, lh, maxLines) {
  const words = text.split(' '); let line = '', n = 0;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y + n * lh); line = w; if (++n >= maxLines) return; } else line = t;
  }
  if (line) g.fillText(line, x, y + n * lh);
}
