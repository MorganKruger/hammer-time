import * as THREE from 'three';
import { EVENTS, SHOP } from '../config/constants.js';
import { assets } from '../core/AssetManager.js';
import { drawIcon } from '../world/Billboards.js';
import { signTexture } from '../world/Textures.js';

const NW = 1.95, NH = 1.25;
const CW = 390, CH = 250;

/** How many waiting customers want each item (shown as stars on its template). */
export class Demand {
  constructor(bus) { this.bus = bus; this.stars = new Map(); }
  count(id) { return this.stars.get(id) ?? 0; }
  add(id) { this.stars.set(id, this.count(id) + 1); this.bus.emit(EVENTS.DEMAND_CHANGED, { id }); }
  remove(id) { if (this.count(id) > 0) { this.stars.set(id, this.count(id) - 1); this.bus.emit(EVENTS.DEMAND_CHANGED, { id }); } }
}

/** Which template the player has chosen to forge. Read by the AnvilSystem. */
export class TemplateSelection {
  constructor(bus) { this.bus = bus; this.selected = null; }
  select(entry) {
    this.selected = entry;
    this.bus.emit(EVENTS.TEMPLATE_SELECTED, { template: entry });
  }
}

/**
 * Blueprint templates pinned along the back wall, one per piece of equipment
 * in the catalog. Hit one with the hammer to choose what the next bar becomes.
 * The chosen template gets a gold frame and a hammer dent.
 */
export function buildTemplateWall(engine, { catalog, selection, demand }) {
  const { scene, physics, bus } = engine;
  const zWall = SHOP.depth / 2 - 0.07;               // inner face of the back wall, nudged out
  const x0 = -9.4, dx = 2.15, cols = 6;
  const timber = new THREE.MeshStandardMaterial({
    map: assets.texture('./assets/textures/wood_handle.png', [4, 1]), color: 0x6a4a30, roughness: 0.9,
  });

  const boardW = cols * dx + 0.5, boardCx = x0 + ((cols - 1) * dx) / 2;
  const rows = Math.ceil(catalog.length / cols), boardH = rows * (NH + 0.2) + 0.3, boardCy = 2.0;
  const backing = new THREE.Mesh(new THREE.BoxGeometry(boardW, boardH, 0.1), timber);
  backing.position.set(boardCx, boardCy, zWall + 0.02);
  backing.receiveShadow = true;
  scene.add(backing);
  const head = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.55), new THREE.MeshStandardMaterial({ map: signTexture('TEMPLATES'), roughness: 0.8 }));
  head.rotation.y = Math.PI;
  head.position.set(boardCx, boardCy + boardH / 2 + 0.45, zWall - 0.03);
  scene.add(head);
  const headBack = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.7, 0.1), timber);
  headBack.position.set(boardCx, boardCy + boardH / 2 + 0.45, zWall + 0.02);
  scene.add(headBack);

  const entries = catalog.map((item, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = x0 + col * dx;
    const y = boardCy + boardH / 2 - 0.15 - NH / 2 - row * (NH + 0.2);
    const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(NW, NH), new THREE.MeshStandardMaterial({ map, roughness: 0.9 }));
    mesh.rotation.y = Math.PI;                         // faces into the shop (-z)
    mesh.rotation.z = (((i * 7) % 5) - 2) * 0.012;
    mesh.position.set(x, y, zWall - 0.035);
    scene.add(mesh);
    const entry = { id: item.id, item, canvas, map, mesh, hits: item.mass >= 25 ? 2 : 1 };
    const body = physics.addStaticBox([NW / 2, NH / 2, 0.04], [x, y, zWall - 0.04]);
    body.onHammer = () => {
      selection.select(entry);
      bus.emit(EVENTS.HUD_WARNING, { text: `Template: ${item.name}`, durationSec: 1.4 });
    };
    return entry;
  });

  function draw(e) {
    const g = e.canvas.getContext('2d');
    const sel = selection.selected === e;
    g.fillStyle = '#b8d0e6'; g.fillRect(0, 0, CW, CH);                    // blueprint blue
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1;
    for (let k = 0; k < CW; k += 26) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, CH); g.stroke(); }
    for (let k = 0; k < CH; k += 26) { g.beginPath(); g.moveTo(0, k); g.lineTo(CW, k); g.stroke(); }
    g.strokeStyle = sel ? '#d9a521' : '#3d5a78'; g.lineWidth = sel ? 12 : 6; g.strokeRect(3, 3, CW - 6, CH - 6);
    g.save(); g.translate(CW / 2 - 118, 4); g.scale(0.82, 0.82); drawIcon(g, e.id); g.restore();
    g.fillStyle = '#1e3550'; g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(e.item.name, CW / 2, CH - 14);
    g.font = '20px Georgia, serif'; g.textAlign = 'left';
    g.fillText(`${e.hits} hit${e.hits > 1 ? 's' : ''}`, 14, 30);
    const stars = demand.count(e.id);
    if (stars) {   // one star per customer waiting for this item
      g.fillStyle = '#e3a400'; g.strokeStyle = '#6a4a00'; g.lineWidth = 2; g.font = 'bold 34px Georgia, serif'; g.textAlign = 'right';
      const t = '\u2605'.repeat(Math.min(stars, 4));
      g.strokeText(t, CW - 12, 36); g.fillText(t, CW - 12, 36);
    }
    if (sel) {   // hammer dent
      const x = CW - 56, y = 92, r = 30;
      const grad = g.createRadialGradient(x, y, 3, x, y, r);
      grad.addColorStop(0, 'rgba(20,20,30,0.85)'); grad.addColorStop(0.6, 'rgba(30,40,60,0.5)'); grad.addColorStop(1, 'rgba(30,40,60,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = 'rgba(20,20,30,0.8)'; g.lineWidth = 3;
      for (let a = 0.3; a < 6.2; a += 1.25) { g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5); g.lineTo(x + Math.cos(a + 0.15) * r * 1.25, y + Math.sin(a + 0.15) * r * 1.25); g.stroke(); }
      g.fillStyle = '#b07a00'; g.font = 'bold 22px Georgia, serif'; g.textAlign = 'right'; g.fillText('SELECTED', CW - 12, CH - 48);
    }
    e.map.needsUpdate = true;
  }
  const redraw = () => entries.forEach(draw);
  bus.on(EVENTS.TEMPLATE_SELECTED, redraw);
  bus.on(EVENTS.DEMAND_CHANGED, redraw);
  redraw();

  return { entries, meshes: [backing, ...entries.map((e) => e.mesh)] };
}
