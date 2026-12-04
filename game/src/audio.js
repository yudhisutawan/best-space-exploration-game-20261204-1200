// Tiny synthesised sounds, WebAudio only, no audio files: a thrust hum, a scan ping, a
// discovery chime and a low alarm. Everything is guarded so the game still runs where audio
// is unavailable (headless screenshots), and nothing starts until the first input gesture.

let ctx = null;
let hum = null;

function audio() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

function blip(freq, seconds, type, gainValue, when = 0) {
  const ac = audio();
  if (!ac) return;
  try {
    const t = ac.currentTime + when;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  } catch {
    // Sound is garnish; never let it break the game.
  }
}

export function unlockAudio() {
  const ac = audio();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}

export function playScanPing() {
  blip(880, 0.25, 'sine', 0.08);
  blip(1320, 0.3, 'sine', 0.05, 0.08);
}

export function playDiscovery() {
  blip(523, 0.18, 'triangle', 0.09);
  blip(659, 0.18, 'triangle', 0.09, 0.1);
  blip(784, 0.32, 'triangle', 0.1, 0.2);
}

export function playHarvest() {
  blip(220, 0.12, 'square', 0.04);
  blip(330, 0.12, 'square', 0.04, 0.09);
}

export function playAlarm() {
  blip(174, 0.4, 'sawtooth', 0.06);
  blip(174, 0.4, 'sawtooth', 0.06, 0.45);
}

export function playClick() {
  blip(660, 0.06, 'sine', 0.05);
}

export function setThrustHum(on) {
  const ac = audio();
  if (!ac) return;
  try {
    if (on && !hum) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(58, ac.currentTime);
      gain.gain.setValueAtTime(0.025, ac.currentTime);
      osc.connect(gain).connect(ac.destination);
      osc.start();
      hum = { osc, gain };
    } else if (!on && hum) {
      hum.osc.stop();
      hum = null;
    }
  } catch {
    hum = null;
  }
}
