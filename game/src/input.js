// Keyboard + mouse, read once a frame. WASD or arrows steer, E scans, F harvests/docks,
// Space confirms (and works the spectrometer), M toggles the chart, P pauses, Esc backs out.
// Mouse position is kept in logical field coordinates so clicks land where the player sees.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_SCAN = 'scan';
export const ACTION_HARVEST = 'harvest';
export const ACTION_MAP = 'map';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  e: ACTION_SCAN,
  E: ACTION_SCAN,
  f: ACTION_HARVEST,
  F: ACTION_HARVEST,
  m: ACTION_MAP,
  M: ACTION_MAP,
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 };

  function scale(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * 1280, y: ((e.clientY - rect.top) / rect.height) * 720 };
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) pressed.add(e.key);
    held.add(e.key);
  });
  window.addEventListener('keyup', (e) => held.delete(e.key));
  canvas.addEventListener('mousemove', (e) => {
    const p = scale(e);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = scale(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    mouse,
    /** -1, 0 or 1 on each axis from the keys held this frame. */
    axes() {
      const left = held.has('a') || held.has('A') || held.has('ArrowLeft');
      const right = held.has('d') || held.has('D') || held.has('ArrowRight');
      const up = held.has('w') || held.has('W') || held.has('ArrowUp');
      const down = held.has('s') || held.has('S') || held.has('ArrowDown');
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    thrusting() {
      return held.has('w') || held.has('W') || held.has('ArrowUp');
    },
    /** True once for each key press since the last frame; the set is cleared by endFrame. */
    action(name) {
      for (const key of pressed) if (KEY_ACTIONS[key] === name) return true;
      return false;
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
