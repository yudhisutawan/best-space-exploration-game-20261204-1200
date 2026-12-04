// Every tuning number in one place. The playfield is a fixed 1280x720 logical area; the
// renderer scales it to the window, and the world itself is a 3200x2400 star chart the camera
// pans across, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 3200, height: 2400 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 13,
  thrust: 300,
  maxSpeed: 330,
  turn: 3.4,
  drag: 0.22,
  fuelMax: 100,
  burnPerSecond: 2.4,
  hullMax: 100,
};

export const SCAN = {
  range: 190,
  seconds: 1.4,
  fuelCost: 3,
};

export const HARVEST = {
  range: 150,
  seconds: 2.2,
};

/** Mission clock for time-pressure scenarios (seconds of play before the window closes). */
export const CLOCK = { limitSeconds: 420 };

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"SF Mono", "Cascadia Code", Consolas, monospace';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'space-exploration.best';
