# The Last Day of AIs

A turn-based grand strategy game on a living globe, about the decades in which people decide what to do with thinking machines — and the machines begin to decide for themselves. The world begins in growth, divides over ideology and over AI, slides into cheap drone and nuclear war, and then meets a third pole: states that are no longer governed by people.

The full description of the work is in [design/ESSENCE.md](design/ESSENCE.md); the rules are in [design/GAME_SYSTEMS.md](design/GAME_SYSTEMS.md).

Run it with `node server.mjs` and open http://127.0.0.1:8787.

---

## The globe underneath (original notes)


A Three.js visualization of Earth using actual GeoJSON country boundary data to render country shapes on a 3D globe.

## Features

- ✅ **Real country shapes** from GeoJSON data (not procedural textures)
- ✅ **3D polygon extrusion** - countries are rendered as 3D shapes on the globe surface
- ✅ **Interactive hover** - highlight countries on mouse hover
- ✅ **Click to focus** - click a country to rotate and zoom to it
- ✅ **Atmospheric glow** around the Earth
- ✅ **Starfield background**
- ✅ **Auto-rotation** with manual override
- ✅ **Smooth camera animations**

## Data Source

Country boundaries from [geo-countries](https://github.com/datasets/geo-countries) dataset (GeoJSON format).

## How It Works

This project uses `three-globe` library which:
1. Loads GeoJSON polygon data for each country
2. Projects the lat/lon coordinates onto a sphere
3. Creates 3D mesh geometries for each country
4. Renders them as extruded polygons on the globe surface

## Running Locally

```bash
./serve.sh
```

Then open http://localhost:8000/earth-3d/

## Controls

- **Drag** - Rotate the Earth
- **Scroll** - Zoom in/out
- **Hover** - Highlight country and show name
- **Click** - Focus camera on country

## File Structure

```
earth-3d/
├── index.html      # Main HTML file
├── main.js         # Three.js application
├── serve.sh        # Local server script
└── README.md       # This file
```

## Dependencies

- Three.js (via CDN)
- three-globe (via CDN)
- GeoJSON data from `../data/world-countries.json`

## Inspired By

Sebastian Lague's coding adventures style - clean, educational visualization.

## Running the game with saved games

```
node server.mjs
```

Then open http://127.0.0.1:8787. The server serves the game and gives every player an account (a name and a
password) with an autosave and three save slots, kept under `saves/` (not in git). To let other machines
connect: `HOST=0.0.0.0 PORT=8787 node server.mjs` — put it behind HTTPS before exposing it to the internet,
because passwords travel in the request.

Opened from a plain file server (for example VS Code Live Server) the game still saves, but only into that browser.
