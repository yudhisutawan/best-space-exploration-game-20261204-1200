# Candidates — Make the best space exploration game

Six fully playable games on one shared engine (top-down survey: fly, scan, harvest,
discovery log, minimap, fuel/hull, 7 named worlds each). Every candidate was playtested
by autopilot to a win and by real keyboard/mouse input (Enter → fly → scan, M chart,
P pause), with 0 console errors, and its 4 screenshots inspected visually.

The engine is one codebase; each candidate is one scenario in `game/src/scenario.js`
plus one mechanic in `game/src/mechanic.js`. The shipped game defaults to the winner
(`?scenario=nomad`) and still carries all six worlds, selectable by `?scenario=`.

## Scores (judge criteria, in order, 1–5)

| Criterion | A. Aetheris | B. Nomad's Horizon | C. Lithos | D. Chronos Drift | E. Nebula Forge | F. Starfall Salvage |
|---|---|---|---|---|---|---|
| 1. Complete game shown (ship/rover, worlds, resource, log) | 5 | 5 | 4 | 5 | 5 | 5 |
| 2. Fun & depth (fuel/time as a decision, discoveries change the next move) | 4 | 5 | 4 | 5 | 4 | 4 |
| 3. Feel & polish (thrust/drift visible, scan answers, discovery lands) | 4 | 5 | 3 | 4 | 4 | 4 |
| 4. Look & originality (places in one frame, known silhouette, fits the fiction) | 3 | 5 | 3 | 5 | 4 | 4 |
| 5. Structure (files with one job each, named for what they do) | 5 | 5 | 5 | 5 | 5 | 5 |
| **Total** | **21** | **25** | **19** | **24** | **21** | **22** |

## Per candidate

**A. Aetheris: Deep-Space Hydro-Spectrometry (Hermes #1).** Spectrometer tuning minigame:
scan a world, press SPACE when the needle crosses the green band; PERFECT doubles the
yield. Cyan-on-navy, cleanest "scan that answers" of the six (the dial + PERFECT log
lines). Autopilot win 26 s. Weakness: the most generic space-game palette of the six;
at contact-sheet size it reads as "another cyan spaceship game".

**B. Nomad's Horizon: Solar Sail Odyssey (Hermes #5) — WINNER.** No engine: point the
ship INTO the glowing wind ribbons to fly fast, W puffs the ion drive for the legs the
wind will not give. Gold sail on violet, wind ribbons crossing every frame, a WIND
gauge that answers the player's heading. Autopilot win 49 s. The cover (First Light,
the white star, sail up, ribbons, WIND 62%) is the most readable frame at small size
and the most original mechanic: no other candidate moves like it.

**C. Lithos: Subterranean Rover Recon (Hermes #3).** Rover + drill heat: hold CLICK on
a vent to drill, release to cool, overheat seizes the drill. Rust/teal, the only
surface world. Autopilot win 71 s. Weakness: surveys pay no cores (the drill is the
only income), so the play/action frames show "0 / 5 cores" — the resource figure,
criterion 1's proof, reads empty until late. The rover is also the smallest silhouette.

**D. Chronos Drift: Relativistic Surveyor (Hermes #2).** Time as fuel: a universe clock
counts down to the horizon closing (7:00), chrono-jumps (SPACE) skip 520 px for 10
energy, time runs slow near the Maw. Autopilot win 18 s. The black hole with its
violet accretion ring is the most dramatic single object. Weakness: mostly black at
contact-sheet size, and the clock is a number, not a picture — the mechanic is less
visible in screenshots than Nomad's ribbons.

**E. Nebula Forge: Deep Space Prospector (Hermes #6).** Laser mining: aim with the
mouse, hold CLICK to cut asteroids, ore chunks fly to the hold, the refinery turns
them into credits over time. Autopilot win 66 s. Solid all-rounder; the laser beam
photographs well when the rock is in frame. Weakness: green/teal palette sits close
to Aetheris, and the mechanic's payoff (refinery) is a number ticking up.

**F. Starfall Salvage (own concept).** Tether & reel: CLICK a derelict to fire the
tether, hold to reel it in — heavy wrecks pull YOU toward them. Autopilot win 37 s.
The play frame is excellent (golden wreck, tug, log full of SALVAGED lines). Weakness:
the tug is small, and the action frame catches the wreck half off-screen; the
mechanic photographs worse than Nomad's sail.

## Pairwise reasoning (why Nomad beats each)

- **Nomad vs Chronos (25 vs 24):** the first differing criterion is 3 (feel/polish):
  Nomad's wind ribbons + sail + WIND gauge are visible in every frame; Chronos's time
  pressure is a clock number. Nomad's cover also survives shrinking better (gold on
  violet vs mostly black).
- **Nomad vs Aetheris (25 vs 21):** first difference is criterion 4 (look/originality):
  Aetheris's cyan-on-navy is the field's default look; Nomad's gold sail is a
  silhouette the judge will not confuse with another entry.
- **Nomad vs Salvage (25 vs 22):** criterion 3 again — the sail is always on screen;
  the tether is a line that is often off-frame.
- **Nomad vs Forge (25 vs 21) and vs Lithos (25 vs 19):** look + the resource figure:
  Nomad shows a nonzero resource in every frame; Lithos shows 0 until the drill pays.

## Verdict

**Ship B, Nomad's Horizon.** The shipped entry defaults to `?scenario=nomad`; the
other five worlds remain in the game, selectable by `?scenario=`, as bonus content.

## Playtest evidence (autopilot, seed 7)

- Aetheris: win 26 s, 6 worlds, 1089u deuterium, hull 100%.
- Nomad: win 49 s, 7 worlds, 660u solar charge, hull 96%.
- Lithos: win 71 s, 7 worlds, 5 cores, hull 100%.
- Chronos: win 18 s, 6 worlds, 3 logs, hull 100%.
- Forge: win 66 s, 7 worlds, 600u duranium, hull 100%.
- Salvage: win 37 s, 6 worlds, 12 parts, hull 100%.
- Interactive (keyboard/mouse, Chromium headless): Enter → launch, W+D 2.5 s → ship
  (320,1180) → (617,114) at 300 px/s, fuel 94%, 0 errors. M → full chart, P → pause.
  Screenshots are in `candidates/<id>/shots/` (PNG masters).
