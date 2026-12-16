import { Engine } from './core/Engine.js';
import { Hammer } from './entities/Hammer.js';
import { buildShopLayout } from './entities/ShopLayout.js';
import { buildCity } from './world/City.js';
import { FirstPersonController } from './systems/FirstPersonController.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { StaminaSystem } from './systems/StaminaSystem.js';
import { InteractionController } from './systems/InteractionController.js';
import { StationManager } from './systems/StationManager.js';
import { CustomerManager } from './systems/CustomerManager.js';
import { CrowdSystem } from './systems/CrowdSystem.js';
import { ObjectRegistry } from './systems/ObjectRegistry.js';
import { DeliverySystem } from './systems/DeliverySystem.js';
import { EscapedObjectSystem } from './systems/EscapedObjectSystem.js';
import { QualitySystem } from './systems/QualitySystem.js';
import { DayManager } from './systems/DayManager.js';
import { HUD } from './ui/HUD.js';
import { UpgradeSystem } from './systems/UpgradeSystem.js';
import { SmithingSystem } from './systems/SmithingSystem.js';
import { AnvilSystem } from './systems/AnvilSystem.js';
import { Furnace } from './entities/Furnace.js';
import { buildBulletinBoard } from './entities/BulletinBoard.js';
import { CounterSystem } from './systems/CounterSystem.js';
import { buildTemplateWall, TemplateSelection, Demand } from './entities/TemplateWall.js';
import { assets } from './core/AssetManager.js';
import { STATIONS } from './config/stations.js';
import { DAYS } from './config/orders.js';
import { HAMMERS } from './config/hammers.js';

// Composition root: the only file that knows about every module.

const engine = new Engine(document.getElementById('game'));
buildCity(engine);
buildShopLayout(engine);

const player = new FirstPersonController(engine);
const audio = new AudioSystem(engine.bus, player);
const stamina = new StaminaSystem(engine.bus);
const hammer = new Hammer(engine.physics, engine.scene, engine.bus, HAMMERS.basic, engine.camera);
const stations = new StationManager(engine, STATIONS);
const registry = new ObjectRegistry(engine, stations);
const delivery = new DeliverySystem(engine, registry);
const quality = new QualitySystem();
const days = new DayManager({ bus: engine.bus, days: DAYS, quality });
const interaction = new InteractionController({ engine, hammer, stamina, player });
const customers = new CustomerManager(engine, { days, interaction });
const crowd = new CrowdSystem(engine, { counterBusy: () => customers.busy });
const escaped = new EscapedObjectSystem(engine, registry, crowd);

// Upgrades, furnaces and the smelting chain.
const upgrades = new UpgradeSystem({ bus: engine.bus, days, stamina, hammer });
const smelter = new Furnace(engine, STATIONS.smelter, { kind: 'smelter', mods: upgrades.mods });
const smithing = new SmithingSystem({ engine, registry, smelter, quality });
for (const m of smelter.interactMeshes.slice(0, 3)) {   // the bellows parts
  interaction.register(m, { prompt: () => 'Swing the hammer at the bellows to build heat', onUse: () => {} });
}
const board = buildBulletinBoard(engine, { upgrades });
for (const m of board.meshes) interaction.register(m, { prompt: () => `Swing the hammer at a notice to buy it (${days.gold} gold)`, onUse: () => {} });

// Templates on the back wall: hammer one to choose what the anvil will make.
const selection = new TemplateSelection(engine.bus);
const catalog = await assets.loadEquipmentCatalog();
const demand = new Demand(engine.bus);
const templates = buildTemplateWall(engine, { catalog, selection, demand });
const counter = new CounterSystem({ engine, registry, days, demand, customers, crowd, catalog });
for (const m of templates.meshes) interaction.register(m, { prompt: () => 'Swing the hammer at a template to select it', onUse: () => {} });

new HUD(engine.bus, { onAdvance: () => days.advance() });
window.addEventListener('keydown', (e) => { if (e.code === 'KeyN') days.advance(); });

// Order matters: the camera must be placed before things that read it.
engine.addSystem(player);
engine.addSystem(audio);
engine.addSystem(interaction);
engine.addSystem(hammer);
engine.addSystem(stations);
engine.addSystem(customers);
engine.addSystem(crowd);
engine.addSystem(delivery);
engine.addSystem(escaped);
engine.addSystem(smelter);
engine.addSystem(smithing);
engine.addSystem(counter);
engine.addSystem(new AnvilSystem({ engine, registry, quality, selection }));
engine.addSystem(days);

// Starting stock: only the ore pile, thrown together in a different heap on every load.
// Dropped from random heights, then pre-simulated so the game starts with it already settled.
const [px, , pz] = STATIONS.pile.position;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const oreMaterials = ['iron', 'iron', 'copper', 'gold'];
for (let i = 0; i < 14; i++) {
  const s = rnd(0.8, 1.15);
  const ore = registry.spawn({
    kind: 'ore',
    position: [clamp(px + (Math.random() + Math.random() - 1) * 2.4, 5.4, 9.6), 0.6 + i * 0.45, clamp(pz + (Math.random() + Math.random() - 1) * 1.7, 3.1, 6.2)],
    size: [0.9 * s, 0.7 * rnd(0.85, 1.15), 0.9 * rnd(0.85, 1.15)],
    data: { material: oreMaterials[(Math.random() * oreMaterials.length) | 0] },
  });
  ore.body.quaternion.setFromEuler(rnd(-0.8, 0.8), rnd(0, 6.28), rnd(-0.8, 0.8));
}
for (let i = 0; i < 60 * 6; i++) engine.physics.update(1 / 60);

window.__game = { crowd, counter, demand, selection, templates, smelter, smithing, upgrades, customers, interaction, registry, delivery, engine, hammer, stamina, days, quality, player, hammers: HAMMERS };

days.start();
engine.start();
