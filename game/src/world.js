// The simulation: one ship (or rover, or barge, or tug — the fiction changes, the physics
// does not), seven named survey sites, a field of asteroids, drifting anomalies, a discovery
// log, and the mission objectives. It advances in fixed 1/60 s steps and returns an event
// bitmask, so the screenshot stager can drive it forward without a browser.

import { FIELD, WORLD, SHIP, SCAN, HARVEST, CLOCK, STEP } from './config.js';
import { createRandom } from './random.js';
import { mechanic } from './mechanic.js';

export const EVENT_NONE = 0;
export const EVENT_SCAN = 1;
export const EVENT_HARVEST = 2;
export const EVENT_DISCOVER = 4;
export const EVENT_DAMAGE = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;

export function createWorld(seed, scenario) {
  const rng = createRandom(seed);
  const state = {};
  resetState(state, seed, scenario, rng);
  return {
    state,
    reset() {
      resetState(state, seed, scenario, createRandom(seed));
    },
    step(dt, input) {
      return stepWorld(state, dt, input);
    },
  };
}

function resetState(state, seed, scenario, rng) {
  state.scenario = scenario;
  state.seed = seed;
  state.time = 0;
  state.universeTime = 0;
  state.over = false;
  state.won = false;
  state.overReason = '';
  state.resource = 0;
  state.ore = 0;
  state.surveyed = 0;
  state.log = [];
  state.scan = null;
  state.harvest = null;
  state.flash = 0;
  state.invuln = 0;
  state.toast = '';
  state.toastTime = 0;

  state.ship = {
    x: 320, y: 1180, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: SHIP.fuelMax, hull: SHIP.hullMax, sailAngle: 0, heat: 0, overheated: false,
  };
  state.tether = null;
  state.jumpCooldown = 0;
  state.chunks = [];
  state.particles = [];

  state.sites = scenario.sites.map((s, i) => ({
    ...s,
    index: i,
    surveyed: false,
    harvested: false,
    resourceLeft: s.resource,
    pulse: rng.next() * Math.PI * 2,
    x: s.x + rng.range(-40, 40),
    y: s.y + rng.range(-40, 40),
  }));

  state.asteroids = [];
  const rockCount = scenario.mechanic === 'laser' ? 16 : 10;
  for (let i = 0; i < rockCount; i += 1) {
    // Rocks keep clear of the worlds and the launch point: the ship parks beside a world to
    // scan it, and a rock in the parking spot would bill the hull for standing still.
    let x = 0;
    let y = 0;
    let clear = false;
    for (let tries = 0; tries < 40 && !clear; tries += 1) {
      x = rng.range(200, WORLD.width - 200);
      y = rng.range(200, WORLD.height - 200);
      clear = Math.hypot(x - 320, y - 1180) > 380;
      for (const site of state.sites) {
        if (Math.hypot(x - site.x, y - site.y) < site.r + 260) clear = false;
      }
    }
    state.asteroids.push({
      x, y,
      r: rng.range(14, 34),
      ore: rng.int(30, 90),
      rot: rng.next() * Math.PI * 2,
      spin: rng.range(-0.4, 0.4),
      active: true,
    });
  }

  state.anomalies = scenario.anomalies.map((name, i) => ({
    name,
    x: rng.range(300, WORLD.width - 300),
    y: rng.range(300, WORLD.height - 300),
    found: false,
    index: i,
  }));

  state.stars = [];
  for (let i = 0; i < 260; i += 1) {
    state.stars.push({ x: rng.next() * WORLD.width, y: rng.next() * WORLD.height, r: rng.range(0.6, 2.2), tw: rng.next() * Math.PI * 2 });
  }
  // Wind ribbons for the solar-sail world: slow sinusoidal currents across the chart.
  state.currents = [];
  for (let i = 0; i < 7; i += 1) {
    state.currents.push({ y: 300 + i * 300, amp: rng.range(60, 140), speed: rng.range(0.2, 0.6), phase: rng.next() * Math.PI * 2 });
  }

  addLog(state, `Survey launched — ${scenario.shipName} entering ${scenario.worldName}.`, 'info');
  scenario.intro.forEach((line) => addLog(state, line, 'info'));
}

export function addLog(state, text, kind = 'info') {
  state.log.push({ t: state.time, text, kind });
  if (state.log.length > 40) state.log.shift();
}

export function nearestSite(state, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const site of state.sites) {
    const d = Math.hypot(site.x - x, site.y - y) - site.r;
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

/** Clicking a world on the chart starts a scan of it, when the ship is in range. */
export function clickScan(state, wx, wy) {
  const site = nearestSite(state, wx, wy, 90);
  if (!site || site.surveyed || state.scan) return false;
  const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y) - site.r;
  if (d > SCAN.range) {
    state.toast = `${site.name} is out of scan range. Fly closer.`;
    state.toastTime = 2;
    return false;
  }
  state.scan = mechanic.scanStart(state, site);
  state.toast = `Scanning ${site.name}…`;
  state.toastTime = 2;
  return true;
}

export function nearestAsteroid(state, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const rock of state.asteroids) {
    if (!rock.active) continue;
    const d = Math.hypot(rock.x - x, rock.y - y) - rock.r;
    if (d < bestD) {
      bestD = d;
      best = rock;
    }
  }
  return best;
}

function stepWorld(state, dt, input) {
  if (state.over || state.won) return EVENT_NONE;
  const sc = state.scenario;
  const ship = state.ship;
  let events = EVENT_NONE;
  state.time += dt;
  state.flash = Math.max(0, state.flash - dt);
  state.invuln = Math.max(0, state.invuln - dt);
  state.toastTime = Math.max(0, state.toastTime - dt);
  state.jumpCooldown = Math.max(0, state.jumpCooldown - dt);

  // Chrono mechanic: the universe clock runs faster near the Maw, and it is the deadline.
  if (sc.mechanic === 'chrono') {
    const maw = state.sites[0];
    const d = Math.hypot(maw.x - ship.x, maw.y - ship.y);
    const dilation = 1 + 3 * Math.max(0, 1 - d / 900);
    state.universeTime += dt * dilation;
    if (state.universeTime >= CLOCK.limitSeconds) {
      state.over = true;
      state.overReason = 'The horizon closed. The Maw keeps what it takes.';
      addLog(state, 'EVENT HORIZON REACHED — survey incomplete.', 'danger');
      return EVENT_OVER;
    }
  } else {
    state.universeTime += dt;
  }

  const axes = input.axes();
  const thrusting = input.thrusting();
  const accel = mechanic.thrustAccel(state, input, axes, thrusting, dt);
  ship.vx += accel.x * dt;
  ship.vy += accel.y * dt;
  // Drag and speed cap: drift you can see, not drift you cannot stop.
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The hull points where it is going — except the sail ship, whose heading the sailor sets.
  if (speed > 40 && sc.mechanic !== 'sails') ship.angle = Math.atan2(ship.vy, ship.vx);
  // Soft world edge: the chart ends, the void does not.
  if (ship.x < 60) { ship.x = 60; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 60) { ship.x = WORLD.width - 60; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 60) { ship.y = 60; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 60) { ship.y = WORLD.height - 60; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Fuel: thrust burns it; the sail world drinks light instead. A surveyed world refuels
  // the ship while you linger near it — the route home is always through what you charted.
  if (thrusting && sc.mechanic !== 'sails') {
    ship.fuel = Math.max(0, ship.fuel - SHIP.burnPerSecond * dt);
    if (ship.fuel <= 0 && !state.warnedFuel) {
      state.warnedFuel = true;
      addLog(state, 'FUEL EMPTY — drifting on momentum. Reach a site to refuel.', 'danger');
    }
  }
  const refuelSite = state.sites.find((s) => s.surveyed && Math.hypot(s.x - ship.x, s.y - ship.y) - s.r < HARVEST.range);
  if (refuelSite && ship.fuel < SHIP.fuelMax && sc.mechanic !== 'sails') {
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + 14 * dt);
  }
  if (sc.mechanic === 'sails') ship.fuel = SHIP.fuelMax;

  // Collisions: sites push the ship out gently; asteroids hurt.
  for (const site of state.sites) {
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    const min = site.r + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = (ship.x - site.x) / d;
      const ny = (ship.y - site.y) / d;
      ship.x = site.x + nx * min;
      ship.y = site.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= into * nx * 1.4;
        ship.vy -= into * ny * 1.4;
      }
    }
  }
  for (const rock of state.asteroids) {
    if (!rock.active) continue;
    rock.rot += rock.spin * dt;
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < rock.r + SHIP.radius && d > 0.01) {
      const nx = (ship.x - rock.x) / d;
      const ny = (ship.y - rock.y) / d;
      ship.x = rock.x + nx * (rock.r + SHIP.radius);
      ship.y = rock.y + ny * (rock.r + SHIP.radius);
      ship.vx = nx * 120;
      ship.vy = ny * 120;
      // One strike, then a breather: the same rock cannot bill the hull twice a second.
      if (state.invuln <= 0) {
        ship.hull = Math.max(0, ship.hull - 4);
        state.invuln = 1.5;
        state.flash = 0.35;
        state.flashColor = '#ff3c28';
        addLog(state, `Hull strike on an asteroid — integrity ${Math.round(ship.hull)}%.`, 'danger');
        events |= EVENT_DAMAGE;
      }
      if (ship.hull <= 0) {
        state.over = true;
        state.overReason = 'Hull failure. The chart keeps your last position.';
        return events | EVENT_OVER;
      }
    }
  }

  // Anomaly fly-bys: drifting close to one logs it, and it pays a little.
  for (const an of state.anomalies) {
    if (an.found) continue;
    if (Math.hypot(an.x - ship.x, an.y - ship.y) < 120) {
      an.found = true;
      addLog(state, `ANOMALY: ${an.name}. Logged to the chart.`, 'discover');
      events |= EVENT_DISCOVER;
    }
  }

  // Scan: E (or a click on a site) starts it; the mechanic may turn it into a minigame.
  if (input.action && input.action('scan')) {
    const site = nearestSite(state, ship.x, ship.y, SCAN.range);
    if (site && !state.scan) {
      if (site.surveyed) {
        state.toast = `${site.name} is already charted.`;
        state.toastTime = 2;
      } else {
        state.scan = mechanic.scanStart(state, site);
        state.toast = `Scanning ${site.name}…`;
        state.toastTime = 2;
      }
    } else if (!site) {
      state.toast = 'Nothing in scan range. Fly closer to a world.';
      state.toastTime = 2;
    }
  }
  if (state.scan) {
    const done = mechanic.scanTick(state, dt, input);
    if (done) {
      const site = state.scan.site;
      const quality = state.scan.quality ?? 1;
      site.surveyed = true;
      state.surveyed += 1;
      // A survey pays a share of the world's bounty — at least one unit where the world
      // pays for surveys at all (the drill world pays in cores, at the drill, not the scan).
      let yieldAmount = 0;
      if (sc.surveyPays !== false && site.resource > 0) {
        yieldAmount = Math.max(1, Math.round(site.resource * 0.45 * quality));
        yieldAmount = Math.min(yieldAmount, site.resourceLeft);
        state.resource += yieldAmount;
        site.resourceLeft -= yieldAmount;
      }
      addLog(state, `SURVEYED ${site.name} (${site.kind}) — ${site.flavor} [+${yieldAmount}${sc.resourceUnit} ${sc.resourceName}]`, 'discover');
      state.flash = 0.25;
      state.flashColor = sc.palette.accent;
      events |= EVENT_SCAN | EVENT_DISCOVER;
      state.scan = null;
    }
  }

  // Harvest / dock: F near a surveyed site, or the mechanic's own verb (drill, laser, tether).
  if (input.action && input.action('harvest')) {
    const site = nearestSite(state, ship.x, ship.y, HARVEST.range);
    if (site && !state.harvest && site.surveyed && site.resourceLeft > 0 && sc.mechanic !== 'drill' && sc.mechanic !== 'tether') {
      state.harvest = { site, progress: 0 };
      state.toast = `Harvesting ${site.name}…`;
      state.toastTime = 2;
    } else if (site && !site.surveyed) {
      state.toast = `Scan ${site.name} before harvesting it.`;
      state.toastTime = 2;
    }
  }
  if (state.harvest) {
    const h = state.harvest;
    h.progress += dt / HARVEST.seconds;
    if (h.progress >= 1) {
      const take = Math.min(h.site.resourceLeft, Math.ceil(h.site.resource * 0.5));
      h.site.resourceLeft -= take;
      state.resource += take;
      if (h.site.resourceLeft <= 0) h.site.harvested = true;
      addLog(state, `HARVESTED ${take}${sc.resourceUnit} ${sc.resourceName} from ${h.site.name}.`, 'harvest');
      events |= EVENT_HARVEST;
      state.harvest = null;
    }
  }

  // Mechanic's own per-frame work: drill heat, laser cutting, tether reeling, refinery, jumps.
  events |= mechanic.extraStep(state, input, dt);

  // Ore chunks drift home to the hold.
  for (let i = state.chunks.length - 1; i >= 0; i -= 1) {
    const c = state.chunks[i];
    const d = Math.hypot(ship.x - c.x, ship.y - c.y);
    if (d < 240) {
      c.vx += ((ship.x - c.x) / (d || 1)) * 500 * dt;
      c.vy += ((ship.y - c.y) / (d || 1)) * 500 * dt;
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vx *= 0.98;
    c.vy *= 0.98;
    if (d < 30) {
      state.ore += c.value;
      state.chunks.splice(i, 1);
    }
  }
  // Refinery: raw ore becomes the counted resource over time.
  if (sc.mechanic === 'laser' && state.ore > 0) {
    const refined = Math.min(state.ore, 9 * dt);
    state.ore -= refined;
    state.resource += refined;
  }

  // Particles fade.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  // Win: the objective is met. The chrono world also wants the Exit Corridor surveyed.
  const objectiveMet = state.surveyed >= sc.surveysNeeded && state.resource >= sc.resourceTarget;
  if (objectiveMet && !state.won) {
    if (sc.mechanic === 'chrono') {
      const exit = state.sites.find((s) => s.kind === 'Safe Corridor');
      if (exit && exit.surveyed) {
        state.won = true;
        addLog(state, 'EXIT CORRIDOR CHARTED — jumping clear of the Maw. Mission complete.', 'discover');
        events |= EVENT_WIN;
      } else {
        state.toast = 'Objective met — survey the Exit Corridor to escape!';
        state.toastTime = 3;
      }
    } else {
      state.won = true;
      addLog(state, `MISSION COMPLETE — ${state.surveyed} worlds charted, ${Math.round(state.resource)}${sc.resourceUnit} ${sc.resourceName} aboard.`, 'discover');
      events |= EVENT_WIN;
    }
  }

  // Stranded: no fuel and barely moving, far from every site.
  if (ship.fuel <= 0 && speed < 12 && sc.mechanic !== 'sails' && !state.won) {
    const near = nearestSite(state, ship.x, ship.y, 400);
    if (!near) {
      state.over = true;
      state.overReason = 'Out of fuel, adrift between worlds. No rescue in range.';
      addLog(state, 'FUEL EXHAUSTED — adrift. The survey ends here.', 'danger');
      return events | EVENT_OVER;
    }
  }

  return events;
}

export function objectiveText(state) {
  const sc = state.scenario;
  return `Survey ${state.surveyed}/${sc.surveysNeeded} worlds · ${Math.round(state.resource)}/${sc.resourceTarget}${sc.resourceUnit} ${sc.resourceName}`;
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
