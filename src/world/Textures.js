import * as THREE from 'three';

/** Small seeded RNG so the city looks the same every load. */
export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function make(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const speckle = (ctx, w, h, n, alpha = 0.06) => {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
};

/** One wall tile: 4m x 4m (one floor, one window). Tint it per building with material.color. */
export function facadeTexture(lit) {
  return make(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#efe6d2'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 400);
    ctx.fillStyle = '#6a4a30';
    ctx.fillRect(0, 0, w, 7); ctx.fillRect(0, 0, 7, h);               // timber frame
    ctx.fillStyle = '#7a5236';
    ctx.fillRect(22, 30, 9, 68); ctx.fillRect(97, 30, 9, 68);         // shutters
    ctx.fillStyle = '#4a3626'; ctx.fillRect(32, 24, 64, 78);          // window frame
    ctx.fillStyle = lit ? '#ffcf7a' : '#37465a'; ctx.fillRect(37, 29, 54, 68);
    if (!lit) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(37, 29, 54, 14); }
    ctx.fillStyle = '#4a3626'; ctx.fillRect(62, 29, 4, 68); ctx.fillRect(37, 60, 54, 4); // mullions
    ctx.fillStyle = '#9a8f80'; ctx.fillRect(28, 102, 72, 7);          // sill
  });
}

export function cobbleTexture() {
  return make(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4a4742'; ctx.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += 16, row++) {
      for (let x = (row % 2) * 8; x < w + 16; x += 16) {
        const g = 78 + Math.random() * 40;
        ctx.fillStyle = `rgb(${g},${g - 4},${g - 10})`;
        ctx.beginPath(); ctx.roundRect(x + 1, y + 1, 14, 14, 4); ctx.fill();
      }
    }
  });
}

export function slabTexture() {
  return make(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#a39e94'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 900, 0.08);
    ctx.strokeStyle = '#7d776e'; ctx.lineWidth = 3;
    for (let i = 0; i <= w; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
  });
}

export function stoneWallTexture() {
  return make(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6d6a64'; ctx.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += 32, row++) {
      for (let x = (row % 2) * 32; x < w + 64; x += 64) {
        const g = 120 + Math.random() * 40;
        ctx.fillStyle = `rgb(${g},${g - 6},${g - 14})`;
        ctx.fillRect(x + 2, y + 2, 60, 28);
      }
    }
    speckle(ctx, w, h, 700, 0.07);
  });
}

export function plankTexture() {
  return make(256, 256, (ctx, w, h) => {
    for (let x = 0; x < w; x += 32) {
      const g = 70 + Math.random() * 25;
      ctx.fillStyle = `rgb(${g + 20},${g},${g - 22})`; ctx.fillRect(x, 0, 32, h);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, 0, 2, h);
      for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(x + Math.random() * 30, 0, 1, h); }
    }
  });
}

export function stripeTexture() {
  return make(128, 16, (ctx, w, h) => {
    for (let x = 0; x < w; x += 16) { ctx.fillStyle = (x / 16) % 2 ? '#e8dcc0' : '#a8322d'; ctx.fillRect(x, 0, 16, h); }
  });
}

export function signTexture(text) {
  return make(1024, 192, (ctx, w, h) => {
    ctx.fillStyle = '#3a2616'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 600, 0.1);
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 8; ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#e2bd5c'; ctx.font = 'bold 118px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 6);
  }, false);
}
