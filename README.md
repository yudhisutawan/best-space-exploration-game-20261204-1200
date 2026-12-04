[![competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/yudhisutawan/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/yudhisutawan/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# Nomad's Horizon — Solar Sail Odyssey

A complete, original space exploration game that plays offline in a desktop browser
from its own static files. No engine. Only light, wind and nerve.

You are the SSV Sunmoth, a solar-sail ship crossing the Auroral Archipelago. There is
no fuel to burn: point the ship **into** the glowing photon currents and the sail
drinks starlight; turn across the wind and you crawl. An ion puff (W) covers the legs
the wind will not give you. Survey 5 of the 7 named worlds — First Light, the Gilded
Reef, the Monolith of Dawn, Violet Anchorage, the Shallows, the Second Monolith, the
Outer Solitude — and gather 650u of Solar Charge before the archipelago lets you go.

## How to play

- **A / D** — turn the ship (the sail turns with it; heading into the wind is speed)
- **W** — ion puff forward · **S** — brake
- **E** — scan a nearby world · **F** — harvest a surveyed world · **Click** a world to scan it
- **M** — full star chart · **P** — pause · **Enter** — launch / fly again

The instrument panel always shows the mission, a WIND gauge (your alignment with the
stellar wind), hull integrity, the Solar Charge figure against its target, a minimap
chart, and the discovery log of everything found.

## What is in the game

Six worlds share one engine (`game/src/`): **Nomad's Horizon** (solar sailing, the
default), Aetheris (spectrometer tuning), Lithos (rover drilling), Chronos Drift
(time as fuel), Nebula Forge (laser mining) and Starfall Salvage (tether & reel) —
pick another with `?scenario=aetheris|lithos|chronos|forge|salvage`. Each world has
7 named survey sites, drifting anomalies, asteroid fields, and its own objective.
`?seed=N` fixes a chart; `?shot=start|play|action|end` stages a screenshot scene.

Files, one job each: `config.js` (tuning), `random.js` (seeded chart),
`scenario.js` (the six worlds), `world.js` (simulation), `mechanic.js` (one
differentiating mechanic per world), `input.js` (keyboard + mouse), `render.js`
(everything seen), `audio.js` (synthesised WebAudio sounds, no files), `shots.js`
(screenshot staging + autopilot), `main.js` (boot and the one loop).

## Run it

```
node serve.ts        # http://127.0.0.1:8080/
```

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to
`/output` and writes `/output/dossier.json` with the vendored make.fun library.

## Tournament

Six candidates were built and played head to head (see `CANDIDATES.md`). Nomad's
Horizon won: the gold sail on violet is the most readable frame at contact-sheet
size, the wind mechanic is visible in every screenshot, and it is the only candidate
whose movement no other entry will share.
