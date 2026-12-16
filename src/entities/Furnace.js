import * as THREE from 'three';
import { EVENTS } from '../config/constants.js';
import { HEAT, MATERIALS } from '../config/materials.js';
import { assets } from '../core/AssetManager.js';

const GAUGE = { w: 0.56, h: 1.3, cw: 140, ch: 400, tubeX: 106, top: 40, bottom: 380 };

/**
 * A smelter or forge: three-sided brick housing open toward the player, a
 * bellows beside it that must be hammered to raise the heat, and a wall
 * thermometer showing the current temperature against each material's
 * target range. A smelter also gets a chute out of its open front that bars
 * slide down.
 *
 *  temp    current temperature (HEAT.ambient .. HEAT.max)
 *  status  short text shown under the temperature (set by SmithingSystem)
 *
 * `mods` is a shared object ({ heatGain, coolMult }) the upgrade system edits.
 */
export class Furnace {
  constructor(engine, station, { kind, mods = { heatGain: 1, coolMult: 1 } }) {
    this.engine = engine;
    this.station = station;
    this.kind = kind;
    this.mods = mods;
    this.temp = HEAT.ambient;
    this.status = '';
    this.interactMeshes = [];
    this._squeeze = 0;
    this._flare = 0;
    this._readoutT = 0;
    this._lastReadout = '';

    const [cx, , cz] = station.position;
    const [w, d] = station.size;
    this.cx = cx; this.cz = cz; this.w = w; this.d = d;

    this.brick = new THREE.MeshStandardMaterial({ map: assets.texture('./assets/textures/smelter_brick.png', [2, 2]), roughness: 0.92 });
    this.iron = new THREE.MeshStandardMaterial({ map: assets.texture('./assets/textures/metal_iron.png'), metalness: 0.75, roughness: 0.4 });
    this.wood = new THREE.MeshStandardMaterial({ map: assets.texture('./assets/textures/wood_handle.png'), color: 0x8a6440, roughness: 0.9 });

    this._housing();
    this._coals();
    this._bellows();
    this._gauge();
    if (kind === 'smelter') this._chute();
  }

  // ---- parts ---------------------------------------------------------------

  _box(size, pos, material, { solid = true, shadow = true, tiltX = 0 } = {}) {
    const { scene, physics } = this.engine;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...pos);
    mesh.rotation.x = tiltX;
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    scene.add(mesh);
    const body = solid ? physics.addStaticBox(size.map((s) => s / 2), pos, tiltX) : null;
    return { mesh, body };
  }

  _housing() {
    const { cx, cz, w, d, engine } = this;
    const h = this.kind === 'smelter' ? 1.65 : 1.5, t = 0.27;
    this.height = h;
    this._box([w, h, t], [cx, h / 2, cz - d / 2 + t / 2], this.brick);
    this._box([t, h, d], [cx - w / 2 + t / 2, h / 2, cz], this.brick);
    this._box([t, h, d], [cx + w / 2 - t / 2, h / 2, cz], this.brick);

    // Hood and flue up through the ceiling and roof.
    const hoodMat = this.kind === 'smelter' ? this.brick : this.iron;
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.55, 1.1, 4), hoodMat);
    hood.rotation.y = Math.PI / 4;
    hood.position.set(cx, h + 0.55, cz);
    hood.castShadow = true;
    engine.scene.add(hood);
    const flue = new THREE.Mesh(new THREE.BoxGeometry(0.75, 6.2, 0.75), this.brick);
    flue.position.set(cx, h + 3.1 + 0.3, cz);
    engine.scene.add(flue);

    const glow = this.kind === 'smelter' ? 0xff5a1f : 0xffb24a;
    this.light = new THREE.PointLight(glow, 0, 10, 1.6);
    this.light.position.set(cx, 1.0, cz);
    engine.scene.add(this.light);
  }

  /** Glowing coals / molten pool on the floor of the housing. Brightness follows temperature. */
  _coals() {
    const { cx, cz, w, d } = this;
    this.coalMat = new THREE.MeshStandardMaterial({
      map: assets.texture('./assets/textures/forge_coals.png', [2, 2]),
      emissive: 0x000000, roughness: 0.8,
    });
    const coals = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.7, d - 0.9), this.coalMat);
    coals.rotation.x = -Math.PI / 2;
    coals.position.set(cx, 0.04, cz - 0.15);
    this.engine.scene.add(coals);
  }

  /**
   * Bellows on the housing's front right, under the gauge: a stand, two boards with a leather
   * fold between, and a nozzle into the housing. Hit it with the hammer.
   */
  _bellows() {
    const { cx, cz, w, d } = this;
    // Directly below the temperature gauge (same x), a little further out so the gauge post sits behind it.
    const bx = cx + w / 2 + 0.55, bz = cz + d / 2 + 0.4, y0 = 0.52;
    const leather = new THREE.MeshStandardMaterial({ map: assets.texture('./assets/textures/leather_wrap.png'), color: 0x8a6a50, roughness: 1 });
    const { scene } = this.engine;

    this._box([0.9, 0.5, 0.55], [bx, 0.25, bz], this.wood, { solid: false });                 // stand
    this.bottom = this._box([1.0, 0.07, 0.6], [bx, y0, bz], this.wood, { solid: false }).mesh;
    this.fold = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.3, 0.5), leather);
    this.fold.position.set(bx, y0 + 0.18, bz);
    this.fold.castShadow = true;
    scene.add(this.fold);
    this.top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.6), this.wood);
    this.topBaseY = y0 + 0.35;
    this.top.position.set(bx, this.topBaseY, bz);
    this.top.castShadow = true;
    scene.add(this.top);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.55, 8), this.iron);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(bx - 0.72, y0 + 0.2, bz);
    scene.add(nozzle);

    // One hit target that covers the whole bellows.
    const hit = this.engine.physics.addStaticBox([0.55, 0.45, 0.33], [bx, 0.55, bz]);
    hit.onHammer = (h) => this.pump(h.power);
    this.interactMeshes.push(this.top, this.fold, this.bottom);
    this.bellowsPos = new THREE.Vector3(bx, 0.6, bz);
  }

  /** Wall thermometer with a scale and the target range of each material. */
  _gauge() {
    const { cx, cz, w, d } = this;
    // Front right corner of the smelter, on a post, facing the player.
    const px = cx + w / 2 + 0.55, py = 1.8, pz = cz + d / 2 + 0.2;
    const { cw, ch, tubeX, top, bottom } = GAUGE;
    const yOf = (temp) => bottom - (temp / HEAT.max) * (bottom - top);

    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d');
    g.fillStyle = '#2a211b'; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 5; g.strokeRect(3, 3, cw - 6, ch - 6);
    g.fillStyle = '#0d0907'; g.fillRect(tubeX - 11, top - 8, 22, bottom - top + 16);   // empty tube

    // Material target marks (smelter: melting band; forge: workable range).
    g.font = 'bold 15px sans-serif'; g.textBaseline = 'middle';
    for (const m of Object.values(MATERIALS)) {
      const [lo, hi] = this.kind === 'smelter' ? [m.melt, m.melt + HEAT.sweetTol] : m.forge;
      g.fillStyle = m.gauge;
      g.globalAlpha = 0.35; g.fillRect(tubeX - 30, yOf(hi), 60, yOf(lo) - yOf(hi)); g.globalAlpha = 1;
      g.fillRect(tubeX - 30, yOf(lo) - 1.5, 60, 3);
      g.textAlign = 'left'; g.fillText(m.short, 8, yOf(lo));
    }
    g.fillStyle = '#e8dcc0'; g.font = '12px sans-serif'; g.textAlign = 'right';
    for (let t = 0; t <= HEAT.max; t += 400) { g.fillRect(tubeX + 14, yOf(t) - 1, 8, 2); g.fillText(String(t), cw - 28, yOf(t)); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;

    const plate = new THREE.Mesh(new THREE.PlaneGeometry(GAUGE.w, GAUGE.h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    plate.position.set(px, py, pz);
    this.engine.scene.add(plate);

    // The mercury: a bar that grows with temperature.
    const tubeW = (22 / cw) * GAUGE.w * 0.6;
    this.fillMat = new THREE.MeshBasicMaterial({ color: 0xff3a1a });
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(tubeW, 1, 0.03), this.fillMat);
    const tubeLocalX = (tubeX / cw - 0.5) * GAUGE.w;
    this._fillX = px + tubeLocalX; this._fillZ = pz + 0.012;
    this._fillBottomY = py + (0.5 - bottom / ch) * GAUGE.h;
    this._fillSpan = ((bottom - top) / ch) * GAUGE.h;
    this.fill.position.set(this._fillX, this._fillBottomY, this._fillZ);
    this.engine.scene.add(this.fill);

    // Numeric readout above the plate.
    this.readCanvas = document.createElement('canvas'); this.readCanvas.width = 256; this.readCanvas.height = 96;
    this.readTex = new THREE.CanvasTexture(this.readCanvas); this.readTex.colorSpace = THREE.SRGBColorSpace;
    const read = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), new THREE.MeshBasicMaterial({ map: this.readTex }));
    read.position.set(px, py + GAUGE.h / 2 + 0.25, pz + 0.005);
    this.engine.scene.add(read);
    this._drawReadout();
    this.interactMeshes.push(plate);

    // Brackets so the plate is visibly mounted to the housing wall.
    this._box([0.12, py + GAUGE.h / 2 + 0.5, 0.1], [px, (py + GAUGE.h / 2 + 0.5) / 2, pz - 0.15], this.wood, { solid: false });
    this._box([GAUGE.w + 0.1, 0.06, 0.14], [px, py - GAUGE.h / 2 - 0.03, pz - 0.03], this.iron, { solid: false, shadow: false });
  }

  /** Chute out of the open front of the smelter: bars slide down onto the shop floor. */
  _chute() {
    const { cx, cz, d } = this;
    const z = cz + d / 2 + 0.35;
    const steel = new THREE.MeshStandardMaterial({ map: assets.texture('./assets/textures/metal_steel.png'), metalness: 0.7, roughness: 0.45 });
    this._box([2.5, 0.1, 1.9], [cx, 0.3, z], steel, { tiltX: 0.3 });
    this.outputPoint = new THREE.Vector3(cx, 0.9, cz + d / 2 + 0.1);
  }

  // ---- behaviour -----------------------------------------------------------

  /** A hammer blow on the bellows. `power` ~0..1.3 from the strike speed. */
  pump(power) {
    const p = Math.max(HEAT.minHitPower, Math.min(1.3, power));
    this.temp = Math.min(HEAT.max, this.temp + HEAT.hitGain * p * this.mods.heatGain);
    this._squeeze = 1;
    this._flare = 1;
    this.engine.bus.emit(EVENTS.BELLOWS_PUMPED, { furnace: this, power: p });
  }

  update(dt) {
    // Cooling toward ambient.
    const over = this.temp - HEAT.ambient;
    if (over > 0) this.temp = Math.max(HEAT.ambient, this.temp - (HEAT.coolBase + HEAT.coolPerDeg * over) * this.mods.coolMult * dt);

    const f = (this.temp - HEAT.ambient) / (HEAT.max - HEAT.ambient);

    // Bellows animation.
    this._squeeze = Math.max(0, this._squeeze - dt * 3.5);
    this._flare = Math.max(0, this._flare - dt * 2.5);
    const s = Math.sin(this._squeeze * Math.PI * 0.5);
    this.top.position.y = this.topBaseY - 0.22 * s;
    this.fold.scale.y = 1 - 0.75 * s;
    this.fold.position.y = this.bottom.position.y + 0.04 + 0.15 * this.fold.scale.y;

    // Fire glow.
    this.light.intensity = f * 22 + this._flare * 10;
    const hot = Math.min(1, f * 1.5);
    this.coalMat.emissive.setRGB(hot, hot * (0.2 + 0.5 * f), hot * 0.05 * f);

    // Thermometer.
    const frac = Math.max(0.01, this.temp / HEAT.max);
    this.fill.scale.y = frac * this._fillSpan;
    this.fill.position.y = this._fillBottomY + (frac * this._fillSpan) / 2;
    this.fillMat.color.setHSL(0.02 + 0.12 * frac, 1, 0.35 + 0.3 * frac);

    this._readoutT -= dt;
    if (this._readoutT <= 0) { this._readoutT = 0.12; this._drawReadout(); }
  }

  _drawReadout() {
    const text = `${Math.round(this.temp)}|${this.status}`;
    if (text === this._lastReadout) return;
    this._lastReadout = text;
    const g = this.readCanvas.getContext('2d'), { width: w, height: h } = this.readCanvas;
    g.fillStyle = '#120d0a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = this.temp > 1000 ? '#ffb070' : '#ffd9a0';
    g.font = 'bold 44px monospace'; g.fillText(`${Math.round(this.temp)}°`, w / 2, 34);
    g.fillStyle = '#c9b48a'; g.font = '22px sans-serif'; g.fillText(this.status || (this.kind === 'smelter' ? 'SMELTER' : 'FORGE'), w / 2, 74);
    this.readTex.needsUpdate = true;
  }
}
