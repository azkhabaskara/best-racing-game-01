// Sound, all synthesised with WebAudio: no audio files, nothing fetched. The engine is one
// sawtooth oscillator whose pitch follows the car's speed; a lap earns a beep, a finish a short
// arpeggio, a button a click. Audio only starts after a user gesture, so the title screen is
// silent until the player presses a key or clicks.
export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let enabled = true;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(frequency, seconds, type, volume, when) {
    if (!ensure() || !enabled) return;
    const start = context.currentTime + (when ?? 0);
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    /** Call from any user gesture: creates the context and lets the engine hum. */
    unlock() {
      ensure();
      if (context !== null && context.state === 'suspended') context.resume();
    },
    /** Engine pitch and loudness follow the player's speed (0 to 1). */
    engine(speedShare, racing) {
      if (!ensure() || !enabled || !engineGain) return;
      const target = racing ? 0.05 + speedShare * 0.05 : 0;
      engine.frequency.setTargetAtTime(55 + speedShare * 165, context.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
    },
    click() {
      tone(660, 0.07, 'square', 0.08);
    },
    lap() {
      tone(880, 0.12, 'sine', 0.16);
      tone(1174, 0.16, 'sine', 0.16, 0.1);
    },
    finish() {
      [523, 659, 784, 1046].forEach((frequency, index) => {
        tone(frequency, 0.22, 'triangle', 0.18, index * 0.13);
      });
    },
    bump() {
      tone(140, 0.09, 'square', 0.1);
    },
    toggle() {
      enabled = !enabled;
      if (engineGain) engineGain.gain.value = 0;
      return enabled;
    },
  };
}
