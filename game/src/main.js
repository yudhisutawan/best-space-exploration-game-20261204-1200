// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between five screens: title, play, paused, mission complete and survey ended.
//
// ?scenario=aetheris|nomad|lithos|chronos|forge|salvage picks the world (default nomad).
// ?seed=N fixes the chart. ?shot=start|play|action|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAMAGE, EVENT_DISCOVER, EVENT_HARVEST, EVENT_OVER, EVENT_SCAN, EVENT_WIN, clickScan } from './world.js';
import { ACTION_CONFIRM, ACTION_MAP, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { getScenario } from './scenario.js';
import { stageShot } from './shots.js';
import { playAlarm, playDiscovery, playHarvest, playScanPing, setThrustHum, unlockAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const scenarioParam = params.get('scenario') ?? 'nomad';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const scenario = getScenario(scenarioParam);
const world = createWorld(seed, scenario);
const renderer = createRenderer(canvas);
// Debug hook for play-testing: the live state, readable from the console.
window.__world = world;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(`${BEST_KEY}.${scenario.id}`) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(`${BEST_KEY}.${scenario.id}`, String(value));
  } catch {
    // Storage can be off (private windows): the best survey then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let mapMode = false;
  let accumulator = 0;
  let last = performance.now();

  function soundsFor(events) {
    if (events & EVENT_SCAN) playScanPing();
    if (events & EVENT_DISCOVER) playDiscovery();
    if (events & EVENT_HARVEST) playHarvest();
    if (events & EVENT_DAMAGE) playAlarm();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    // Mouse position in world coordinates, for the mechanic that aims with the mouse.
    const cam = renderer.camera(world.state);
    input.mouse.worldX = input.mouse.x + cam.x;
    input.mouse.worldY = input.mouse.y + cam.y;

    if (screen === SCREEN_TITLE) {
      if (input.action(ACTION_CONFIRM)) {
        unlockAudio();
        world.reset();
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_PLAY) {
      if (input.action(ACTION_PAUSE)) {
        screen = SCREEN_PAUSED;
      } else if (input.action(ACTION_MAP)) {
        mapMode = !mapMode;
      } else {
        if (input.mouse.clicked && input.mouse.x < 960) clickScan(world.state, input.mouse.worldX, input.mouse.worldY);
        accumulator += elapsed;
        let events = 0;
        while (accumulator >= STEP) {
          events |= world.step(STEP, input);
          accumulator -= STEP;
        }
        soundsFor(events);
        setThrustHum(input.thrusting() && world.state.ship.fuel > 0);
        if (events & EVENT_WIN) {
          screen = SCREEN_WIN;
          if (world.state.surveyed > best) {
            best = world.state.surveyed;
            saveBest(best);
          }
        } else if (events & EVENT_OVER) {
          screen = SCREEN_OVER;
          if (world.state.surveyed > best) {
            best = world.state.surveyed;
            saveBest(best);
          }
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      setThrustHum(false);
      if (input.action(ACTION_PAUSE) || input.action(ACTION_CONFIRM)) screen = SCREEN_PLAY;
    } else if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
      setThrustHum(false);
      if (input.action(ACTION_CONFIRM)) {
        world.reset();
        screen = SCREEN_TITLE;
      }
    }
    renderer.draw(world.state, screen, best, mapMode);
    input.endFrame();
  }
  requestAnimationFrame(frame);
}

if (shot) {
  window.addEventListener('error', (e) => {
    window.__shotError = String(e.message);
  });
  runShot(shot);
} else {
  window.addEventListener('error', (e) => {
    status.textContent = `Error: ${e.message}`;
  });
  runGame();
}
