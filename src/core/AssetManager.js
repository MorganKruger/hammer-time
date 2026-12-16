import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

/**
 * Loads and caches textures, .obj models, and the equipment catalog.
 */
class AssetManager {
  constructor() {
    this._texLoader = new THREE.TextureLoader();
    this._objLoader = new OBJLoader();
    this._textures = new Map();
    this._models = new Map();
    this._catalog = null;
    this._catalogPromise = null;
  }

  /** Load (and cache) a texture. Optionally set tiling repeat [rx, ry]. */
  texture(path, repeat = null) {
    const key = repeat ? `${path}|${repeat[0]}x${repeat[1]}` : path;
    if (this._textures.has(key)) return this._textures.get(key);

    const tex = this._texLoader.load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat[0], repeat[1]);
    }
    this._textures.set(key, tex);
    return tex;
  }

  /** Load the 12-item Jacksmith-style equipment catalog. */
  async loadEquipmentCatalog() {
    if (this._catalog) return this._catalog;
    if (!this._catalogPromise) {
      this._catalogPromise = fetch('./assets/equipment/catalog.json')
        .then((r) => r.json())
        .then((list) => {
          this._catalog = list;
          return list;
        });
    }
    return this._catalogPromise;
  }

  /** Load (and cache) an .obj model, returning a fresh clone for each caller. */
  async loadOBJ(path) {
    if (!this._models.has(path)) {
      const promise = new Promise((resolve, reject) => {
        this._objLoader.load(path, resolve, undefined, reject);
      });
      this._models.set(path, promise);
    }
    const proto = await this._models.get(path);
    return proto.clone(true);
  }
}

export const assets = new AssetManager();
