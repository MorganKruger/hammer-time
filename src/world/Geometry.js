import * as THREE from 'three';

/**
 * Gable roof prism with its base on y=0. `span` is the width across the slope,
 * `len` runs along the ridge. Ridge runs along z, or along x if `alongX`.
 */
export function gableRoofGeometry(span, len, height, alongX = false) {
  const s = new THREE.Shape();
  s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, height); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  if (alongX) g.rotateY(Math.PI / 2);
  return g;
}

/** Box whose UVs tile every `tile` metres, so one wall texture fits any building size. */
export function tiledBoxGeometry(w, h, d, tile = 4) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 verts each)
  const scales = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * scales[f][0]) / tile, (uv.getY(k) * scales[f][1]) / tile);
    }
  }
  return g;
}
