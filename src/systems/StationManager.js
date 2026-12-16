import * as THREE from 'three';
import { EVENTS } from '../config/constants.js';

/**
 * Draws station zones and reports which ShopObjects are inside each one.
 * Emits STATION_ENTER / STATION_EXIT; gameplay systems (smelting, forging)
 * subscribe to those instead of polling positions themselves.
 */
export class StationManager {
  constructor(engine, stations) {
    this.bus = engine.bus;
    this.stations = Object.values(stations).map((s) => ({ ...s, inside: new Set() }));
    this.objects = new Set();

    for (const s of this.stations) {
      const marker = new THREE.Mesh(
        new THREE.PlaneGeometry(s.size[0], s.size[1]),
        new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0.35 }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(s.position[0], 0.01, s.position[2]);
      engine.scene.add(marker);
    }
  }

  track(shopObject) { this.objects.add(shopObject); }

  untrack(shopObject) {
    this.objects.delete(shopObject);
    for (const s of this.stations) {
      if (s.inside.delete(shopObject)) this.bus.emit(EVENTS.STATION_EXIT, { station: s.id, object: shopObject });
    }
  }

  update() {
    for (const s of this.stations) {
      const [cx, , cz] = s.position;
      const [w, d] = s.size;
      for (const o of this.objects) {
        const p = o.body.position;
        const isIn = Math.abs(p.x - cx) <= w / 2 && Math.abs(p.z - cz) <= d / 2;
        const wasIn = s.inside.has(o);
        if (isIn && !wasIn) { s.inside.add(o); this.bus.emit(EVENTS.STATION_ENTER, { station: s.id, object: o }); }
        else if (!isIn && wasIn) { s.inside.delete(o); this.bus.emit(EVENTS.STATION_EXIT, { station: s.id, object: o }); }
      }
    }
  }
}
