# Hammer Time

A 3D blacksmithing game built with Three.js and cannon-es physics. Launch ore with your hammer, smelt, forge, and stamp equipment to fill customer orders.

## Quick play

Download [`play/hammer-time.html`](play/hammer-time.html) and open it in a browser. It's a single self-contained file (all game code and assets embedded); it only needs an internet connection to load Three.js and cannon-es from the jsDelivr CDN.

## Run from source

The source uses ES modules, so it has to be served over HTTP rather than opened as a file:

```sh
npx serve .
# or
python -m http.server
```

Then open http://localhost:3000 (or :8000 for Python).

## Controls

- **Mouse:** look · **WASD / arrows:** move
- **Left-click / Space:** swing hammer at crosshair
- **Right-click hold:** carry an object (wheel adjusts distance)
- **E:** talk to customer
- Hit the bellows to heat the smelter; hit upgrade notices to buy them

## Layout

- `src/` — game code (`core/`, `systems/`, `entities/`, `world/`, `ui/`, `config/`)
- `assets/` — models, textures, emblems, sound effects, equipment catalog
- `play/hammer-time.html` — bundled single-file build
