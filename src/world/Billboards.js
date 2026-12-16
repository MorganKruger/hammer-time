import * as THREE from 'three';

const W = 256, H = 288;

/** Little vector pictures of what the customer wants made or fixed. */
const ICONS = {
  sword(g) {
    g.fillStyle = '#dfe5ec'; g.strokeStyle = '#6b7480'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(128, 34); g.lineTo(146, 70); g.lineTo(146, 160); g.lineTo(110, 160); g.lineTo(110, 70); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#c9a24a'; g.fillRect(80, 160, 96, 14);
    g.fillStyle = '#5a3a22'; g.fillRect(120, 174, 16, 44);
    g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(128, 226, 11, 0, 7); g.fill();
  },
  dagger(g) {
    g.fillStyle = '#dfe5ec'; g.strokeStyle = '#6b7480'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(128, 76); g.lineTo(142, 104); g.lineTo(142, 166); g.lineTo(114, 166); g.lineTo(114, 104); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#c9a24a'; g.fillRect(92, 166, 72, 12);
    g.fillStyle = '#5a3a22'; g.fillRect(121, 178, 14, 32);
    g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(128, 216, 9, 0, 7); g.fill();
  },
  helm(g) {
    g.fillStyle = '#b8c0c9'; g.strokeStyle = '#59616b'; g.lineWidth = 5;
    g.beginPath(); g.arc(128, 128, 62, Math.PI, 0); g.lineTo(190, 186); g.lineTo(66, 186); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#20252b'; g.fillRect(84, 124, 88, 14);                       // visor slit
    g.fillRect(122, 138, 12, 40);                                              // nose guard gap
    g.fillStyle = '#c9a24a'; g.fillRect(122, 62, 12, 20);                      // crest
    g.strokeStyle = '#59616b'; g.beginPath(); g.moveTo(128, 66); g.lineTo(128, 124); g.stroke();
  },
  cleaver(g) {
    g.fillStyle = '#dfe5ec'; g.strokeStyle = '#6b7480'; g.lineWidth = 4;
    g.beginPath(); g.roundRect(58, 78, 112, 92, 8); g.fill(); g.stroke();
    g.fillStyle = '#20252b'; g.beginPath(); g.arc(88, 108, 9, 0, 7); g.fill();
    g.fillStyle = '#5a3a22'; g.fillRect(168, 112, 62, 22);
    g.fillStyle = '#c9a24a'; g.fillRect(168, 108, 8, 30);
  },
  plowshare(g) {
    g.fillStyle = '#9aa3ad'; g.strokeStyle = '#49515a'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(52, 190); g.quadraticCurveTo(100, 70, 206, 66); g.lineTo(186, 150); g.quadraticCurveTo(130, 188, 52, 190); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#20252b';
    g.beginPath(); g.arc(142, 112, 7, 0, 7); g.fill(); g.beginPath(); g.arc(112, 140, 7, 0, 7); g.fill();
  },
  kite_shield(g) {
    g.fillStyle = '#7a8da6'; g.strokeStyle = '#3d4a5c'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(70, 60); g.lineTo(186, 60); g.lineTo(186, 140); g.quadraticCurveTo(186, 190, 128, 224); g.quadraticCurveTo(70, 190, 70, 140); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#c9a24a'; g.fillRect(122, 66, 12, 150); g.fillRect(76, 108, 104, 12);
  },
  round_shield(g) {
    g.fillStyle = '#8a6a44'; g.strokeStyle = '#3d2a18'; g.lineWidth = 6;
    g.beginPath(); g.arc(128, 140, 78, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#b8c0c9'; g.beginPath(); g.arc(128, 140, 22, 0, 7); g.fill(); g.stroke();
  },
  spear(g) {
    g.fillStyle = '#6a4a2c'; g.fillRect(122, 80, 12, 150);
    g.fillStyle = '#dfe5ec'; g.strokeStyle = '#6b7480'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(128, 20); g.lineTo(150, 90); g.lineTo(106, 90); g.closePath(); g.fill(); g.stroke();
  },
  battleaxe(g) {
    g.fillStyle = '#6a4a2c'; g.fillRect(122, 40, 12, 190);
    g.fillStyle = '#b8c0c9'; g.strokeStyle = '#59616b'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(134, 52); g.quadraticCurveTo(210, 40, 204, 130); g.quadraticCurveTo(170, 110, 134, 112); g.closePath(); g.fill(); g.stroke();
  },
  warhammer(g) {
    g.fillStyle = '#6a4a2c'; g.fillRect(122, 80, 12, 150);
    g.fillStyle = '#b8c0c9'; g.strokeStyle = '#59616b'; g.lineWidth = 4;
    g.fillRect(70, 40, 116, 52); g.strokeRect(70, 40, 116, 52);
  },
  mace(g) {
    g.fillStyle = '#6a4a2c'; g.fillRect(122, 100, 12, 130);
    g.fillStyle = '#b8c0c9'; g.strokeStyle = '#59616b'; g.lineWidth = 4;
    g.beginPath(); g.arc(128, 74, 42, 0, 7); g.fill(); g.stroke();
    for (let a = 0; a < 6.3; a += 0.8) { g.beginPath(); g.moveTo(128 + Math.cos(a) * 42, 74 + Math.sin(a) * 42); g.lineTo(128 + Math.cos(a) * 58, 74 + Math.sin(a) * 58); g.stroke(); }
  },
  generic(g) {
    g.fillStyle = '#9aa3ad'; g.strokeStyle = '#49515a'; g.lineWidth = 5;
    g.fillRect(70, 180, 116, 26); g.strokeRect(70, 180, 116, 26);              // anvil-ish
    g.fillRect(96, 140, 64, 40); g.strokeRect(96, 140, 64, 40);
    g.beginPath(); g.moveTo(80, 140); g.lineTo(176, 140); g.lineTo(206, 120); g.lineTo(60, 120); g.closePath(); g.fill(); g.stroke();
  },
};

/** Draw the picture for an item/icon name into a 256-wide box (0,0)-(256,~240). */
export function drawIcon(g, name) {
  ({ longsword: 'sword', broadsword: 'sword', greathelm: 'helm' }[name] ? ICONS[{ longsword: 'sword', broadsword: 'sword', greathelm: 'helm' }[name]] : (ICONS[name] ?? ICONS.generic))(g);
}

/**
 * Speech-bubble style picture above a customer's head: what they want
 * (the item) and whether it is a new piece or a repair/upgrade.
 */
export function orderBillboardTexture(order) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const isNew = order.type === 'creation';
  const accent = isNew ? '#3f9a56' : '#d08a2a';

  // Bubble with a tail pointing down at the customer.
  g.fillStyle = '#f3e7c8'; g.strokeStyle = accent; g.lineWidth = 10;
  g.beginPath(); g.roundRect(8, 8, W - 16, 240, 28); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(104, 246); g.lineTo(128, 282); g.lineTo(152, 246); g.closePath(); g.fillStyle = '#f3e7c8'; g.fill();
  g.strokeStyle = accent; g.beginPath(); g.moveTo(104, 247); g.lineTo(128, 282); g.lineTo(152, 247); g.stroke();

  // Picture.
  g.save(); g.translate(0, -6);
  drawIcon(g, order.icon);
  g.restore();

  // Job-type badge and caption.
  g.fillStyle = accent; g.beginPath(); g.roundRect(14, 14, 92, 40, 12); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(isNew ? 'NEW' : 'REPAIR', 60, 35);
  g.fillStyle = '#4a3626'; g.font = 'bold 24px Georgia, serif';
  const name = String(order.item ?? '').replace(/\s*\(.*\)\s*$/, '');
  g.fillText(name, W / 2, 226);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
