// The one mechanic that makes each world different. Every mechanic is a hook the world
// calls: how the ship moves, what a scan does, and what happens each frame besides flying.
// The fiction changes; the hooks stay the same shape, so each world stays one mechanic deep
// and the tournament compares mechanics, not code size.

import { SHIP, SCAN, HARVEST } from './config.js';

function log(state, text, kind = 'info') {
  state.log.push({ t: state.time, text, kind });
  if (state.log.length > 40) state.log.shift();
}

/** The stellar wind at a point: slow sinusoidal currents, stronger near the sun's side. */
export function windAt(state, x, y) {
  const t = state.time;
  const angle = 0.5 * Math.sin(x * 0.0011 + t * 0.08) + 0.45 * Math.sin(y * 0.0016 - t * 0.06) - 0.25;
  const strength = 150 + 60 * Math.sin(x * 0.0007 + y * 0.0009 + t * 0.05);
  return { x: Math.cos(angle) * strength, y: Math.sin(angle) * strength, angle, strength };
}

function nearestSiteWithin(state, x, y, maxDist) {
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

export const mechanic = {
  /** Acceleration this frame from the keys held. Sails ride the wind; everything else burns fuel. */
  thrustAccel(state, input, axes, thrusting, dt) {
    const sc = state.scenario;
    const ship = state.ship;
    if (sc.mechanic === 'sails') {
      // A solar sail has no rudder in the usual sense: the ship IS the sail. A / D turn the
      // hull, and the wind pushes hardest when the bow points into it; W puffs the ion drive
      // for the legs the wind will not give you.
      if (axes.x !== 0) ship.angle += axes.x * 2.6 * dt;
      ship.sailAngle = ship.angle;
      const wind = windAt(state, ship.x, ship.y);
      const alignment = Math.max(0, Math.cos(wind.angle - ship.angle));
      const push = alignment * alignment * 1.15;
      let ax = wind.x * push * 0.8;
      let ay = wind.y * push * 0.8;
      if (thrusting) {
        ax += Math.cos(ship.angle) * 190;
        ay += Math.sin(ship.angle) * 190;
      }
      if (axes.y > 0) {
        // S brakes: a puff backwards, against the motion.
        ax -= Math.cos(ship.angle) * 120;
        ay -= Math.sin(ship.angle) * 120;
      }
      return { x: ax, y: ay };
    }
    if (ship.fuel <= 0) return { x: 0, y: 0 };
    const len = Math.hypot(axes.x, axes.y);
    if (len === 0) return { x: 0, y: 0 };
    const power = sc.mechanic === 'drill' ? SHIP.thrust * 0.62 : SHIP.thrust;
    return { x: (axes.x / len) * power, y: (axes.y / len) * power };
  },

  /** What a scan is: the spectrometer world turns it into a tuning minigame. */
  scanStart(state, site) {
    if (state.scenario.mechanic === 'spectrometer') {
      return {
        site,
        progress: 0,
        needle: Math.random() * 0.6,
        needleDir: 1,
        band: 0.25 + Math.random() * 0.5,
        locked: null,
        quality: 1,
      };
    }
    return { site, progress: 0, quality: 1 };
  },

  /** Advance a scan; returns true when it completes. Moving out of range cancels it. */
  scanTick(state, dt, input) {
    const scan = state.scan;
    const ship = state.ship;
    const d = Math.hypot(scan.site.x - ship.x, scan.site.y - ship.y) - scan.site.r;
    if (d > SCAN.range + 80) {
      log(state, `Scan of ${scan.site.name} lost — out of range.`, 'danger');
      state.scan = null;
      return false;
    }
    if (state.scenario.mechanic === 'spectrometer') {
      scan.needle += scan.needleDir * dt * 1.5;
      if (scan.needle > 1) { scan.needle = 1; scan.needleDir = -1; }
      if (scan.needle < 0) { scan.needle = 0; scan.needleDir = 1; }
      if (scan.locked === null && input.action && input.action('confirm')) {
        const err = Math.abs(scan.needle - scan.band);
        if (err < 0.09) {
          scan.locked = 'PERFECT';
          scan.quality = 2;
        } else if (err < 0.22) {
          scan.locked = 'GOOD';
          scan.quality = 1;
        } else {
          scan.locked = 'WEAK';
          scan.quality = 0.5;
        }
        log(state, `Spectrometer lock: ${scan.locked} — ${scan.site.name} reads ${scan.quality === 2 ? 'twice as rich' : scan.quality === 1 ? 'clear' : 'faint'}.`, 'info');
      }
    }
    scan.progress += dt / SCAN.seconds;
    return scan.progress >= 1;
  },

  /** Per-frame work for the active mechanic: drill heat, laser cutting, tether reeling, jumps. */
  extraStep(state, input, dt) {
    const sc = state.scenario;
    const ship = state.ship;
    let events = 0;

    if (sc.mechanic === 'drill') {
      const site = nearestSiteWithin(state, ship.x, ship.y, HARVEST.range);
      const drilling = Boolean(
        input.mouse && input.mouse.down && site && site.surveyed && site.resourceLeft > 0 && !ship.overheated,
      );
      if (drilling) {
        ship.heat = Math.min(100, ship.heat + 30 * dt);
        ship.fuel = Math.max(0, ship.fuel - 1.6 * dt);
        // Progress sticks to the vent, not the trigger: release to cool, resume where you left off.
        site.drill = (site.drill ?? 0) + dt / 3;
        if (Math.random() < dt * 12) {
          state.particles.push({
            x: ship.x + (Math.random() - 0.5) * 30, y: ship.y + (Math.random() - 0.5) * 30,
            vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120,
            life: 0.5, color: '#f59e0b', r: 2.5,
          });
        }
        if (ship.heat >= 100) {
          ship.overheated = true;
          ship.hull = Math.max(0, ship.hull - 3);
          state.flash = 0.3;
          state.flashColor = '#ff3c28';
          log(state, 'DRILL SEIZED — overheated! Hull rattled. Let it cool below 40%.', 'danger');
          events |= 8;
        }
        if (site.drill >= 1) {
          site.drill = 0;
          site.resourceLeft -= 1;
          state.resource += 1;
          if (site.resourceLeft <= 0) site.harvested = true;
          log(state, `DRILLED 1 isotope core from ${site.name}. [${Math.round(state.resource)}/${sc.resourceTarget} cores]`, 'harvest');
          events |= 2;
        }
      } else {
        ship.heat = Math.max(0, ship.heat - 34 * dt);
        if (ship.overheated && ship.heat < 40) {
          ship.overheated = false;
          log(state, 'Drill cooled. Back to work.', 'info');
        }
      }
      return events;
    }

    if (sc.mechanic === 'laser') {
      if (input.mouse && input.mouse.down) {
        let best = null;
        let bestD = 480;
        for (const rock of state.asteroids) {
          if (!rock.active) continue;
          const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
          if (d < bestD) { bestD = d; best = rock; }
        }
        if (best) {
          state.laserTarget = best;
          best.ore -= 34 * dt;
          state.laserAcc = (state.laserAcc ?? 0) + dt;
          if (state.laserAcc > 0.16) {
            state.laserAcc = 0;
            state.chunks.push({
              x: best.x, y: best.y,
              vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
              value: 6, r: 3.5,
            });
          }
          if (Math.random() < dt * 20) {
            state.particles.push({
              x: best.x + (Math.random() - 0.5) * best.r, y: best.y + (Math.random() - 0.5) * best.r,
              vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200,
              life: 0.4, color: '#34d399', r: 2,
            });
          }
          if (best.ore <= 0) {
            best.active = false;
            log(state, 'Asteroid depleted — the belt gives, and the belt takes away.', 'info');
          }
        } else {
          state.laserTarget = null;
        }
      } else {
        state.laserTarget = null;
      }
      return events;
    }

    if (sc.mechanic === 'tether') {
      if (input.mouse && input.mouse.clicked) {
        const site = nearestSiteWithin(state, input.mouse.worldX, input.mouse.worldY, 70);
        if (site && !site.harvested) {
          const d = Math.hypot(site.x - ship.x, site.y - ship.y);
          if (d < 560) {
            state.tether = { site };
            log(state, `Tether fired — hooked ${site.name}. Hold to reel.`, 'info');
          } else {
            state.toast = 'Too far to tether. Close to within 560.';
            state.toastTime = 2;
          }
        } else if (state.tether) {
          state.tether = null;
        }
      }
      if (state.tether) {
        const site = state.tether.site;
        if (site.harvested) {
          state.tether = null;
        } else {
          const dx = ship.x - site.x;
          const dy = ship.y - site.y;
          const d = Math.hypot(dx, dy) || 1;
          if (input.mouse && input.mouse.down) {
            // Reel: the wreck comes to you, and a little of you goes to it.
            site.x += (dx / d) * 70 * dt;
            site.y += (dy / d) * 70 * dt;
            ship.vx -= (dx / d) * 26 * dt;
            ship.vy -= (dy / d) * 26 * dt;
            if (d < 130) {
              state.salvageProgress = (state.salvageProgress ?? 0) + dt / 2.5;
              if (state.salvageProgress >= 1) {
                state.salvageProgress = 0;
                const take = site.resourceLeft;
                site.resourceLeft = 0;
                site.harvested = true;
                if (!site.surveyed) {
                  site.surveyed = true;
                  state.surveyed += 1;
                }
                state.resource += take;
                state.tether = null;
                log(state, `SALVAGED ${take} parts from ${site.name}. [${Math.round(state.resource)}/${sc.resourceTarget} parts]`, 'harvest');
                events |= 2;
              }
            }
          }
        }
      }
      return events;
    }

    if (sc.mechanic === 'chrono') {
      if (input.action && input.action('confirm') && state.jumpCooldown <= 0 && ship.fuel >= 10 && !state.scan) {
        const tx = input.mouse ? input.mouse.worldX : ship.x + 400;
        const ty = input.mouse ? input.mouse.worldY : ship.y;
        const dx = tx - ship.x;
        const dy = ty - ship.y;
        const d = Math.hypot(dx, dy) || 1;
        const jump = Math.min(d, 520);
        ship.x += (dx / d) * jump;
        ship.y += (dy / d) * jump;
        ship.vx = 0;
        ship.vy = 0;
        ship.fuel -= 10;
        state.jumpCooldown = 3;
        for (let i = 0; i < 14; i += 1) {
          state.particles.push({
            x: ship.x, y: ship.y,
            vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260,
            life: 0.6, color: '#a78bfa', r: 2.5,
          });
        }
        log(state, 'Chrono-jump — 10 chrono-energy spent, 520 of space skipped.', 'info');
      }
      return events;
    }

    return events;
  },

  /** The fuel gauge's label and 0..100 fill, per world: sails show wind alignment instead. */
  fuelLabel(state) {
    const m = state.scenario.mechanic;
    if (m === 'sails') return 'WIND';
    if (m === 'drill') return 'BATTERY';
    if (m === 'chrono') return 'CHRONO';
    return 'FUEL';
  },
  fuelValue(state) {
    if (state.scenario.mechanic === 'sails') {
      const wind = windAt(state, state.ship.x, state.ship.y);
      const align = Math.max(0, Math.cos(wind.angle - state.ship.angle));
      return Math.round(align * 100);
    }
    return Math.round(state.ship.fuel);
  },
};
