// Everything the player sees: the star chart, the ship, the planets, the instrument panel,
// the discovery log and the title / pause / end screens. The right-hand panel is the
// dossier's proof: ship on a map, worlds worth reaching, a resource figure, and the log of
// what was found — all four in every play screenshot.

import { FIELD, WORLD, SHIP, SCAN, HARVEST } from './config.js';
import { FONT, FONT_MONO } from './config.js';
import { mechanic, windAt } from './mechanic.js';
import { formatClock, objectiveText } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const VIEW_W = 960;
const PANEL_X = 960;
const PANEL_W = 320;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function camera(state) {
    const ship = state.ship;
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW_W, ship.x - VIEW_W / 2)),
      y: Math.max(0, Math.min(WORLD.height - FIELD.height, ship.y - FIELD.height / 2)),
    };
  }

  function drawBackground(state, cam, mapMode) {
    const pal = state.scenario.palette;
    const g = ctx.createRadialGradient(640, 300, 100, 640, 360, 900);
    g.addColorStop(0, pal.bg);
    g.addColorStop(1, '#000000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, FIELD.height);
    ctx.clip();
    for (const s of state.stars) {
      const sx = mapMode ? (s.x / WORLD.width) * VIEW_W : s.x - cam.x;
      const sy = mapMode ? (s.y / WORLD.height) * FIELD.height : s.y - cam.y;
      if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > FIELD.height + 4) continue;
      const tw = 0.5 + 0.5 * Math.sin(state.time * 2 + s.tw);
      ctx.globalAlpha = 0.35 + 0.55 * tw;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, sy, s.r, s.r);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawCurrents(state, cam) {
    // The solar-sail world shows its wind: glowing ribbons the sail can ride.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, FIELD.height);
    ctx.clip();
    for (const c of state.currents) {
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.28)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      for (let x = 0; x <= VIEW_W; x += 24) {
        const wx = x + cam.x;
        const wy = c.y + Math.sin(wx * 0.0011 + state.time * 0.08 + c.phase) * c.amp - cam.y;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSites(state, cam, mapMode) {
    const pal = state.scenario.palette;
    for (const site of state.sites) {
      const sx = mapMode ? (site.x / WORLD.width) * VIEW_W : site.x - cam.x;
      const sy = mapMode ? (site.y / WORLD.height) * FIELD.height : site.y - cam.y;
      const r = mapMode ? Math.max(10, site.r * 0.28) : site.r;
      if (!mapMode && (sx < -r - 80 || sx > VIEW_W + r + 80 || sy < -r - 80 || sy > FIELD.height + r + 80)) continue;
      // Atmosphere glow.
      const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 1.7);
      glow.addColorStop(0, site.color + '44');
      glow.addColorStop(1, site.color + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.7, 0, Math.PI * 2);
      ctx.fill();
      // Body: banded sphere, shaded by a terminator.
      const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
      body.addColorStop(0, site.color);
      body.addColorStop(0.75, shade(site.color, -0.35));
      body.addColorStop(1, shade(site.color, -0.7));
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      // Surface bands.
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.ellipse(sx, sy + i * r * 0.42, r * 1.05, r * 0.28, 0.12 * i, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (site.kind === 'Ringed Giant' || site.kind === 'Gas Giant') {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(sx, sy, r * 1.55, r * 0.34, -0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (site.kind === 'Black Hole') {
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      // Surveyed stamp: a ring + check.
      if (site.surveyed) {
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.arc(sx, sy, r + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Unsurveyed: a soft pulsing beacon so the eye knows where to go.
        const p = 0.5 + 0.5 * Math.sin(state.time * 2.4 + site.pulse);
        ctx.strokeStyle = `rgba(255,255,255,${0.25 + 0.45 * p})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, r + 7 + 4 * p, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Label.
      ctx.font = `600 ${mapMode ? 13 : 14}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = site.surveyed ? pal.accent : '#ffffff';
      ctx.fillText(site.name.toUpperCase(), sx, sy - r - 12);
      ctx.font = `11px ${FONT}`;
      ctx.fillStyle = pal.muted;
      const sub = site.surveyed
        ? `CHARTED · ${Math.max(0, site.resourceLeft)}${state.scenario.resourceUnit} left`
        : `${site.kind} · ${site.resource}${state.scenario.resourceUnit}`;
      ctx.fillText(sub, sx, sy + r + 18);
    }
  }

  function drawAsteroids(state, cam) {
    for (const rock of state.asteroids) {
      if (!rock.active) continue;
      const sx = rock.x - cam.x;
      const sy = rock.y - cam.y;
      if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > FIELD.height + 60) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rock.rot);
      ctx.fillStyle = '#6b7280';
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const rr = rock.r * (0.82 + 0.18 * Math.sin(i * 2.7));
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (state.scenario.mechanic === 'laser') {
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(-rock.r * 0.3, -rock.r * 0.2, 3.5, 0, Math.PI * 2);
        ctx.arc(rock.r * 0.35, rock.r * 0.3, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawAnomalies(state, cam) {
    for (const an of state.anomalies) {
      if (an.found) continue;
      const sx = an.x - cam.x;
      const sy = an.y - cam.y;
      if (sx < 0 || sx > VIEW_W || sy < 0 || sy > FIELD.height) continue;
      const p = 0.5 + 0.5 * Math.sin(state.time * 3 + an.index);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = `rgba(255, 184, 0, ${0.5 + 0.5 * p})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
      ctx.font = `10px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb800';
      ctx.fillText('?', sx, sy - 14);
    }
  }

  function drawShip(state, cam) {
    const ship = state.ship;
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    const m = state.scenario.mechanic;
    ctx.save();
    ctx.translate(sx, sy);
    // Engine flame: visible thrust you can see.
    const thrusting = Math.hypot(ship.vx, ship.vy) > 60;
    if (thrusting && m !== 'sails') {
      const fl = 14 + 8 * Math.sin(state.time * 40);
      ctx.fillStyle = 'rgba(255, 170, 60, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-10, 6);
      ctx.lineTo(-10 - fl, 0);
      ctx.lineTo(-10, -6);
      ctx.closePath();
      ctx.fill();
    }
    if (m === 'sails') {
      // A great golden sail behind the hull.
      ctx.rotate(ship.sailAngle);
      ctx.fillStyle = 'rgba(234, 179, 8, 0.85)';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-26, -34);
      ctx.lineTo(-26, 34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff3b0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-26, 0);
      ctx.stroke();
      ctx.rotate(-ship.sailAngle);
    }
    ctx.rotate(ship.angle);
    if (m === 'drill') {
      // The Mole: a tracked rover, six wheels, drill arm forward.
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(-14, -10, 28, 20);
      ctx.fillStyle = '#1f2937';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.arc(i * 5, 11, 4, 0, Math.PI * 2);
        ctx.arc(i * 5, -11, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#2dd4bf';
      ctx.fillRect(10, -3, 12, 6);
    } else if (m === 'laser') {
      // The Ironwake: a chunky barge with container stacks.
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-18, -9, 36, 18);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(-12, -13, 8, 5);
      ctx.fillRect(-2, -13, 8, 5);
      ctx.fillRect(8, -13, 8, 5);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(18, -6);
      ctx.lineTo(26, 0);
      ctx.lineTo(18, 6);
      ctx.closePath();
      ctx.fill();
    } else if (m === 'tether') {
      // The Widowmaker: a tug with a crane arm and a grapple.
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-14, -8, 28, 16);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(8, -4, 12, 8);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(24, -10);
      ctx.stroke();
    } else {
      // The survey ship: a dart silhouette you know at a glance.
      ctx.fillStyle = '#e8f6ff';
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-12, -11);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-12, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = state.scenario.palette.accent;
      ctx.beginPath();
      ctx.arc(6, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Scan ring while scanning.
    if (state.scan) {
      const site = state.scan.site;
      const px = site.x - cam.x;
      const py = site.y - cam.y;
      ctx.strokeStyle = state.scenario.palette.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, site.r + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.scan.progress);
      ctx.stroke();
    }
    // Laser beam.
    if (state.laserTarget) {
      const t = state.laserTarget;
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(t.x - cam.x, t.y - cam.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(t.x - cam.x, t.y - cam.y);
      ctx.stroke();
    }
    // Tether line.
    if (state.tether) {
      const site = state.tether.site;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(site.x - cam.x, site.y - cam.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Ore chunks.
    for (const c of state.chunks) {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(c.x - cam.x, c.y - cam.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Particles.
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSpectrometer(state) {
    const scan = state.scan;
    if (!scan || state.scenario.mechanic !== 'spectrometer') return;
    const w = 420;
    const h = 64;
    const x = (VIEW_W - w) / 2;
    const y = FIELD.height - h - 18;
    const pal = state.scenario.palette;
    ctx.fillStyle = 'rgba(7, 13, 26, 0.92)';
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.text;
    ctx.fillText(`SPECTROMETER — ${scan.site.name.toUpperCase()}`, x + 14, y + 20);
    ctx.fillStyle = scan.locked ? pal.accent2 : pal.muted;
    ctx.textAlign = 'right';
    ctx.fillText(scan.locked ? `LOCK: ${scan.locked}` : 'SPACE to lock the tune', x + w - 14, y + 20);
    // The band and the needle.
    const gx = x + 16;
    const gw = w - 32;
    const gy = y + 44;
    ctx.fillStyle = '#12233a';
    ctx.fillRect(gx, gy - 6, gw, 12);
    ctx.fillStyle = 'rgba(0, 240, 255, 0.35)';
    ctx.fillRect(gx + (scan.band - 0.09) * gw, gy - 6, 0.18 * gw, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx + scan.needle * gw - 1.5, gy - 10, 3, 20);
    // Progress.
    ctx.fillStyle = pal.accent;
    ctx.fillRect(gx, gy + 12, gw * scan.progress, 3);
  }

  function drawPanel(state) {
    const pal = state.scenario.palette;
    const sc = state.scenario;
    ctx.fillStyle = pal.panel;
    ctx.fillRect(PANEL_X, 0, PANEL_W, FIELD.height);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(PANEL_X, 0, 3, FIELD.height);
    let y = 24;
    ctx.textAlign = 'left';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = pal.text;
    ctx.fillText(sc.title, PANEL_X + 18, y);
    y += 20;
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = pal.muted;
    ctx.fillText(sc.subtitle, PANEL_X + 18, y);
    y += 26;
    ctx.font = `11px ${FONT_MONO}`;
    ctx.fillStyle = pal.accent2;
    ctx.fillText(sc.shipName.toUpperCase(), PANEL_X + 18, y);
    y += 22;
    // Objective.
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = pal.text;
    ctx.fillText('MISSION', PANEL_X + 18, y);
    y += 18;
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = pal.muted;
    wrapText(objectiveText(state), PANEL_X + 18, y, PANEL_W - 36, 16);
    y += 40;
    // Bars: fuel + hull (+ heat for the drill world).
    y = bar(state, y, mechanic.fuelLabel(state), mechanic.fuelValue(state), 100, pal.accent);
    y = bar(state, y, 'HULL', Math.round(state.ship.hull), 100, state.ship.hull < 35 ? pal.danger : '#34d399');
    if (sc.mechanic === 'drill') {
      y = bar(state, y, 'DRILL HEAT', Math.round(state.ship.heat), 100, state.ship.overheated ? pal.danger : pal.accent2);
    }
    if (sc.mechanic === 'chrono') {
      const left = Math.max(0, 420 - state.universeTime);
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = left < 90 ? pal.danger : pal.text;
      ctx.fillText(`UNIVERSE CLOCK  ${formatClock(left)} left`, PANEL_X + 18, y + 4);
      y += 22;
      ctx.font = `11px ${FONT_MONO}`;
      ctx.fillStyle = pal.muted;
      ctx.fillText(`SHIP CLOCK ${formatClock(state.time)}`, PANEL_X + 18, y + 4);
      y += 20;
    }
    if (sc.mechanic === 'laser') {
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = pal.text;
      ctx.fillText(`RAW ORE  ${Math.round(state.ore)}u  ·  REFINERY RUNNING`, PANEL_X + 18, y + 4);
      y += 22;
    }
    // Resource figure — the big number.
    y += 8;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = pal.muted;
    ctx.fillText(sc.resourceName.toUpperCase(), PANEL_X + 18, y);
    y += 30;
    ctx.font = `700 30px ${FONT_MONO}`;
    ctx.fillStyle = pal.accent;
    const resourceText = `${Math.round(state.resource)}`;
    const resourceWidth = ctx.measureText(resourceText).width;
    ctx.fillText(resourceText, PANEL_X + 18, y);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = pal.muted;
    ctx.fillText(` / ${sc.resourceTarget}${sc.resourceUnit}`, PANEL_X + 18 + resourceWidth + 6, y);
    y += 12;
    ctx.fillStyle = '#00000055';
    ctx.fillRect(PANEL_X + 18, y, PANEL_W - 36, 6);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(PANEL_X + 18, y, (PANEL_W - 36) * Math.min(1, state.resource / sc.resourceTarget), 6);
    y += 26;
    // Minimap.
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = pal.text;
    ctx.fillText('CHART', PANEL_X + 18, y);
    y += 8;
    const mw = PANEL_W - 36;
    const mh = 132;
    ctx.fillStyle = '#00000066';
    ctx.fillRect(PANEL_X + 18, y, mw, mh);
    ctx.strokeStyle = pal.muted;
    ctx.lineWidth = 1;
    ctx.strokeRect(PANEL_X + 18, y, mw, mh);
    for (const site of state.sites) {
      const mx = PANEL_X + 18 + (site.x / WORLD.width) * mw;
      const my = y + (site.y / WORLD.height) * mh;
      ctx.fillStyle = site.surveyed ? pal.accent : site.color;
      ctx.beginPath();
      ctx.arc(mx, my, site.surveyed ? 4 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (!site.surveyed) {
        ctx.strokeStyle = '#ffffff88';
        ctx.beginPath();
        ctx.arc(mx, my, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#ffffff';
    const shipMx = PANEL_X + 18 + (state.ship.x / WORLD.width) * mw;
    const shipMy = y + (state.ship.y / WORLD.height) * mh;
    ctx.save();
    ctx.translate(shipMx, shipMy);
    ctx.rotate(state.ship.angle);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    y += mh + 18;
    // Discovery log.
    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = pal.text;
    ctx.fillText('DISCOVERY LOG', PANEL_X + 18, y);
    y += 6;
    const entries = state.log.slice(-7);
    ctx.font = `11px ${FONT_MONO}`;
    for (const entry of entries) {
      y += 15;
      if (y > FIELD.height - 12) break;
      ctx.fillStyle = entry.kind === 'danger' ? pal.danger : entry.kind === 'discover' ? pal.accent : entry.kind === 'harvest' ? '#34d399' : pal.muted;
      const line = `[${formatClock(entry.t)}] ${entry.text}`;
      ctx.fillText(truncate(line, PANEL_W - 30), PANEL_X + 18, y);
    }
  }

  function bar(state, y, label, value, max, color) {
    const pal = state.scenario.palette;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = pal.muted;
    ctx.fillText(label, PANEL_X + 18, y + 4);
    ctx.textAlign = 'right';
    ctx.fillStyle = pal.text;
    ctx.fillText(`${value}%`, PANEL_X + PANEL_W - 18, y + 4);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#00000055';
    ctx.fillRect(PANEL_X + 18, y + 9, PANEL_W - 36, 7);
    ctx.fillStyle = color;
    ctx.fillRect(PANEL_X + 18, y + 9, (PANEL_W - 36) * Math.max(0, Math.min(1, value / max)), 7);
    return y + 28;
  }

  function drawToast(state) {
    if (state.toastTime <= 0 || !state.toast) return;
    ctx.font = `600 14px ${FONT}`;
    const w = ctx.measureText(state.toast).width + 28;
    const x = (VIEW_W - w) / 2;
    const y = 16;
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    roundRect(x, y, w, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(state.toast, VIEW_W / 2, y + 20);
    ctx.textAlign = 'left';
  }

  function drawMapMode(state) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, VIEW_W, FIELD.height);
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${state.scenario.worldName.toUpperCase()} — FULL CHART`, 24, 40);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = state.scenario.palette.muted;
    ctx.fillText('M to return to the helm', 24, 62);
  }

  function drawTitle(state, best) {
    const sc = state.scenario;
    const pal = sc.palette;
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(0, 0, VIEW_W, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.accent;
    ctx.font = `700 54px ${FONT}`;
    ctx.fillText(sc.title, VIEW_W / 2, 190);
    ctx.fillStyle = pal.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(sc.subtitle, VIEW_W / 2, 226);
    ctx.fillStyle = pal.muted;
    ctx.font = `15px ${FONT}`;
    wrapTextCenter(sc.tagline, VIEW_W / 2, 262, 640, 22);
    ctx.fillStyle = pal.text;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(`Survey ${sc.surveysNeeded} worlds · Collect ${sc.resourceTarget}${sc.resourceUnit} ${sc.resourceName}`, VIEW_W / 2, 330);
    ctx.fillStyle = pal.accent2;
    ctx.font = `13px ${FONT_MONO}`;
    wrapTextCenter(`${sc.mechanicName.toUpperCase()}: ${sc.mechanicHint}`, VIEW_W / 2, 360, 640, 20);
    const blink = 0.55 + 0.45 * Math.sin(state.time * 3);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('PRESS ENTER TO LAUNCH', VIEW_W / 2, 430);
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('WASD / arrows — fly · E — scan · F — harvest · M — chart · P — pause', VIEW_W / 2, 470);
    if (best > 0) {
      ctx.fillStyle = pal.accent;
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText(`BEST SURVEY: ${best} worlds charted`, VIEW_W / 2, 500);
    }
    ctx.textAlign = 'left';
  }

  function drawEnd(state, won, best) {
    ctx.fillStyle = won ? 'rgba(4, 24, 16, 0.78)' : 'rgba(24, 4, 4, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#34d399' : '#ff5a4e';
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText(won ? 'MISSION COMPLETE' : 'SURVEY ENDED', VIEW_W / 2, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = `18px ${FONT}`;
    if (won) {
      ctx.fillText(`${state.surveyed} worlds charted · ${Math.round(state.resource)}${state.scenario.resourceUnit} ${state.scenario.resourceName} aboard`, VIEW_W / 2, 264);
    } else {
      wrapTextCenter(state.overReason || 'The survey is over.', VIEW_W / 2, 264, 640, 24);
    }
    ctx.fillStyle = state.scenario.palette.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(`Time ${formatClock(state.time)} · Best survey ${best} worlds`, VIEW_W / 2, 320);
    const blink = 0.55 + 0.45 * Math.sin(state.time * 3);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText('PRESS ENTER TO FLY AGAIN', VIEW_W / 2, 400);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawPaused(state) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, VIEW_W, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 36px ${FONT}`;
    ctx.fillText('PAUSED', VIEW_W / 2, 330);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = state.scenario.palette.muted;
    ctx.fillText('P to resume · the chart waits for no one, except now', VIEW_W / 2, 366);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best, mapMode) {
    currentCtx = ctx;
    const cam = camera(state);
    drawBackground(state, cam, mapMode);
    if (state.scenario.mechanic === 'sails') drawCurrents(state, cam);
    drawSites(state, cam, mapMode);
    if (!mapMode) {
      drawAsteroids(state, cam);
      drawAnomalies(state, cam);
      drawShip(state, cam);
    }
    if (mapMode) drawMapMode(state);
    drawSpectrometer(state);
    drawPanel(state);
    drawToast(state);
    if (state.flash > 0) {
      ctx.fillStyle = hexA(state.flashColor ?? '#ff3c28', state.flash * 0.4);
      ctx.fillRect(0, 0, VIEW_W, FIELD.height);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused(state);
    else if (screen === SCREEN_OVER) drawEnd(state, false, best);
    else if (screen === SCREEN_WIN) drawEnd(state, true, best);
  }

  return { draw, camera };
}

/** A hex colour with an alpha channel, for flashes and glows. */
function hexA(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 0xff},${n & 0xff},${alpha})`;
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount * 255));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount * 255));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount * 255));
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

function roundRect(x, y, w, h, r) {
  const ctx = currentCtx;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// The helpers below need the active context; it is set once per draw call.
let currentCtx = null;

function wrapText(text, x, y, maxWidth, lineHeight) {
  const ctx = currentCtx;
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

function wrapTextCenter(text, cx, y, maxWidth, lineHeight) {
  const ctx = currentCtx;
  const words = text.split(' ');
  let line = '';
  let yy = y;
  const lines = [];
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  for (const l of lines) {
    ctx.fillText(l, cx, yy);
    yy += lineHeight;
  }
}

function truncate(text, maxWidth) {
  const ctx = currentCtx;
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 4 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}
