// The screenshot scenes behind ?shot=start|play|action|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot that
// flies to the nearest uncharted world, scans it, works it, and moves on — so the frame is
// what a short game really looks like, and the same seed always gives the same frame.

import { STEP } from './config.js';
import { SCAN, HARVEST } from './config.js';
import { EVENT_WIN, EVENT_OVER, nearestSite } from './world.js';
import { windAt } from './mechanic.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 45;
const ACTION_LIMIT_SECONDS = 120;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/** A synthetic input the autopilot drives: the world cannot tell it from a keyboard. */
function pilotInput() {
  return {
    axesValue: { x: 0, y: 0 },
    thrust: false,
    actions: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 },
    axes() {
      return this.axesValue;
    },
    thrusting() {
      return this.thrust;
    },
    action(name) {
      return this.actions.has(name);
    },
    endFrame() {
      this.actions.clear();
      this.mouse.clicked = false;
    },
  };
}

/** Steer toward a point: desired velocity, braked as the target nears. */
function steer(state, input, tx, ty) {
  // The sail ship does not steer like the rest: it turns its hull and puffs.
  if (state.scenario.mechanic === 'sails') {
    sailSteer(state, input, tx, ty);
    return;
  }
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.min(280, dist * 0.6);
  let dvx = (dx / (dist || 1)) * want - ship.vx;
  let dvy = (dy / (dist || 1)) * want - ship.vy;
  // Shy away from rocks dead ahead: a nudge now beats a hull bill later.
  for (const rock of state.asteroids) {
    if (!rock.active) continue;
    const rx = rock.x - ship.x;
    const ry = rock.y - ship.y;
    const rd = Math.hypot(rx, ry);
    if (rd < 150 && rd > 1) {
      const push = (150 - rd) * 2.2;
      dvx -= (rx / rd) * push;
      dvy -= (ry / rd) * push;
    }
  }
  const len = Math.hypot(dvx, dvy);
  if (len < 12) {
    input.axesValue = { x: 0, y: 0 };
    input.thrust = false;
    return;
  }
  input.axesValue = { x: dvx / len, y: dvy / len };
  input.thrust = true;
}

/** The sails world: turn the hull toward the target (A / D), puff when roughly facing it. */
function sailSteer(state, input, tx, ty) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  input.axesValue = { x: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0, y: 0 };
  input.thrust = dist > 120 && Math.abs(diff) < 1.2;
}

function autopilot(state, input) {
  const ship = state.ship;
  const sc = state.scenario;
  input.mouse.down = false;

  // A scan in progress: hold station, and lock the spectrometer when the needle is on the band.
  if (state.scan) {
    if (sc.mechanic === 'spectrometer') {
      const s = state.scan;
      if (s.locked === null && Math.abs(s.needle - s.band) < 0.07) input.actions.add('confirm');
    }
    steer(state, input, state.scan.site.x, state.scan.site.y);
    return;
  }
  // A harvest in progress: hold station.
  if (state.harvest) {
    steer(state, input, state.harvest.site.x, state.harvest.site.y);
    return;
  }
  // Drill world: hold the drill on a surveyed vent until the core comes up, in bursts —
  // hold while cool, release to shed heat before the drill seizes.
  if (sc.mechanic === 'drill' && state.drillTarget) {
    const site = state.drillTarget;
    if (site.resourceLeft <= 0) {
      state.drillTarget = null;
    } else {
      input.mouse.down = !ship.overheated && ship.heat < 75;
      input.mouse.worldX = site.x;
      input.mouse.worldY = site.y;
      steer(state, input, site.x, site.y);
      return;
    }
  }
  // Laser world: cut the nearest rock until it is gone, then move on.
  if (sc.mechanic === 'laser' && state.laserRock) {
    const rock = state.laserRock;
    if (rock.active) {
      input.mouse.down = true;
      input.mouse.worldX = rock.x;
      input.mouse.worldY = rock.y;
      steer(state, input, rock.x, rock.y);
      return;
    }
    state.laserRock = null;
  }
  // Tether world: reel the hooked wreck in until it is salvaged.
  if (sc.mechanic === 'tether' && state.tether) {
    const site = state.tether.site;
    input.mouse.down = true;
    input.mouse.worldX = site.x;
    input.mouse.worldY = site.y;
    steer(state, input, site.x, site.y);
    return;
  }

  // Pick the next job: the nearest uncharted world, or a rock / wreck to work.
  let target = null;
  for (const site of state.sites) {
    if (site.surveyed) continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    if (!target || d < target.d) target = { site, d };
  }
  if (target) {
    const site = target.site;
    const edge = Math.hypot(site.x - ship.x, site.y - ship.y) - site.r;
    if (sc.mechanic === 'tether' && edge < 520 && !site.surveyed) {
      input.mouse.clicked = true;
      input.mouse.worldX = site.x;
      input.mouse.worldY = site.y;
      steer(state, input, site.x, site.y);
      return;
    }
    if (edge < SCAN.range - 20) {
      input.actions.add('scan');
      steer(state, input, site.x, site.y);
      return;
    }
    // Chrono world: jump the long gaps instead of burning the clock on them.
    if (sc.mechanic === 'chrono' && target.d > 520 && state.jumpCooldown <= 0 && ship.fuel >= 10) {
      input.actions.add('confirm');
      input.mouse.worldX = site.x;
      input.mouse.worldY = site.y;
    }
    if (sc.mechanic === 'sails') sailSteer(state, input, site.x, site.y);
    else steer(state, input, site.x, site.y);
    return;
  }

  // Everything charted: work what is left — drill a vent, cut a rock, reel a wreck, harvest.
  if (sc.mechanic === 'drill') {
    const site = state.sites.find((s) => s.surveyed && s.resourceLeft > 0);
    if (site) {
      state.drillTarget = site;
      steer(state, input, site.x, site.y);
      return;
    }
  }
  if (sc.mechanic === 'laser') {
    let rock = null;
    for (const r of state.asteroids) {
      if (!r.active) continue;
      const d = Math.hypot(r.x - ship.x, r.y - ship.y);
      if (!rock || d < rock.d) rock = { ...r, d };
    }
    if (rock) {
      state.laserRock = state.asteroids.find((r) => r.x === rock.x && r.y === rock.y);
      steer(state, input, rock.x, rock.y);
      return;
    }
  }
  if (sc.mechanic === 'tether') {
    const site = state.sites.find((s) => !s.harvested && s.resourceLeft > 0);
    if (site) {
      const edge = Math.hypot(site.x - ship.x, site.y - ship.y) - site.r;
      if (edge < 520) {
        input.mouse.clicked = true;
        input.mouse.worldX = site.x;
        input.mouse.worldY = site.y;
      }
      steer(state, input, site.x, site.y);
      return;
    }
  }
  const site = nearestSite(state, ship.x, ship.y, HARVEST.range + 400);
  if (site && site.surveyed && site.resourceLeft > 0) {
    const edge = Math.hypot(site.x - ship.x, site.y - ship.y) - site.r;
    if (edge < HARVEST.range - 20) {
      input.actions.add('harvest');
      steer(state, input, site.x, site.y);
      return;
    }
    steer(state, input, site.x, site.y);
    return;
  }
  // Nothing left to do: drift toward the chart's centre and wait for the end.
  steer(state, input, 1600, 1200);
}

/** Step the world with the autopilot until `until(state)` is true or the step cap is hit. */
function runUntil(world, seconds, until) {
  const input = pilotInput();
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    autopilot(world.state, input);
    world.step(SAMPLE, input);
    input.endFrame();
    if (world.state.won || world.state.over) break;
    if (until && until(world.state)) break;
  }
}

/**
 * Set `world` to the named scene (start, play, action or end; any other name is start) and
 * return the screen to draw over it and the best survey count to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'start') {
    runUntil(world, START_SECONDS, null);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'action') {
    const mech = world.state.scenario.mechanic;
    const until = (s) => {
      if (mech === 'spectrometer') return Boolean(s.scan);
      if (mech === 'drill') return s.ship.heat > 25 && Boolean(s.drillTarget);
      if (mech === 'laser') return Boolean(s.laserTarget);
      if (mech === 'tether') return Boolean(s.tether) && Math.hypot(s.tether.site.x - s.ship.x, s.tether.site.y - s.ship.y) < 420;
      if (mech === 'chrono') return s.jumpCooldown > 2.4 && s.surveyed >= 1;
      return s.surveyed >= 1;
    };
    runUntil(world, ACTION_LIMIT_SECONDS, until);
    return { screen: SCREEN_PLAY, best: world.state.surveyed };
  }
  if (name === 'end') {
    runUntil(world, END_LIMIT_SECONDS, null);
    const over = world.state.over;
    const won = world.state.won;
    return { screen: won ? SCREEN_WIN : over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.surveyed };
  }
  // The play scene stops mid-mission, three worlds charted: a busy frame, not a finished one.
  runUntil(world, PLAY_SECONDS, (s) => s.surveyed >= 3);
  return { screen: SCREEN_PLAY, best: world.state.surveyed };
}
